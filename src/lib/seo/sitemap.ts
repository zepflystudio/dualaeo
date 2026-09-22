import { prisma } from '@/lib/db';
import { BLOG_POSTS } from '@/content/blog';
import { TOOLS } from '@/lib/tools/registry';
import type { ContentType } from '@/generated/prisma/enums';
import { absoluteUrl, siteInfo } from './site';

/**
 * Segmented sitemaps (spec 11.6): /sitemap.xml indexes /sitemaps/<segment>.xml.
 * Only PUBLISHED + indexable pages, each with lastmod, at most 5,000 per file.
 */
export const SEGMENTS: Record<string, ContentType[]> = {
  pages: ['HOME', 'CORE', 'SERVICE', 'HUB', 'REPORT', 'LEGAL'],
  tools: ['TOOL'],
  industries: ['INDUSTRY', 'INDUSTRY_CITY'],
  locations: ['COUNTRY', 'CITY'],
  guides: ['GUIDE'],
  blog: ['BLOG'],
  alternatives: ['ALTERNATIVE'],
};
export const PER_FILE = 5000;

export type SitemapEntry = { loc: string; lastmod: string };

/** Routes that exist in code whether or not the CMS has a page for them yet. */
function codeRoutes(segment: string): { path: string; lastmod: Date }[] {
  const now = new Date();
  if (segment === 'pages') return ['/', '/ai-visibility-checker', '/pricing', '/contact'].map((path) => ({ path, lastmod: now }));
  if (segment === 'tools') return [{ path: '/tools', lastmod: now }, ...TOOLS.map((tool) => ({ path: tool.path, lastmod: now }))];
  if (segment === 'blog') return [{ path: '/blog', lastmod: now }, ...BLOG_POSTS.map((post) => ({ path: `/blog/${post.slug}`, lastmod: new Date(post.date) }))];
  return [];
}

export async function segmentEntries(segment: string): Promise<SitemapEntry[]> {
  const types = SEGMENTS[segment];
  if (!types) return [];
  const site = await siteInfo();
  const [pages, hidden] = await Promise.all([
    prisma.contentPage.findMany({
      where: { type: { in: types }, status: 'PUBLISHED', indexable: true },
      select: { path: true, updatedAt: true, canonical: true },
      orderBy: { path: 'asc' },
    }),
    // A code route whose CMS page is not public (or points elsewhere) stays out too.
    prisma.contentPage.findMany({
      where: { OR: [{ status: { not: 'PUBLISHED' } }, { indexable: false }, { canonical: { not: null } }] },
      select: { path: true },
    }),
  ]);
  const excluded = new Set(hidden.map((row) => row.path));
  const byPath = new Map<string, Date>();
  for (const route of codeRoutes(segment)) if (!excluded.has(route.path)) byPath.set(route.path, route.lastmod);
  // A page with a canonical elsewhere is not listed; the canonical target is.
  for (const page of pages) if (!page.canonical) byPath.set(page.path, page.updatedAt);
  return [...byPath.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([path, lastmod]) => ({ loc: absoluteUrl(site, path), lastmod: lastmod.toISOString() }));
}

const xmlEscape = (value: string) =>
  value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function urlsetXml(entries: SitemapEntry[]): string {
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...entries.map((entry) => `  <url><loc>${xmlEscape(entry.loc)}</loc><lastmod>${entry.lastmod}</lastmod></url>`),
    '</urlset>',
  ].join('\n');
}

/** The index: every segment file, split into numbered parts past 5,000 URLs. */
export async function sitemapIndexXml(): Promise<string> {
  const site = await siteInfo();
  const files: { loc: string; lastmod: string }[] = [];
  for (const segment of Object.keys(SEGMENTS)) {
    const entries = await segmentEntries(segment);
    if (entries.length === 0) continue;
    const parts = Math.ceil(entries.length / PER_FILE);
    const lastmod = entries.reduce((latest, entry) => (entry.lastmod > latest ? entry.lastmod : latest), entries[0].lastmod);
    for (let part = 1; part <= parts; part += 1) {
      files.push({ loc: `${site.origin}/sitemaps/${part === 1 ? segment : `${segment}-${part}`}.xml`, lastmod });
    }
  }
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...files.map((file) => `  <sitemap><loc>${xmlEscape(file.loc)}</loc><lastmod>${file.lastmod}</lastmod></sitemap>`),
    '</sitemapindex>',
  ].join('\n');
}

/** "guides" or "guides-2" → the entries of that file. */
export async function sitemapFileXml(name: string): Promise<string | null> {
  const match = name.match(/^([a-z]+)(?:-(\d+))?$/);
  if (!match || !SEGMENTS[match[1]]) return null;
  const part = Number(match[2] ?? 1);
  const entries = await segmentEntries(match[1]);
  const slice = entries.slice((part - 1) * PER_FILE, part * PER_FILE);
  if (part > 1 && slice.length === 0) return null;
  return urlsetXml(slice);
}
