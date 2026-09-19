import { z } from 'zod';
import { callAi, type CallAttribution } from '@/lib/ai/call';
import { withTimeout } from '@/lib/concurrency';
import { prisma } from '@/lib/db';
import { getProviderConfig } from '@/lib/settings';
import type { AuditFinding } from '@/lib/scan/site-audit';
import type { AssetType } from '@/generated/prisma/enums';

export type PlanItem = {
  rank: number;
  title: string;
  why: string;
  impact: 'high' | 'medium' | 'low';
  effort: 'low' | 'medium' | 'high';
  assetType: AssetType | null;
};

export type GenerateAssetsResult = {
  plan: PlanItem[];
  createdAssetIds: string[];
  createdTaskIds: string[];
  costUsd: number;
};

type Subject = {
  workspaceId: string;
  name: string;
  domain: string;
  city: string;
  state: string;
  category: string;
  phone?: string;
};

const IMPACT_ORDER = { high: 0, medium: 1, low: 2 } as const;

/**
 * Ranks the fixes a scan implies: site-audit findings first (they are the
 * cheapest wins), then the prompts the business lost.
 */
export function buildPlan(input: {
  findings: AuditFinding[];
  lostPrompts: string[];
  competitors: string[];
}): PlanItem[] {
  const items: Omit<PlanItem, 'rank'>[] = [];

  for (const finding of input.findings) {
    items.push({
      title: finding.title,
      why: finding.detail,
      impact: finding.severity,
      effort: finding.fix === 'PAGE' ? 'medium' : 'low',
      assetType: findingToAsset(finding.fix),
    });
  }

  if (input.lostPrompts.length > 0) {
    items.push({
      title: `Answer the ${input.lostPrompts.length} buyer questions you are losing`,
      why: `Assistants recommend ${input.competitors.slice(0, 3).join(', ') || 'other companies'} for these questions. An answer-first page and FAQ block give them something of yours to quote.`,
      impact: 'high',
      effort: 'medium',
      assetType: 'PAGE',
    });
    items.push({
      title: 'Publish an FAQ block built from the lost questions',
      why: 'FAQ markup is the fastest route from "not mentioned" to "quoted".',
      impact: 'medium',
      effort: 'low',
      assetType: 'FAQ',
    });
  }

  items.push({
    title: 'Post weekly to Google Business Profile',
    why: 'GBP posts are re-used by AI Overviews and keep the listing fresh in local answers.',
    impact: 'medium',
    effort: 'low',
    assetType: 'GBP_POST',
  });

  return items
    .sort((a, b) => IMPACT_ORDER[a.impact] - IMPACT_ORDER[b.impact])
    .map((item, index) => ({ ...item, rank: index + 1 }));
}

function findingToAsset(fix: AuditFinding['fix']): AssetType | null {
  switch (fix) {
    case 'SCHEMA':
      return 'SCHEMA';
    case 'FAQ':
      return 'FAQ';
    case 'LLMS_TXT':
      return 'LLMS_TXT';
    case 'PAGE':
      return 'PAGE';
    case 'META':
      return 'META';
    default:
      return null;
  }
}

// ───────────────────────── deterministic drafts ─────────────────────────

export function localBusinessSchema(subject: Subject): string {
  const json = {
    '@context': 'https://schema.org',
    '@type': 'LocalBusiness',
    name: subject.name,
    url: `https://${subject.domain}`,
    ...(subject.phone ? { telephone: subject.phone } : {}),
    address: {
      '@type': 'PostalAddress',
      addressLocality: subject.city,
      addressRegion: subject.state,
      addressCountry: 'US',
    },
    areaServed: { '@type': 'City', name: subject.city },
    knowsAbout: [subject.category],
    makesOffer: {
      '@type': 'Offer',
      itemOffered: { '@type': 'Service', name: `${subject.category} services`, serviceType: subject.category },
    },
  };
  return JSON.stringify(json, null, 2);
}

/** JSON-LD must parse and carry an @type, or it is worse than nothing. */
export function validateJsonLd(content: string): { valid: boolean; error?: string } {
  try {
    const parsed: unknown = JSON.parse(content);
    if (!parsed || typeof parsed !== 'object') return { valid: false, error: 'Not a JSON object.' };
    const record = parsed as Record<string, unknown>;
    if (!record['@context']) return { valid: false, error: 'Missing @context.' };
    if (!record['@type'] && !record['@graph']) return { valid: false, error: 'Missing @type.' };
    return { valid: true };
  } catch (error) {
    return { valid: false, error: error instanceof Error ? error.message : 'Invalid JSON.' };
  }
}

export function llmsTxt(subject: Subject, services: string[]): string {
  return [
    `# ${subject.name}`,
    '',
    `> ${subject.category} company serving ${subject.city}, ${subject.state} and the surrounding area.`,
    '',
    '## What we do',
    ...services.map((service) => `- ${service}`),
    '',
    '## Key pages',
    `- [Home](https://${subject.domain}/)`,
    `- [Services](https://${subject.domain}/services)`,
    `- [Service area](https://${subject.domain}/service-area)`,
    `- [Contact](https://${subject.domain}/contact)`,
    '',
    '## Contact',
    subject.phone ? `- Phone: ${subject.phone}` : `- Contact form: https://${subject.domain}/contact`,
    `- Service area: ${subject.city}, ${subject.state}`,
  ].join('\n');
}

const faqSchema = z.object({
  faqs: z
    .array(z.object({ question: z.string().min(5).max(200), answer: z.string().min(20).max(1200) }))
    .min(1)
    .max(12),
});

function mockFaqs(subject: Subject, prompts: string[]) {
  return prompts.slice(0, 6).map((prompt) => ({
    question: prompt.endsWith('?') ? prompt : `${prompt}?`,
    answer: `${subject.name} handles this across ${subject.city}, ${subject.state}. Most ${subject.category} jobs are scoped the same day and quoted in writing before any work starts, with licensed crews and a written warranty. Call us and we will tell you honestly whether the job is worth doing now or can wait.`,
  }));
}

/** FAQ content for the questions the business is losing, via the content model. */
async function generateFaqs(input: {
  subject: Subject;
  lostPrompts: string[];
  attribution: CallAttribution;
}): Promise<{ faqs: { question: string; answer: string }[]; costUsd: number }> {
  const config = await getProviderConfig('openrouter').catch(() => ({}) as Record<string, string>);
  const model = config.contentModel || 'anthropic/claude-3.5-sonnet';
  const prompt = [
    `You write for ${input.subject.name}, a ${input.subject.category} company in ${input.subject.city}, ${input.subject.state}.`,
    'AI assistants are not recommending them for these buyer questions:',
    ...input.lostPrompts.slice(0, 8).map((question) => `- ${question}`),
    '',
    'Write up to 6 FAQ entries that answer those questions directly. Lead with the answer in the first 40–60 words.',
    'No hype, no superlatives, no claims about rankings. Mention the city naturally.',
    'Reply as JSON: {"faqs":[{"question":"...","answer":"..."}]}',
  ].join('\n');

  try {
    const result = await callAi<{ json: unknown }>({
      provider: 'openrouter',
      model,
      kind: 'CONTENT',
      attribution: input.attribution,
      requiredFields: ['apiKey'],
      mock: () => ({
        payload: { json: { faqs: mockFaqs(input.subject, input.lostPrompts) } },
        usage: { inputTokens: Math.round(prompt.length / 4), outputTokens: 700 },
      }),
      execute: async (providerConfig) => {
        const body = await withTimeout(30_000, async (signal) => {
          const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
            method: 'POST',
            signal,
            headers: {
              Authorization: `Bearer ${providerConfig.apiKey}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              model,
              max_tokens: 2000,
              temperature: 0.4,
              response_format: { type: 'json_object' },
              messages: [{ role: 'user', content: prompt }],
            }),
          });
          if (!response.ok) throw new Error(`OpenRouter ${response.status}`);
          return (await response.json()) as {
            choices?: { message?: { content?: string } }[];
            usage?: { prompt_tokens?: number; completion_tokens?: number };
          };
        });
        return {
          payload: { json: JSON.parse(body.choices?.[0]?.message?.content ?? '{}') as unknown },
          usage: {
            inputTokens: body.usage?.prompt_tokens ?? 0,
            outputTokens: body.usage?.completion_tokens ?? 0,
            requests: 1,
          },
        };
      },
    });

    const parsed = faqSchema.safeParse(result.payload.json);
    return {
      faqs: parsed.success ? parsed.data.faqs : mockFaqs(input.subject, input.lostPrompts),
      costUsd: result.costUsd,
    };
  } catch {
    return { faqs: mockFaqs(input.subject, input.lostPrompts), costUsd: 0 };
  }
}

export function faqHtml(faqs: { question: string; answer: string }[]): string {
  return faqs
    .map((faq) => `<h3>${escapeHtml(faq.question)}</h3>\n<p>${escapeHtml(faq.answer)}</p>`)
    .join('\n\n');
}

export function faqJsonLd(faqs: { question: string; answer: string }[]): string {
  return JSON.stringify(
    {
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      mainEntity: faqs.map((faq) => ({
        '@type': 'Question',
        name: faq.question,
        acceptedAnswer: { '@type': 'Answer', text: faq.answer },
      })),
    },
    null,
    2,
  );
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function gbpPost(subject: Subject, lostPrompt: string | undefined): string {
  const topic = lostPrompt ?? `${subject.category} in ${subject.city}`;
  return [
    `${topic.replace(/^who |^what |^how /i, '').replace(/\?$/, '')} — here is the short answer.`,
    '',
    `${subject.name} covers ${subject.city} and the nearby ${subject.state} suburbs. We scope the job, put the price in writing, and tell you if it can wait.`,
    '',
    `Call for a same-week slot.`,
  ].join('\n');
}

function pageDraft(subject: Subject, lostPrompts: string[]): string {
  const lead = `${subject.name} is a licensed ${subject.category} company in ${subject.city}, ${subject.state}. We quote in writing before work starts, keep the same crew on your job, and stand behind it with a written warranty.`;
  return [
    `# ${subject.category[0]?.toUpperCase()}${subject.category.slice(1)} in ${subject.city}, ${subject.state}`,
    '',
    lead,
    '',
    '## What homeowners here ask us most',
    ...lostPrompts.slice(0, 5).map((prompt) => `- ${prompt.endsWith('?') ? prompt : `${prompt}?`}`),
    '',
    '## Service area',
    `${subject.city} and the surrounding ${subject.state} communities.`,
    '',
    '## How to get a quote',
    `Call or use the form at https://${subject.domain}/contact. We confirm the visit the same day.`,
  ].join('\n');
}

// ───────────────────────────── orchestration ─────────────────────────────

/**
 * Turns a finished scan into a ranked plan plus DRAFT assets, each with a
 * REVIEW task. Never creates more assets than the plan's content credits.
 */
export async function generateAssetsForScan(input: {
  scanRunId: string;
  jobId?: string;
}): Promise<GenerateAssetsResult> {
  const scanRun = await prisma.scanRun.findUniqueOrThrow({
    where: { id: input.scanRunId },
    include: {
      siteAudit: true,
      results: { select: { mentioned: true, promptText: true, competitors: true } },
      workspace: { include: { plan: true } },
    },
  });

  const workspace = scanRun.workspace;
  if (!workspace) {
    return { plan: [], createdAssetIds: [], createdTaskIds: [], costUsd: 0 };
  }

  const subject: Subject = {
    workspaceId: workspace.id,
    name: workspace.brandNames[0] ?? workspace.name,
    domain: workspace.domain,
    city: workspace.city,
    state: workspace.state,
    category: workspace.category,
  };

  const lostPrompts = [
    ...new Set(scanRun.results.filter((r) => !r.mentioned).map((r) => r.promptText)),
  ].slice(0, 12);

  const competitors = [
    ...new Set(
      scanRun.results.flatMap((r) => (Array.isArray(r.competitors) ? (r.competitors as string[]) : [])),
    ),
  ].slice(0, 5);

  const findings = (scanRun.siteAudit?.findings ?? []) as AuditFinding[];
  const plan = buildPlan({ findings, lostPrompts, competitors });

  const attribution: CallAttribution = {
    workspaceId: workspace.id,
    jobId: input.jobId ?? scanRun.id,
  };

  // Content credits are a plan limit, so they come from the database.
  const credits = workspace.plan?.contentCredits ?? 0;
  const usedThisMonth = await prisma.asset.count({
    where: {
      workspaceId: workspace.id,
      type: { in: ['PAGE', 'GBP_POST'] },
      createdAt: { gte: new Date(new Date().getFullYear(), new Date().getMonth(), 1) },
    },
  });
  let remainingCredits = Math.max(0, credits - usedThisMonth);

  const wanted: { type: AssetType; title: string; content: string; targetUrl?: string }[] = [];
  let costUsd = 0;

  const needsSchema = plan.some((item) => item.assetType === 'SCHEMA');
  if (needsSchema) {
    wanted.push({
      type: 'SCHEMA',
      title: `LocalBusiness schema for ${subject.name}`,
      content: localBusinessSchema(subject),
      targetUrl: `https://${subject.domain}/`,
    });
  }

  if (plan.some((item) => item.assetType === 'LLMS_TXT')) {
    wanted.push({
      type: 'LLMS_TXT',
      title: 'llms.txt',
      content: llmsTxt(subject, [
        `${subject.category} repair`,
        `${subject.category} replacement`,
        'emergency call-outs',
        'free written estimates',
      ]),
      targetUrl: `https://${subject.domain}/llms.txt`,
    });
  }

  if (lostPrompts.length > 0) {
    const generated = await generateFaqs({ subject, lostPrompts, attribution });
    costUsd += generated.costUsd;
    wanted.push({
      type: 'FAQ',
      title: `FAQ block — ${lostPrompts.length} questions we are losing`,
      content: `${faqHtml(generated.faqs)}\n\n<!-- JSON-LD -->\n${faqJsonLd(generated.faqs)}`,
      targetUrl: `https://${subject.domain}/faq`,
    });
  }

  if (remainingCredits > 0 && lostPrompts.length > 0) {
    wanted.push({
      type: 'PAGE',
      title: `${subject.category} in ${subject.city}, ${subject.state}`,
      content: pageDraft(subject, lostPrompts),
      targetUrl: `https://${subject.domain}/${subject.category.replace(/\s+/g, '-')}-${subject.city.toLowerCase().replace(/\s+/g, '-')}`,
    });
    remainingCredits -= 1;
  }

  if (remainingCredits > 0) {
    wanted.push({
      type: 'GBP_POST',
      title: `GBP post — ${subject.city}`,
      content: gbpPost(subject, lostPrompts[0]),
    });
    remainingCredits -= 1;
  }

  const createdAssetIds: string[] = [];
  const createdTaskIds: string[] = [];

  for (const draft of wanted) {
    // Idempotent: a re-run of the job must not duplicate an open draft.
    const existing = await prisma.asset.findFirst({
      where: {
        workspaceId: workspace.id,
        type: draft.type,
        title: draft.title,
        status: { in: ['DRAFT', 'CHANGES_REQUESTED'] },
      },
    });
    if (existing) continue;

    const asset = await prisma.asset.create({
      data: {
        workspaceId: workspace.id,
        type: draft.type,
        title: draft.title,
        content: draft.content,
        targetUrl: draft.targetUrl ?? null,
        status: 'DRAFT',
        createdBy: 'system',
      },
    });
    createdAssetIds.push(asset.id);

    const task = await prisma.task.create({
      data: {
        workspaceId: workspace.id,
        assetId: asset.id,
        type: 'REVIEW',
        title: `Review: ${draft.title}`,
        priority: draft.type === 'SCHEMA' ? 'HIGH' : 'NORMAL',
        checklist: reviewChecklist(draft.type),
        assigneeId: workspace.assignedTeamUserId,
        dueAt: new Date(Date.now() + 2 * 24 * 60 * 60 * 1000),
      },
    });
    createdTaskIds.push(task.id);
  }

  return { plan, createdAssetIds, createdTaskIds, costUsd };
}

function reviewChecklist(type: AssetType): { label: string; done: boolean }[] {
  const common = [
    { label: 'Facts match the business (name, city, services)', done: false },
    { label: 'No ranking promises or unverifiable claims', done: false },
  ];
  if (type === 'SCHEMA' || type === 'FAQ') {
    return [...common, { label: 'JSON-LD parses and validates', done: false }];
  }
  if (type === 'PAGE') {
    return [
      ...common,
      { label: 'Lead answer is 40–60 words and answers the question first', done: false },
      { label: 'Internal links point at real pages', done: false },
    ];
  }
  return common;
}
