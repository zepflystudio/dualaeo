import { z } from 'zod';
import { generateText, parseJsonObject } from '@/lib/ai/text';
import { placeLabel } from '@/lib/business';
import { prisma } from '@/lib/db';
import { consume, EntitlementError } from '@/lib/entitlements';
import { subjectForWorkspace, type Subject } from '@/lib/assets/generate';
import { slugify } from '@/lib/publishers/ops';
import { logAutopilotEvent } from './events';
import { ensureBrandFacts, factsBlock, type BrandFacts } from './facts';
import { keywordIdeas } from './research';
import { readAutopilotSettings } from './settings';
import { HOUSE_RULES } from './writer';

/**
 * Content autopilot (spec 20, A5): research → plan → calendar → write →
 * gate → publish → refresh. Topics come from the questions AI assistants do not
 * answer with the client's name, Search Console striking-distance queries,
 * DataForSEO keyword ideas, and a fact-grounded brainstorm.
 */
type Candidate = { keyword: string; question?: string; source: string; priority: number; searchVolume?: number | null; intent?: string };

export function normalizeKeyword(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
}

/** Spreads `count` publish dates evenly over the next 30 days, on weekdays, at 14:00 UTC. Pure. */
export function calendarSlots(count: number, from: Date = new Date()): Date[] {
  if (count <= 0) return [];
  const slots: Date[] = [];
  const step = 30 / count;
  for (let index = 0; index < count; index++) {
    const day = new Date(from);
    day.setUTCDate(day.getUTCDate() + 1 + Math.round(index * step));
    day.setUTCHours(14, 0, 0, 0);
    while (day.getUTCDay() === 0 || day.getUTCDay() === 6) day.setUTCDate(day.getUTCDate() + 1);
    slots.push(day);
  }
  return slots;
}

/** Keeps the best-scored candidate per normalized keyword and drops ones already planned. Pure. */
export function dedupeCandidates(candidates: Candidate[], existing: string[]): Candidate[] {
  const seen = new Set(existing.map(normalizeKeyword));
  const best = new Map<string, Candidate>();
  for (const candidate of candidates) {
    const key = normalizeKeyword(candidate.keyword);
    if (!key || key.length < 4 || seen.has(key)) continue;
    const current = best.get(key);
    if (!current || candidate.priority > current.priority) best.set(key, { ...candidate, keyword: key });
  }
  return [...best.values()].sort((a, b) => b.priority - a.priority);
}

const brainstormSchema = z.object({
  topics: z.array(z.object({ keyword: z.string().min(3).max(120), question: z.string().max(200).optional(), intent: z.string().max(30).optional() })).max(20),
});

async function brainstorm(subject: Subject, facts: BrandFacts, attribution: { workspaceId: string; jobId?: string }): Promise<Candidate[]> {
  const services = facts.services.slice(0, 3);
  const mock = JSON.stringify({
    topics: (services.length ? services : [`${subject.industry} services`]).flatMap((service) => [
      { keyword: `how to choose ${service} in ${placeLabel(subject)}`, question: `How do I choose ${service} in ${placeLabel(subject)}?`, intent: 'commercial' },
      { keyword: `${service} questions to ask before hiring`, question: `What should I ask before hiring for ${service}?`, intent: 'informational' },
    ]),
  });
  const result = await generateText({
    task: 'short',
    json: true,
    kind: 'PLAN',
    attribution,
    maxTokens: 1500,
    system: 'You plan blog content for small businesses. Topics must be questions real buyers search for, answerable from the facts given.',
    prompt: `FACTS:\n${factsBlock(facts)}\n\nList 12 article topics for ${subject.name} in ${placeLabel(subject)}: buyer questions, comparisons, costs, how-tos. Reply as JSON {"topics":[{"keyword":"...","question":"...","intent":"informational|commercial"}]}.`,
    mock,
  }).catch(() => null);
  const parsed = brainstormSchema.safeParse(result ? parseJsonObject(result.text) : null);
  return (parsed.success ? parsed.data.topics : []).map((topic) => ({ ...topic, source: 'ai', priority: 50 }));
}

/** Builds or tops up the workspace's content plan, then schedules the coming month. */
export async function planContent(workspaceId: string, jobId?: string): Promise<{ added: number; scheduled: number }> {
  const workspace = await prisma.workspace.findUniqueOrThrow({ where: { id: workspaceId }, include: { industry: true } });
  const subject = subjectForWorkspace(workspace);
  const facts = await ensureBrandFacts(workspaceId, jobId);
  const settings = readAutopilotSettings(workspace.autopilotSettings);
  const attribution = { workspaceId, jobId };

  const candidates: Candidate[] = [];

  const lastScan = await prisma.scanRun.findFirst({
    where: { workspaceId, status: { in: ['COMPLETED', 'PARTIAL'] } },
    orderBy: { createdAt: 'desc' },
    include: { results: { select: { promptText: true, mentioned: true } } },
  });
  for (const result of lastScan?.results.filter((row) => !row.mentioned) ?? []) {
    candidates.push({ keyword: result.promptText, question: result.promptText, source: 'lost_prompt', priority: 90, intent: 'commercial' });
  }

  const { fetchTopQueries } = await import('@/lib/integrations/gsc');
  for (const row of await fetchTopQueries({ workspaceId, limit: 50 }).catch(() => [])) {
    // Striking distance: already visible, not yet on top. A dedicated article moves these most.
    if (row.position >= 4 && row.position <= 20) candidates.push({ keyword: row.query, source: 'gsc', priority: 70 + Math.min(15, Math.round(row.impressions / 200)) });
  }

  const seeds = [...facts.services.slice(0, 3), subject.industry];
  for (const idea of await keywordIdeas({ seeds, country: workspace.country, language: workspace.language, attribution }).catch(() => [])) {
    if ((idea.searchVolume ?? 0) < 20) continue;
    candidates.push({ keyword: idea.keyword, source: 'dataforseo', priority: 40 + Math.min(30, Math.round(Math.log10((idea.searchVolume ?? 1) + 1) * 10)), searchVolume: idea.searchVolume });
  }

  candidates.push(...(await brainstorm(subject, facts, attribution)));

  const existing = await prisma.contentPlanItem.findMany({ where: { workspaceId }, select: { keyword: true } });
  const fresh = dedupeCandidates(candidates, existing.map((row) => row.keyword)).slice(0, 40);

  for (const candidate of fresh) {
    await prisma.contentPlanItem
      .create({
        data: {
          workspaceId,
          keyword: candidate.keyword,
          question: candidate.question ?? null,
          intent: candidate.intent ?? 'informational',
          source: candidate.source,
          priority: candidate.priority,
          searchVolume: candidate.searchVolume ?? null,
        },
      })
      .catch(() => undefined);
  }

  // Schedule the month: top unscheduled items into evenly spaced slots, never more than the plan allows.
  const alreadyScheduled = await prisma.contentPlanItem.count({
    where: { workspaceId, status: { in: ['PLANNED', 'WRITING'] }, scheduledFor: { gte: new Date() } },
  });
  const want = Math.max(0, settings.blogPostsPerMonth - alreadyScheduled);
  const next = await prisma.contentPlanItem.findMany({
    where: { workspaceId, status: 'PLANNED', scheduledFor: null },
    orderBy: [{ priority: 'desc' }, { createdAt: 'asc' }],
    take: want,
  });
  const slots = calendarSlots(next.length);
  for (const [index, item] of next.entries()) {
    await prisma.contentPlanItem.update({ where: { id: item.id }, data: { scheduledFor: slots[index] } });
  }

  await logAutopilotEvent({
    workspaceId,
    kind: 'content.planned',
    title: `Planned ${fresh.length} new topics; ${next.length} scheduled for the next 30 days`,
    detail: { sources: [...new Set(fresh.map((row) => row.source))] },
  });
  return { added: fresh.length, scheduled: next.length };
}

/** Daily: hands every due item of an autopilot workspace to the writer. */
export async function dispatchDueContent(): Promise<{ dispatched: number }> {
  const due = await prisma.contentPlanItem.findMany({
    where: { status: 'PLANNED', scheduledFor: { lte: new Date() }, workspace: { autopilotMode: 'AUTOPILOT', status: { in: ['ACTIVE', 'TRIAL'] } } },
    select: { id: true },
    take: 200,
  });
  const { enqueue } = await import('@/jobs/boss');
  const { QUEUES } = await import('@/jobs/queues');
  for (const item of due) await enqueue(QUEUES.contentWrite, { itemId: item.id }, { singletonKey: `content-write:${item.id}` });
  return { dispatched: due.length };
}

/** Splits "## FAQ" / "## Frequently asked questions" sections into Q&A pairs for FAQPage schema. Pure. */
export function extractFaqs(markdown: string): { question: string; answer: string }[] {
  const section = /^##\s+(?:faq|frequently asked questions|common questions)[^\n]*\n([\s\S]*?)(?=^##\s|$(?![\s\S]))/im.exec(markdown);
  if (!section) return [];
  const pairs: { question: string; answer: string }[] = [];
  const pattern = /^###\s+(.+)\n+([\s\S]*?)(?=^###\s|$(?![\s\S]))/gm;
  for (let match = pattern.exec(section[1]); match; match = pattern.exec(section[1])) {
    const answer = match[2].replace(/\s+/g, ' ').trim();
    if (answer) pairs.push({ question: match[1].trim(), answer });
  }
  return pairs.slice(0, 10);
}

export function mockArticle(subject: Subject, facts: BrandFacts, topic: string): string {
  const place = placeLabel(subject);
  const service = facts.services[0] ?? `${subject.industry} services`;
  const question = topic.endsWith('?') ? topic : `${topic[0]?.toUpperCase() ?? ''}${topic.slice(1)}?`;
  return [
    `# ${question}`,
    '',
    `The short answer: start with what you need done, ask each provider the same questions, and compare written answers. ${subject.name} works with customers in ${place} on ${service}, and this guide sets out what to check before you decide.`,
    '',
    '## What to know first',
    `Most people searching this want two things: a clear picture of the options and a sense of what happens next. Write down the problem in a sentence or two. It makes every conversation with a provider faster, and it makes quotes easier to compare side by side.`,
    '',
    '## Questions worth asking',
    '- What exactly is included, and what would cost extra?',
    '- How long does the work usually take from first call to finish?',
    '- Who will do the work, and who do I talk to if something changes?',
    '- What do you need from me before you start?',
    '',
    '## How to compare the answers',
    `Put the answers in one place. Look for the provider who explains the trade-offs plainly instead of the one who promises the most. If two answers disagree, ask both providers why. The reason usually tells you more than the price does.`,
    '',
    `## Working with ${subject.name}`,
    `${facts.summary} If you would like to talk it through, ${facts.contact.contactUrl ? `use the contact page at ${facts.contact.contactUrl}` : `get in touch through https://${subject.domain}/contact`}.`,
    '',
    '## FAQ',
    '',
    `### Do I need to know exactly what I want before I call?`,
    `No. A short description of the problem is enough to start. A good provider will ask follow-up questions and explain the options in plain terms.`,
    '',
    `### Is the cheapest quote the best choice?`,
    `Not always. Compare what each quote includes, how long the work takes and who does it. A lower price that leaves out part of the job costs more later.`,
  ].join('\n');
}

const metaSchema = z.object({
  metaTitle: z.string().min(10).max(70),
  metaDescription: z.string().min(50).max(170),
  excerpt: z.string().max(300).optional(),
  tags: z.array(z.string().max(40)).max(6).optional(),
});

/** Writes one planned article and hands it to the quality gate. */
export async function writeContentItem(itemId: string, jobId?: string): Promise<{ assetId: string | null; skipped?: string }> {
  const item = await prisma.contentPlanItem.findUniqueOrThrow({ where: { id: itemId } });
  if (item.status !== 'PLANNED') return { assetId: item.assetId, skipped: item.status };

  try {
    await consume(item.workspaceId, 'content_pieces', 1);
  } catch (error) {
    if (error instanceof EntitlementError) {
      // The plan's articles for this period are used up; try again next month.
      const next = new Date();
      next.setUTCMonth(next.getUTCMonth() + 1, 1);
      await prisma.contentPlanItem.update({ where: { id: itemId }, data: { scheduledFor: next } });
      return { assetId: null, skipped: 'limit reached' };
    }
    throw error;
  }
  await prisma.contentPlanItem.update({ where: { id: itemId }, data: { status: 'WRITING' } });

  const workspace = await prisma.workspace.findUniqueOrThrow({ where: { id: item.workspaceId }, include: { industry: true } });
  const subject = subjectForWorkspace(workspace);
  const facts = await ensureBrandFacts(workspace.id, jobId);
  const attribution = { workspaceId: workspace.id, jobId };
  const topic = item.question ?? item.keyword;

  const linkTargets = await prisma.sitePage.findMany({
    where: { workspaceId: workspace.id, statusCode: 200 },
    select: { url: true, title: true },
    orderBy: { impressions28d: 'desc' },
    take: 25,
  });

  const mock = mockArticle(subject, facts, topic);
  const article = await generateText({
    task: 'long',
    kind: 'CONTENT',
    attribution,
    maxTokens: 6000,
    system: `You write blog articles for business websites that AI assistants and search engines quote.\n\nHouse rules:\n${HOUSE_RULES}`,
    prompt: [
      `FACTS:\n${factsBlock(facts)}`,
      '',
      `Write an article for ${subject.name} answering: "${topic}" (target phrase: "${item.keyword}").`,
      'Format: Markdown. One "# " H1 phrased as the question. First paragraph answers it in 40-70 words.',
      'Then 4-7 "## " sections, 1200-1800 words in total. End with "## FAQ" holding 3-5 "### " questions with short answers.',
      linkTargets.length ? `Link naturally to 2-4 of these existing pages where relevant (use the exact URLs):\n${linkTargets.map((page) => `- ${page.title ?? page.url}: ${page.url}`).join('\n')}` : '',
      'Mention the business only where it helps the reader. Return the Markdown only.',
    ].filter(Boolean).join('\n'),
    mock,
  });
  const body = article.text.trim() || mock;

  const metaMock = JSON.stringify({
    metaTitle: topic.replace(/\?$/, '').slice(0, 60),
    metaDescription: `${topic.replace(/\?$/, '')}: what to check, questions to ask and how to compare options, from ${subject.name}.`.slice(0, 160),
    excerpt: `What to check and which questions to ask: ${topic.replace(/\?$/, '').toLowerCase()}.`,
    tags: [subject.industry],
  });
  const metaResult = await generateText({
    task: 'short',
    json: true,
    kind: 'CONTENT',
    attribution,
    maxTokens: 400,
    system: 'You write SEO titles and meta descriptions. Titles 45-60 characters, descriptions 120-155 characters, no hype, no claims.',
    prompt: `Article:\n${body.slice(0, 4000)}\n\nReply as JSON {"metaTitle":"...","metaDescription":"...","excerpt":"...","tags":["..."]}`,
    mock: metaMock,
  }).catch(() => ({ text: metaMock }));
  const metaParsed = metaSchema.safeParse(parseJsonObject(metaResult.text));
  const meta = metaParsed.success ? metaParsed.data : metaSchema.parse(JSON.parse(metaMock));

  const title = /^#\s+(.+)$/m.exec(body)?.[1]?.trim() ?? topic;
  const slug = slugify(item.keyword);
  const faqs = extractFaqs(body);
  const jsonLd = JSON.stringify({
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'BlogPosting',
        headline: title.slice(0, 110),
        description: meta.metaDescription,
        author: { '@type': 'Organization', name: workspace.name, url: `https://${workspace.domain}` },
        publisher: { '@type': 'Organization', name: workspace.name, url: `https://${workspace.domain}` },
        datePublished: (item.scheduledFor ?? new Date()).toISOString(),
        dateModified: new Date().toISOString(),
      },
      ...(faqs.length
        ? [{ '@type': 'FAQPage', mainEntity: faqs.map((faq) => ({ '@type': 'Question', name: faq.question, acceptedAnswer: { '@type': 'Answer', text: faq.answer } })) }]
        : []),
    ],
  });

  const asset = await prisma.asset.create({
    data: {
      workspaceId: workspace.id,
      type: 'BLOG_POST',
      title,
      content: body,
      targetUrl: `https://${workspace.domain}/blog/${slug}`,
      status: 'DRAFT',
      createdBy: 'autopilot',
      scheduledFor: item.scheduledFor,
      meta: { keyword: item.keyword, slug, ...meta, jsonLd, contentPlanItemId: item.id },
    },
  });
  await prisma.contentPlanItem.update({ where: { id: itemId }, data: { assetId: asset.id } });
  await logAutopilotEvent({ workspaceId: workspace.id, kind: 'asset.drafted', title: `Wrote "${title}"`, assetId: asset.id, detail: { keyword: item.keyword } });

  const { enqueue } = await import('@/jobs/boss');
  const { QUEUES } = await import('@/jobs/queues');
  await enqueue(QUEUES.autopilotAsset, { assetId: asset.id }, { singletonKey: `autopilot:${asset.id}` });
  return { assetId: asset.id };
}

/** Marks the plan item done once its article is live (called from the publish job). */
export async function markPlanItemPublished(assetId: string): Promise<void> {
  await prisma.contentPlanItem.updateMany({ where: { assetId }, data: { status: 'PUBLISHED' } });
}

/**
 * Refreshes articles autopilot published more than `refreshAfterDays` ago:
 * the same slug is re-sent, so every platform updates the post in place.
 */
export async function refreshStaleContent(workspaceId: string, jobId?: string): Promise<{ refreshed: number }> {
  const workspace = await prisma.workspace.findUniqueOrThrow({ where: { id: workspaceId }, include: { industry: true } });
  const settings = readAutopilotSettings(workspace.autopilotSettings);
  const cutoff = new Date(Date.now() - settings.refreshAfterDays * 24 * 60 * 60 * 1000);
  const stale = await prisma.asset.findMany({
    where: { workspaceId, type: 'BLOG_POST', status: 'PUBLISHED', publishedAt: { lt: cutoff } },
    orderBy: { publishedAt: 'asc' },
    take: 2,
  });
  if (stale.length === 0) return { refreshed: 0 };

  const subject = subjectForWorkspace(workspace);
  const facts = await ensureBrandFacts(workspaceId, jobId);
  let refreshed = 0;
  for (const old of stale) {
    // One open refresh per article.
    const open = await prisma.asset.count({ where: { workspaceId, type: 'BLOG_POST', status: { in: ['DRAFT', 'CLIENT_APPROVED'] }, title: old.title } });
    if (open > 0) continue;
    const result = await generateText({
      task: 'long',
      kind: 'CONTENT',
      attribution: { workspaceId, jobId },
      maxTokens: 6000,
      system: `You update existing blog articles so they stay accurate and useful.\n\nHouse rules:\n${HOUSE_RULES}`,
      prompt: `FACTS:\n${factsBlock(facts)}\n\nUpdate this article for ${subject.name}. Keep the H1, the URL topic and every correct fact. Tighten the opening answer, add anything a reader would now expect, remove anything the facts do not support. Return Markdown only.\n\n${old.content}`,
      mock: old.content,
    });
    const meta = (old.meta ?? {}) as Record<string, unknown>;
    const asset = await prisma.asset.create({
      data: {
        workspaceId,
        type: 'BLOG_POST',
        title: old.title,
        content: result.text.trim() || old.content,
        targetUrl: old.publishedUrl ?? old.targetUrl,
        status: 'DRAFT',
        createdBy: 'autopilot',
        meta: { ...meta, refreshOf: old.id },
      },
    });
    const { enqueue } = await import('@/jobs/boss');
    const { QUEUES } = await import('@/jobs/queues');
    await enqueue(QUEUES.autopilotAsset, { assetId: asset.id }, { singletonKey: `autopilot:${asset.id}` });
    await logAutopilotEvent({ workspaceId, kind: 'content.refreshed', title: `Refreshing "${old.title}"`, assetId: asset.id });
    refreshed++;
  }
  return { refreshed };
}
