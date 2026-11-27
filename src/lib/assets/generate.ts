import type { CallAttribution } from '@/lib/ai/call';
import { placeLabel, subjectFromWorkspace, type BusinessSubject } from '@/lib/business';
import { prisma } from '@/lib/db';
import { allows, consume, EntitlementError, getEntitlements } from '@/lib/entitlements';
import type { AuditFinding } from '@/lib/scan/site-audit';
import type { AssetType } from '@/generated/prisma/enums';

export type Subject = BusinessSubject & {
  workspaceId: string;
  /** schema.org types from the Industry row, most specific first. */
  schemaTypes?: string[];
};

/** Which plan feature a draft of this type uses up. */
export function featureForAsset(type: AssetType): 'content_pieces' | 'gbp_posts' | 'ai_fix_drafts' {
  if (type === 'PAGE') return 'content_pieces';
  if (type === 'GBP_POST') return 'gbp_posts';
  return 'ai_fix_drafts';
}

export function subjectForWorkspace(
  workspace: Parameters<typeof subjectFromWorkspace>[0] & {
    id: string;
    industry?: { name: string; schemaTypes: string[] } | null;
  },
): Subject {
  return {
    ...subjectFromWorkspace(workspace),
    workspaceId: workspace.id,
    schemaTypes: workspace.industry?.schemaTypes ?? [],
  };
}

/** Service lines for llms.txt: the client's own, from brand facts, or neutral ones from the profile. */
export function defaultServices(subject: Subject, services: string[] = []): string[] {
  if (services.length > 0) {
    return [...services.slice(0, 10), subject.isLocal ? `Service area: ${placeLabel(subject)}` : `Customers in ${placeLabel(subject)}`];
  }
  return [
    `${subject.industry} services`,
    subject.isLocal ? `Service area: ${placeLabel(subject)}` : `Customers in ${placeLabel(subject)}`,
    'How to get a quote',
  ];
}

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
  const type = subject.schemaTypes?.[0] ?? (subject.isLocal ? 'LocalBusiness' : 'Organization');
  const json = {
    '@context': 'https://schema.org',
    '@type': type,
    name: subject.name,
    url: `https://${subject.domain}`,
    ...(subject.phone ? { telephone: subject.phone } : {}),
    ...(subject.isLocal && subject.city
      ? {
          address: {
            '@type': 'PostalAddress',
            addressLocality: subject.city,
            ...(subject.region ? { addressRegion: subject.region } : {}),
            addressCountry: subject.country,
          },
          areaServed: { '@type': 'City', name: subject.city },
        }
      : { areaServed: { '@type': 'Country', name: subject.country } }),
    knowsAbout: [subject.industry],
    makesOffer: {
      '@type': 'Offer',
      itemOffered: { '@type': 'Service', name: `${subject.industry} services`, serviceType: subject.industry },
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
    `> ${subject.name} is a ${subject.industry} business serving ${placeLabel(subject)}.`,
    '',
    '## What we do',
    ...services.map((service) => `- ${service}`),
    '',
    '## Key pages',
    `- [Home](https://${subject.domain}/)`,
    `- [Services](https://${subject.domain}/services)`,
    ...(subject.isLocal ? [`- [Service area](https://${subject.domain}/service-area)`] : []),
    `- [Contact](https://${subject.domain}/contact)`,
    '',
    '## Contact',
    subject.phone ? `- Phone: ${subject.phone}` : `- Contact form: https://${subject.domain}/contact`,
    `- ${subject.isLocal ? 'Service area' : 'Serving'}: ${placeLabel(subject)}`,
  ].join('\n');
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

function pageSlug(subject: Subject): string {
  const place = subject.isLocal && subject.city ? subject.city : subject.country;
  return `${subject.industry}-${place}`.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

// ───────────────────────────── orchestration ─────────────────────────────

/**
 * Turns a finished scan into a ranked plan plus DRAFT assets, each with a
 * REVIEW task. Each draft uses up its plan feature (ai_fix_drafts,
 * content_pieces or gbp_posts); once a limit is reached, that type is skipped.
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
      workspace: { include: { industry: true } },
    },
  });

  const workspace = scanRun.workspace;
  if (!workspace) {
    return { plan: [], createdAssetIds: [], createdTaskIds: [], costUsd: 0 };
  }

  const subject = subjectForWorkspace(workspace);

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

  // Drafts are grounded in what the client's own site says (spec 20).
  const { ensureBrandFacts } = await import('@/lib/autopilot/facts');
  const { writeFaqs, writeGbpPost, writePage } = await import('@/lib/autopilot/writer');
  const { autopilotEnabledFor } = await import('@/lib/autopilot/run');
  const facts = await ensureBrandFacts(workspace.id, attribution.jobId);
  const autopilot = await autopilotEnabledFor(workspace);

  // What the plan includes; each draft below still consumes its feature atomically.
  const entitlements = await getEntitlements(workspace.id);
  const includes = (type: AssetType) => allows(entitlements, featureForAsset(type));

  const wanted: { type: AssetType; title: string; content: string; targetUrl?: string }[] = [];
  let costUsd = 0;

  const needsSchema = plan.some((item) => item.assetType === 'SCHEMA');
  if (needsSchema && includes('SCHEMA')) {
    wanted.push({
      type: 'SCHEMA',
      title: `LocalBusiness schema for ${subject.name}`,
      content: localBusinessSchema(subject),
      targetUrl: `https://${subject.domain}/`,
    });
  }

  if (plan.some((item) => item.assetType === 'LLMS_TXT') && includes('LLMS_TXT')) {
    wanted.push({
      type: 'LLMS_TXT',
      title: 'llms.txt',
      content: llmsTxt(subject, defaultServices(subject, facts.services)),
      targetUrl: `https://${subject.domain}/llms.txt`,
    });
  }

  if (lostPrompts.length > 0 && includes('FAQ')) {
    const generated = await writeFaqs({ subject, facts, lostPrompts, attribution });
    costUsd += generated.costUsd;
    wanted.push({
      type: 'FAQ',
      title: `FAQ block — ${lostPrompts.length} questions we are losing`,
      content: `${faqHtml(generated.faqs)}\n\n<!-- JSON-LD -->\n${faqJsonLd(generated.faqs)}`,
      targetUrl: `https://${subject.domain}/faq`,
    });
  }

  if (lostPrompts.length > 0 && includes('PAGE')) {
    const page = await writePage({ subject, facts, lostPrompts, attribution });
    costUsd += page.costUsd;
    wanted.push({
      type: 'PAGE',
      title: `${subject.industry} in ${placeLabel(subject)}`,
      content: page.content,
      targetUrl: `https://${subject.domain}/${pageSlug(subject)}`,
    });
  }

  // Google Business Profile posts only make sense for local businesses.
  if (subject.isLocal && includes('GBP_POST')) {
    const post = await writeGbpPost({
      subject,
      facts,
      topic: lostPrompts[0] ?? `${subject.industry} in ${placeLabel(subject)}`,
      attribution,
    });
    costUsd += post.costUsd;
    wanted.push({
      type: 'GBP_POST',
      title: `GBP post — ${placeLabel(subject)}`,
      content: post.content,
    });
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

    try {
      await consume(workspace.id, featureForAsset(draft.type), 1);
    } catch (error) {
      // Limit reached (or not included): the plan has had its share this period.
      if (error instanceof EntitlementError) continue;
      throw error;
    }

    const asset = await prisma.asset.create({
      data: {
        workspaceId: workspace.id,
        type: draft.type,
        title: draft.title,
        content: draft.content,
        targetUrl: draft.targetUrl ?? null,
        status: 'DRAFT',
        createdBy: autopilot ? 'autopilot' : 'system',
      },
    });
    createdAssetIds.push(asset.id);

    if (autopilot) {
      const { enqueue } = await import('@/jobs/boss');
      const { QUEUES } = await import('@/jobs/queues');
      await enqueue(QUEUES.autopilotAsset, { assetId: asset.id }, { singletonKey: `autopilot:${asset.id}` });
      continue;
    }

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
