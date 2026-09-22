import { unstable_cache } from 'next/cache';
import { prisma } from '@/lib/db';
import type { ContentStatus, ContentType } from '@/generated/prisma/enums';
import { applyVariables, variablesOf, type ContentVariables } from './markdown';

/**
 * Read side of the CMS (spec 11.2). Pages are cached for a day under
 * `page:<path>` and the shared `content` tag; admin saves revalidate both.
 */

export const CONTENT_TAG = 'content';
export const pageTag = (path: string) => `page:${path}`;

/** Statuses a visitor can load (NOINDEX_DATA_PENDING renders, with noindex). */
export const VISIBLE_STATUSES: ContentStatus[] = ['PUBLISHED', 'NOINDEX_DATA_PENDING'];

export function normalizePath(path: string): string {
  const clean = `/${path}`.replace(/\/+/g, '/').replace(/\/$/, '');
  return clean === '' ? '/' : clean.toLowerCase();
}

const PAGE_INCLUDE = {
  industry: { select: { id: true, slug: true, name: true, isLocal: true, schemaTypes: true } },
  author: { select: { id: true, name: true, authorSlug: true, jobTitle: true, bio: true, linkedinUrl: true, image: true } },
} as const;

export type LoadedPage = NonNullable<Awaited<ReturnType<typeof loadPage>>>;

/** `{{brand}}` and friends in titles, summaries and FAQ, filled from SiteSetting at render time. */
async function contentVariables(): Promise<ContentVariables> {
  const { siteInfo } = await import('@/lib/seo/site');
  return variablesOf(await siteInfo());
}

function fillSummary<T extends { title: string; summary: string }>(row: T, vars: ContentVariables): T {
  return { ...row, title: applyVariables(row.title, vars), summary: applyVariables(row.summary, vars) };
}

async function loadPage(path: string) {
  return prisma.contentPage.findUnique({ where: { path: normalizePath(path) }, include: PAGE_INCLUDE });
}

/** The page at a path in any status (admin preview, redirects and 410 decide what to do with it). */
export function getPageAnyStatus(path: string) {
  return loadPage(path);
}

/** A visitor-visible page, cached a day. Null when missing or not visible. */
export async function getVisiblePage(path: string): Promise<LoadedPage | null> {
  const normalized = normalizePath(path);
  const cached = unstable_cache(() => loadPage(normalized), ['content-page', normalized], {
    tags: [pageTag(normalized), CONTENT_TAG],
    revalidate: 86_400,
  });
  const page = await cached();
  if (!page || !VISIBLE_STATUSES.includes(page.status)) return null;
  const vars = await contentVariables();
  const faq = Array.isArray(page.faq)
    ? page.faq.map((item) =>
        item && typeof item === 'object' && !Array.isArray(item)
          ? Object.fromEntries(Object.entries(item).map(([key, value]) => [key, typeof value === 'string' ? applyVariables(value, vars) : value]))
          : item,
      )
    : page.faq;
  // unstable_cache serializes: bring the dates back.
  return {
    ...fillSummary(page, vars),
    metaTitle: applyVariables(page.metaTitle, vars),
    metaDescription: applyVariables(page.metaDescription, vars),
    h1: applyVariables(page.h1, vars),
    faq,
    publishedAt: page.publishedAt ? new Date(page.publishedAt) : null,
    updatedAt: new Date(page.updatedAt),
    createdAt: new Date(page.createdAt),
  };
}

export type PageSummary = {
  path: string;
  title: string;
  summary: string;
  type: ContentType;
  updatedAt: Date;
};

/** Published pages of some types, for hubs, llms.txt and sitemaps. */
export async function listPublished(types?: ContentType[], options: { indexableOnly?: boolean } = {}): Promise<PageSummary[]> {
  const rows = await prisma.contentPage.findMany({
    where: {
      status: 'PUBLISHED',
      ...(types ? { type: { in: types } } : {}),
      ...(options.indexableOnly ? { indexable: true } : {}),
    },
    orderBy: [{ type: 'asc' }, { title: 'asc' }],
    select: { path: true, title: true, summary: true, type: true, updatedAt: true },
  });
  const vars = await contentVariables();
  return rows.map((row) => fillSummary(row, vars));
}

const RELATED_BY_TYPE: Partial<Record<ContentType, ContentType[]>> = {
  INDUSTRY: ['CITY', 'INDUSTRY_CITY', 'GUIDE', 'TOOL'],
  INDUSTRY_CITY: ['INDUSTRY', 'CITY'],
  CITY: ['INDUSTRY', 'COUNTRY', 'INDUSTRY_CITY'],
  COUNTRY: ['CITY', 'INDUSTRY'],
  GUIDE: ['TOOL', 'GUIDE', 'INDUSTRY'],
  BLOG: ['GUIDE', 'TOOL'],
  TOOL: ['TOOL', 'GUIDE'],
  SERVICE: ['SERVICE', 'GUIDE'],
  ALTERNATIVE: ['ALTERNATIVE', 'SERVICE'],
};

/**
 * 3–6 internal links (spec 11.6): explicit `internalLinks` first, then pages
 * sharing the industry or market, then the natural neighbours by type.
 */
export async function relatedPages(page: {
  id: string;
  type: ContentType;
  industryId: string | null;
  marketCode: string | null;
  internalLinks: unknown;
}): Promise<PageSummary[]> {
  const explicit = Array.isArray(page.internalLinks)
    ? page.internalLinks.filter((value): value is string => typeof value === 'string')
    : [];
  const neighbourTypes = RELATED_BY_TYPE[page.type] ?? ['GUIDE', 'TOOL'];

  const [pinned, similar] = await Promise.all([
    explicit.length
      ? prisma.contentPage.findMany({
          where: { path: { in: explicit.map(normalizePath) }, status: 'PUBLISHED' },
          select: { path: true, title: true, summary: true, type: true, updatedAt: true },
        })
      : Promise.resolve([]),
    prisma.contentPage.findMany({
      where: {
        id: { not: page.id },
        status: 'PUBLISHED',
        OR: [
          ...(page.industryId ? [{ industryId: page.industryId }] : []),
          ...(page.marketCode ? [{ marketCode: page.marketCode, type: { in: neighbourTypes } }] : []),
          { type: { in: neighbourTypes } },
        ],
      },
      orderBy: { updatedAt: 'desc' },
      take: 12,
      select: { path: true, title: true, summary: true, type: true, updatedAt: true, industryId: true, marketCode: true },
    }),
  ]);

  // Same industry or market ranks above a merely similar type.
  const score = (row: (typeof similar)[number]) =>
    (page.industryId && row.industryId === page.industryId ? 2 : 0) + (page.marketCode && row.marketCode === page.marketCode ? 1 : 0);
  const ranked = [...similar].sort((a, b) => score(b) - score(a));

  const seen = new Set<string>();
  const out: PageSummary[] = [];
  const vars = await contentVariables();
  for (const row of [...pinned, ...ranked]) {
    if (seen.has(row.path) || out.length >= 6) continue;
    seen.add(row.path);
    out.push(fillSummary({ path: row.path, title: row.title, summary: row.summary, type: row.type, updatedAt: row.updatedAt }, vars));
  }
  return out;
}

/** Site search for the 404 page and the WebSite SearchAction. */
export async function searchPages(query: string): Promise<PageSummary[]> {
  const q = query.trim().slice(0, 80);
  if (q.length < 2) return [];
  return prisma.contentPage.findMany({
    where: {
      status: 'PUBLISHED',
      OR: [
        { title: { contains: q, mode: 'insensitive' } },
        { summary: { contains: q, mode: 'insensitive' } },
        { primaryKeyword: { contains: q, mode: 'insensitive' } },
        { bodyMd: { contains: q, mode: 'insensitive' } },
      ],
    },
    take: 20,
    orderBy: { updatedAt: 'desc' },
    select: { path: true, title: true, summary: true, type: true, updatedAt: true },
  });
}

export type FaqItem = { q: string; a: string };

export function faqOf(value: unknown): FaqItem[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((item) => (item && typeof item === 'object' ? (item as Record<string, unknown>) : {}))
    .filter((item) => typeof item.q === 'string' && typeof item.a === 'string')
    .map((item) => ({ q: String(item.q), a: String(item.a) }));
}
