import { generateText } from '@/lib/ai/text';
import { prisma } from '@/lib/db';
import { isAiMock } from '@/lib/env';
import { lintMarkdown, toLintDocument } from '@/lib/content/lint';
import { getSetting } from '@/lib/settings';
import { getSiteSettings } from '@/lib/site-settings';
import { locationStats } from './stats';
import type { ContentType } from '@/generated/prisma/enums';

/**
 * Research & brief and "Draft with AI" for a content calendar item
 * (spec 14.4.6). Every model call goes through `lib/ai/call.ts`, the draft is
 * linted with the same script as the content gate, and GUIDE, BLOG and
 * ALTERNATIVE drafts can never be published without a human review.
 */

export const HUMAN_REVIEW_TYPES: ContentType[] = ['GUIDE', 'BLOG', 'ALTERNATIVE'];

const MIN_WORDS: Partial<Record<ContentType, number>> = {
  HOME: 700,
  CORE: 400,
  SERVICE: 900,
  TOOL: 600,
  INDUSTRY: 1100,
  COUNTRY: 900,
  CITY: 500,
  INDUSTRY_CITY: 500,
  GUIDE: 1400,
  BLOG: 1000,
  ALTERNATIVE: 900,
  REPORT: 600,
  HUB: 150,
  LEGAL: 400,
};

export type BriefEstimate = { costUsd: number; sources: string[] };

/** Shown before the button runs, so nobody is surprised by a provider bill. */
export async function estimateBriefCost(): Promise<BriefEstimate> {
  const sources = ['our scan data', 'existing pages'];
  let costUsd = 0.01;
  const gsc = await prisma.gscStat.count();
  if (gsc > 0) sources.push('Search Console queries');
  const dataForSeo = await prisma.providerCredential.findUnique({ where: { provider: 'dataforseo' } });
  if (dataForSeo?.status === 'CONNECTED') {
    sources.push('DataForSEO SERP (about $0.002)');
    costUsd += 0.002;
  }
  return { costUsd, sources };
}

async function gatherContext(item: { primaryKeyword: string; type: ContentType; title: string; path: string }) {
  const keyword = item.primaryKeyword || item.title;
  const [gscRows, related, site] = await Promise.all([
    prisma.gscStat.findMany({
      where: { kind: 'query', key: { contains: keyword.split(' ')[0], mode: 'insensitive' } },
      orderBy: { impressions: 'desc' },
      take: 10,
    }),
    prisma.contentPage.findMany({
      where: { status: 'PUBLISHED' },
      orderBy: { updatedAt: 'desc' },
      take: 12,
      select: { path: true, title: true, summary: true },
    }),
    getSiteSettings().catch(() => null),
  ]);

  const stats = await locationStats({ marketCode: 'US', city: null, industryId: null, days: 90 }).catch(() => null);

  return {
    keyword,
    brand: site?.brandName ?? 'BrandStudio360',
    gsc: gscRows.map((row) => `${row.key} (${row.impressions} impressions, position ${row.position.toFixed(1)})`),
    related: related.map((page) => `${page.path} — ${page.title}`),
    stats: stats
      ? `Across ${stats.results} recent answers we scanned, ${Math.round(stats.shareNamingBusiness * 100)}% named at least one business and answers named ${stats.averageBusinessesNamed.toFixed(1)} businesses on average.`
      : 'No scan data yet.',
  };
}

export async function generateBrief(itemId: string, userId?: string | null): Promise<{ briefMd: string; costUsd: number }> {
  const item = await prisma.contentCalendarItem.findUniqueOrThrow({ where: { id: itemId } });
  const context = await gatherContext(item);

  const mock = [
    `# Brief: ${item.title}`,
    '',
    '## Search intent',
    `Someone searching "${context.keyword}" wants a direct answer and a next step.`,
    '',
    '## Angle',
    item.angle || 'Say what the current top results leave out, using our own scan data.',
    '',
    '## Outline',
    '- Answer the question in the first paragraph',
    '- What the data shows',
    '- What to fix first',
    '- FAQ',
    '',
    '## Internal links',
    ...context.related.slice(0, 3).map((page) => `- ${page}`),
    '',
    '## CTA',
    'Free check.',
  ].join('\n');

  const result = await generateText({
    kind: 'CONTENT',
    attribution: { userId: userId ?? null },
    mock,
    maxTokens: 1500,
    system:
      'You are a senior SEO strategist. Write a tight content brief a writer can follow. No filler, no marketing language, no invented statistics.',
    prompt: [
      `Page: ${item.title} (${item.type}) at ${item.path}`,
      `Primary keyword: ${context.keyword}`,
      item.angle ? `Angle from the calendar: ${item.angle}` : '',
      `Minimum words: ${MIN_WORDS[item.type] ?? 800}`,
      context.gsc.length ? `Search Console queries around this topic:\n${context.gsc.join('\n')}` : 'Search Console is not connected.',
      `Our own scan data: ${context.stats}`,
      `Existing pages we can link to:\n${context.related.join('\n')}`,
      '',
      'Return markdown with these sections: Search intent, Angle vs current top results, H2 outline, Questions to answer, Data to include, Internal links, CTA, Schema.',
    ]
      .filter(Boolean)
      .join('\n'),
  });

  const briefMd = result.text.trim() || mock;
  await prisma.contentCalendarItem.update({
    where: { id: itemId },
    data: { briefMd, status: item.status === 'IDEA' ? 'BRIEFED' : item.status },
  });
  return { briefMd, costUsd: result.costUsd };
}

function mockDraft(item: { title: string; type: ContentType; primaryKeyword: string }): string {
  const words = MIN_WORDS[item.type] ?? 800;
  const filler = Array.from({ length: Math.ceil(words / 20) }, (_, index) =>
    `Point ${index + 1}. [Reviewer: replace this with a checked fact about ${item.primaryKeyword || item.title}.]`,
  ).join(' ');
  return [
    `Answer the question in 25 to 70 words here. [Reviewer: write the real answer for ${item.title}.]`,
    '',
    '[[checker]]',
    '',
    '## What this covers',
    '',
    filler,
    '',
    '[[faq]]',
    '',
    '[[related]]',
  ].join('\n');
}

export type DraftResult = {
  pageId: string;
  lint: Awaited<ReturnType<typeof lintMarkdown>>;
  rounds: number;
  costUsd: number;
};

/**
 * Writes a draft for a calendar item and saves it as a NEEDS_REVIEW page.
 * The draft is linted and rewritten up to twice; it is never auto-published.
 */
export async function draftWithAi(itemId: string, userId?: string | null): Promise<DraftResult> {
  const item = await prisma.contentCalendarItem.findUniqueOrThrow({ where: { id: itemId } });
  const rules = await getSetting<string>('writing_rules', '');
  const site = await getSiteSettings().catch(() => null);

  const frontmatter = {
    type: item.type,
    slug: item.slug || item.path.split('/').filter(Boolean).pop() || 'draft',
    path: item.path,
    status: 'NEEDS_REVIEW',
    metaTitle: item.title.slice(0, 60),
    metaDescription: `${item.title}. ${item.angle}`.slice(0, 150),
    h1: item.title,
    primaryKeyword: item.primaryKeyword || item.title,
  };

  let costUsd = 0;
  let body = '';
  let lint = await lintMarkdown(toLintDocument(frontmatter, mockDraft(item)));
  let rounds = 0;

  for (let attempt = 0; attempt < 3; attempt++) {
    const instructions =
      attempt === 0
        ? [
            `Write the body of a ${item.type} page titled "${item.title}" for ${site?.brandName ?? 'BrandStudio360'}.`,
            `Primary keyword: ${item.primaryKeyword}.`,
            item.briefMd ? `Follow this brief:\n${item.briefMd}` : '',
            `At least ${MIN_WORDS[item.type] ?? 800} words. Start with the answer in 25 to 70 words. Use [[checker]] after the lead, [[faq]] near the end and [[related]] last.`,
            'Do not write an H1. Do not invent numbers, reviews or testimonials. Mark any fact that needs checking as [Reviewer: ...].',
          ]
            .filter(Boolean)
            .join('\n')
        : [
            'The draft below failed our content linter. Rewrite the flagged paragraphs. Keep everything that passed.',
            `Problems:\n${[...lint.errors, ...lint.warns].map((finding) => `- [${finding.rule}] ${finding.msg}`).join('\n')}`,
            '',
            body,
          ].join('\n');

    const result = await generateText({
      kind: 'CONTENT',
      attribution: { userId: userId ?? null },
      mock: mockDraft(item),
      maxTokens: 6000,
      system: rules || 'Write plainly and honestly for a business owner. Never invent facts.',
      prompt: instructions,
    });
    costUsd += result.costUsd;
    body = result.text.trim() || mockDraft(item);
    rounds = attempt + 1;
    lint = await lintMarkdown(toLintDocument(frontmatter, body));
    if (lint.pass || isAiMock()) break;
  }

  const page = await prisma.contentPage.upsert({
    where: { path: item.path },
    create: {
      type: item.type,
      slug: frontmatter.slug,
      path: item.path,
      title: item.title,
      metaTitle: frontmatter.metaTitle,
      metaDescription: frontmatter.metaDescription,
      h1: item.title,
      primaryKeyword: frontmatter.primaryKeyword,
      bodyMd: body,
      status: 'NEEDS_REVIEW',
      indexable: false,
      lintScore: lint.score,
      lintReport: { errors: lint.errors, warns: lint.warns },
      editedInAdmin: true,
      authorId: site?.defaultAuthorId ?? null,
    },
    update: {
      bodyMd: body,
      status: 'NEEDS_REVIEW',
      lintScore: lint.score,
      lintReport: { errors: lint.errors, warns: lint.warns },
      editedInAdmin: true,
    },
  });

  await prisma.contentRevision.create({
    data: { pageId: page.id, bodyMd: body, editorId: userId ?? null, note: `AI draft (${rounds} round${rounds === 1 ? '' : 's'})` },
  });
  await prisma.contentCalendarItem.update({ where: { id: itemId }, data: { status: 'REVIEW', pageId: page.id } });

  return { pageId: page.id, lint, rounds, costUsd };
}

/** Publish rules from spec 14.4.6. */
export function canPublish(page: { type: ContentType; humanReviewed: boolean; lintScore: number | null }): { ok: boolean; reason: string } {
  if (HUMAN_REVIEW_TYPES.includes(page.type)) {
    if (!page.humanReviewed) return { ok: false, reason: 'A person has to review this type before it goes live.' };
    if ((page.lintScore ?? 0) < 85) return { ok: false, reason: 'The content linter has to pass (score 85 or more).' };
  }
  return { ok: true, reason: '' };
}
