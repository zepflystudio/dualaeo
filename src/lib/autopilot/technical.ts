import { z } from 'zod';
import { generateText, parseJsonObject } from '@/lib/ai/text';
import { prisma } from '@/lib/db';
import { safeFetchText } from '@/lib/fetch/safeFetch';
import { parseHtml, parseSitemap } from '@/lib/html';
import { resolvePublishers } from '@/lib/publishers';
import { AI_CRAWLERS, type InventoryPage } from '@/lib/publishers/types';
import type { Prisma } from '@/generated/prisma/client';
import type { AssetType } from '@/generated/prisma/enums';
import { logAutopilotEvent } from './events';
import { ensureBrandFacts, factsBlock } from './facts';
import { readAutopilotSettings } from './settings';

/**
 * Technical SEO autopilot (spec 20, A6): inventory from the platform plus a
 * sitemap crawl, issues per page, then fixes written as assets that go through
 * the same quality gate and publish chain as everything else.
 */
export type PageIssue =
  | 'missing_title'
  | 'title_length'
  | 'missing_description'
  | 'description_length'
  | 'duplicate_title'
  | 'h1_count'
  | 'thin_content'
  | 'images_missing_alt'
  | 'no_structured_data'
  | 'not_found'
  | 'broken_internal_link';

const MAX_PAGES = 200;

/** Issues for one parsed page. Pure. */
export function pageIssues(page: {
  statusCode: number | null;
  title: string | null;
  metaDescription: string | null;
  h1Count: number;
  wordCount: number;
  imagesMissingAlt: number;
  jsonLdCount: number;
}): PageIssue[] {
  if (page.statusCode && page.statusCode >= 400) return ['not_found'];
  const issues: PageIssue[] = [];
  if (!page.title) issues.push('missing_title');
  else if (page.title.length < 15 || page.title.length > 65) issues.push('title_length');
  if (!page.metaDescription) issues.push('missing_description');
  else if (page.metaDescription.length < 70 || page.metaDescription.length > 170) issues.push('description_length');
  if (page.h1Count !== 1) issues.push('h1_count');
  if (page.wordCount < 250) issues.push('thin_content');
  if (page.imagesMissingAlt > 0) issues.push('images_missing_alt');
  if (page.jsonLdCount === 0) issues.push('no_structured_data');
  return issues;
}

/** The closest live page for a dead path, by shared slug words. Pure. */
export function bestRedirectTarget(deadPath: string, livePaths: string[]): string | null {
  const words = (path: string) => new Set(path.toLowerCase().split(/[^a-z0-9]+/).filter((word) => word.length > 2));
  const dead = words(deadPath);
  if (dead.size === 0) return null;
  let best: { path: string; score: number } | null = null;
  for (const path of livePaths) {
    const candidate = words(path);
    let shared = 0;
    for (const word of dead) if (candidate.has(word)) shared++;
    const score = shared / Math.max(dead.size, candidate.size);
    if (shared > 0 && (!best || score > best.score)) best = { path, score };
  }
  return best && best.score >= 0.34 ? best.path : null;
}

async function sitemapUrls(origin: string): Promise<string[]> {
  const found = new Set<string>();
  const queue = [`${origin}/sitemap.xml`, `${origin}/sitemap_index.xml`];
  const robots = await safeFetchText(`${origin}/robots.txt`, { cache: true }).catch(() => null);
  for (const line of robots?.ok ? robots.body.split(/\r?\n/) : []) {
    const match = /^sitemap:\s*(\S+)/i.exec(line.trim());
    if (match) queue.unshift(match[1]);
  }
  const seen = new Set<string>();
  while (queue.length && found.size < MAX_PAGES && seen.size < 10) {
    const next = queue.shift() as string;
    if (seen.has(next)) continue;
    seen.add(next);
    const response = await safeFetchText(next, { cache: true }).catch(() => null);
    if (!response?.ok) continue;
    const { urls, sitemaps } = parseSitemap(response.body);
    queue.push(...sitemaps);
    for (const url of urls) found.add(url);
  }
  return [...found].slice(0, MAX_PAGES);
}

/** Crawls the client site and refreshes the SitePage inventory. */
export async function crawlSite(workspaceId: string): Promise<{ pages: number; withIssues: number }> {
  const workspace = await prisma.workspace.findUniqueOrThrow({ where: { id: workspaceId } });
  const origin = `https://${workspace.domain.replace(/^https?:\/\//, '').replace(/\/$/, '')}`;

  const { primary } = await resolvePublishers(workspaceId).catch(() => ({ primary: null }));
  const inventory: InventoryPage[] = primary?.inventory ? await primary.inventory().catch(() => []) : [];
  const byUrl = new Map(inventory.map((page) => [page.url.replace(/\/$/, ''), page]));

  const urls = new Set<string>([`${origin}/`, ...inventory.map((page) => page.url), ...(await sitemapUrls(origin))]);
  const crawled: { url: string; title: string | null; status: number; links: string[] }[] = [];

  for (const url of [...urls].slice(0, MAX_PAGES)) {
    const response = await safeFetchText(url, { cache: false }).catch(() => null);
    const status = response?.status ?? 0;
    const facts = response?.ok ? parseHtml(response.body) : null;
    const known = byUrl.get(url.replace(/\/$/, ''));
    const missingAlt = known?.imagesMissingAlt ?? [];
    const wordCount = facts ? facts.text.split(/\s+/).filter(Boolean).length : 0;
    const issues = facts
      ? pageIssues({
          statusCode: status,
          title: facts.title,
          metaDescription: facts.metaDescription,
          h1Count: facts.h1Count,
          wordCount,
          imagesMissingAlt: Math.max(missingAlt.length, facts.images - facts.imagesWithAlt),
          jsonLdCount: facts.jsonLd.length,
        })
      : status >= 400
        ? (['not_found'] as PageIssue[])
        : [];

    crawled.push({ url, title: facts?.title ?? null, status, links: facts?.links ?? [] });
    await prisma.sitePage.upsert({
      where: { workspaceId_url: { workspaceId, url } },
      create: {
        workspaceId,
        url,
        title: facts?.title ?? known?.title ?? null,
        metaDescription: facts?.metaDescription ?? known?.metaDescription ?? null,
        h1: facts?.headings.find((heading) => heading.level === 1)?.text ?? null,
        wordCount,
        statusCode: status || null,
        platformRef: known?.platformRef ?? null,
        pageType: known?.pageType ?? null,
        issues: issues as unknown as Prisma.InputJsonValue,
        imagesMissingAlt: missingAlt as unknown as Prisma.InputJsonValue,
        lastModifiedAt: known?.lastModifiedAt ? new Date(known.lastModifiedAt) : null,
        lastCrawledAt: new Date(),
      },
      update: {
        title: facts?.title ?? known?.title ?? null,
        metaDescription: facts?.metaDescription ?? known?.metaDescription ?? null,
        h1: facts?.headings.find((heading) => heading.level === 1)?.text ?? null,
        wordCount,
        statusCode: status || null,
        platformRef: known?.platformRef ?? undefined,
        pageType: known?.pageType ?? undefined,
        issues: issues as unknown as Prisma.InputJsonValue,
        imagesMissingAlt: missingAlt as unknown as Prisma.InputJsonValue,
        lastModifiedAt: known?.lastModifiedAt ? new Date(known.lastModifiedAt) : undefined,
        lastCrawledAt: new Date(),
      },
    });
  }

  // Duplicate titles across the site.
  const titles = new Map<string, string[]>();
  for (const page of crawled) if (page.title) titles.set(page.title.toLowerCase(), [...(titles.get(page.title.toLowerCase()) ?? []), page.url]);
  for (const group of titles.values()) {
    if (group.length < 2) continue;
    for (const url of group.slice(1)) {
      const row = await prisma.sitePage.findUnique({ where: { workspaceId_url: { workspaceId, url } } });
      if (!row) continue;
      const issues = new Set([...(row.issues as string[]), 'duplicate_title']);
      await prisma.sitePage.update({ where: { id: row.id }, data: { issues: [...issues] } });
    }
  }

  const withIssues = await prisma.sitePage.count({ where: { workspaceId, NOT: { issues: { equals: [] } } } });
  await logAutopilotEvent({ workspaceId, kind: 'technical.crawled', title: `Checked ${crawled.length} pages; ${withIssues} have something to fix`, detail: { pages: crawled.length } });
  return { pages: crawled.length, withIssues };
}

const metaBatchSchema = z.object({
  pages: z.array(z.object({ url: z.string(), title: z.string().max(70), description: z.string().max(170) })),
});

const altBatchSchema = z.object({ items: z.array(z.object({ imageUrl: z.string(), alt: z.string().max(125) })) });

async function createFixAsset(workspaceId: string, type: AssetType, title: string, content: unknown, targetUrl: string): Promise<string | null> {
  const body = JSON.stringify(content);
  const open = await prisma.asset.findFirst({ where: { workspaceId, type, targetUrl, status: { in: ['DRAFT', 'CLIENT_APPROVED', 'TEAM_APPROVED'] } } });
  if (open) return null;
  const asset = await prisma.asset.create({ data: { workspaceId, type, title, content: body, targetUrl, status: 'DRAFT', createdBy: 'autopilot' } });
  const { enqueue } = await import('@/jobs/boss');
  const { QUEUES } = await import('@/jobs/queues');
  await enqueue(QUEUES.autopilotAsset, { assetId: asset.id }, { singletonKey: `autopilot:${asset.id}` });
  return asset.id;
}

/** Turns the inventory's issues into fix assets: meta, alt text, redirects, robots. At most 25 per run. */
export async function planTechnicalFixes(workspaceId: string, jobId?: string): Promise<{ created: number }> {
  const workspace = await prisma.workspace.findUniqueOrThrow({ where: { id: workspaceId } });
  if (!readAutopilotSettings(workspace.autopilotSettings).technicalFixes) return { created: 0 };
  const facts = await ensureBrandFacts(workspaceId, jobId);
  const attribution = { workspaceId, jobId };
  const pages = await prisma.sitePage.findMany({
    where: { workspaceId, lastCrawledAt: { not: null } },
    orderBy: [{ impressions28d: 'desc' }, { updatedAt: 'desc' }],
    take: MAX_PAGES,
  });
  let created = 0;
  const has = (issues: unknown, issue: PageIssue) => Array.isArray(issues) && issues.includes(issue);

  // 1. Titles and descriptions, in batches of 10 pages per model call.
  const metaPages = pages
    .filter((page) => page.statusCode === 200 && ['missing_title', 'title_length', 'missing_description', 'description_length', 'duplicate_title'].some((issue) => has(page.issues, issue as PageIssue)))
    .slice(0, 20);
  for (let start = 0; start < metaPages.length; start += 10) {
    const batch = metaPages.slice(start, start + 10);
    const mock = JSON.stringify({
      pages: batch.map((page) => ({
        url: page.url,
        title: `${(page.h1 ?? page.title ?? workspace.name).slice(0, 40)} | ${workspace.name}`.slice(0, 60),
        description: `${(page.h1 ?? page.title ?? workspace.name).slice(0, 60)}: ${facts.summary}`.slice(0, 155).padEnd(80, '.'),
      })),
    });
    const result = await generateText({
      task: 'short',
      json: true,
      kind: 'CONTENT',
      attribution,
      maxTokens: 2000,
      system: 'You write SEO titles (45-60 characters) and meta descriptions (120-155 characters) that describe the page honestly. No hype, no claims beyond the facts.',
      prompt: `FACTS:\n${factsBlock(facts)}\n\nPages:\n${batch.map((page) => `- ${page.url} | current title: ${page.title ?? '(none)'} | H1: ${page.h1 ?? '(none)'}`).join('\n')}\n\nReply as JSON {"pages":[{"url":"...","title":"...","description":"..."}]} with one entry per page, unique titles.`,
      mock,
    }).catch(() => ({ text: mock }));
    const parsed = metaBatchSchema.safeParse(parseJsonObject(result.text));
    for (const entry of parsed.success ? parsed.data.pages : []) {
      const page = batch.find((candidate) => candidate.url === entry.url);
      if (!page) continue;
      if (await createFixAsset(workspaceId, 'PAGE_META', `Title and description: ${new URL(page.url).pathname}`, { url: page.url, title: entry.title, description: entry.description, platformRef: page.platformRef ?? undefined }, page.url)) created++;
    }
  }

  // 2. Alt text for images the platform reported (it knows the image ids; the page crawl does not).
  const altPages = pages.filter((page) => Array.isArray(page.imagesMissingAlt) && (page.imagesMissingAlt as unknown[]).length > 0).slice(0, 10);
  for (const page of altPages) {
    const images = (page.imagesMissingAlt as { imageUrl: string; context?: string }[]).slice(0, 15);
    const mock = JSON.stringify({ items: images.map((image) => ({ imageUrl: image.imageUrl, alt: `${(page.h1 ?? page.title ?? workspace.name).slice(0, 80)}` })) });
    const result = await generateText({
      task: 'short',
      json: true,
      kind: 'CONTENT',
      attribution,
      maxTokens: 1200,
      system: 'You write image alt text from the page context and file name: concise (under 125 characters), descriptive, no "image of", no keyword stuffing.',
      prompt: `Page: ${page.url} — ${page.title ?? ''} (H1: ${page.h1 ?? ''})\nImages:\n${images.map((image) => `- ${image.imageUrl}${image.context ? ` (${image.context})` : ''}`).join('\n')}\n\nReply as JSON {"items":[{"imageUrl":"...","alt":"..."}]}`,
      mock,
    }).catch(() => ({ text: mock }));
    const parsed = altBatchSchema.safeParse(parseJsonObject(result.text));
    const items = (parsed.success ? parsed.data.items : []).filter((item) => item.alt.trim());
    if (items.length && (await createFixAsset(workspaceId, 'ALT_TEXT', `Alt text: ${items.length} images on ${new URL(page.url).pathname}`, { items: items.map((item) => ({ ...item, pageUrl: page.url })) }, page.url))) created++;
  }

  // 3. Dead pages get a redirect to the closest live page.
  const live = pages.filter((page) => page.statusCode === 200).map((page) => new URL(page.url).pathname);
  for (const dead of pages.filter((page) => page.statusCode && page.statusCode >= 400).slice(0, 10)) {
    const from = new URL(dead.url).pathname;
    const target = bestRedirectTarget(from, live);
    if (!target) continue;
    const to = new URL(target, dead.url).toString();
    if (await createFixAsset(workspaceId, 'REDIRECT', `Redirect ${from} → ${target}`, { from: dead.url, to, code: 301 }, dead.url)) created++;
  }

  // 4. AI crawlers blocked in robots.txt.
  const origin = `https://${workspace.domain}`;
  const robots = await safeFetchText(`${origin}/robots.txt`, { cache: false }).catch(() => null);
  if (robots?.ok) {
    const { parseRobots, robotsAllows } = await import('@/lib/fetch/safeFetch');
    const groups = parseRobots(robots.body);
    const blocked = AI_CRAWLERS.filter((agent) => !robotsAllows(groups, agent, '/'));
    if (blocked.length) {
      const asset = await prisma.asset.findFirst({ where: { workspaceId, type: 'ROBOTS', status: { in: ['DRAFT', 'CLIENT_APPROVED'] } } });
      if (!asset) {
        const row = await prisma.asset.create({
          data: { workspaceId, type: 'ROBOTS', title: `Let ${blocked.length} AI crawlers read the site`, content: JSON.stringify({ allowAgents: blocked, sitemapUrl: `${origin}/sitemap.xml` }), targetUrl: `${origin}/robots.txt`, createdBy: 'autopilot' },
        });
        const { enqueue } = await import('@/jobs/boss');
        const { QUEUES } = await import('@/jobs/queues');
        await enqueue(QUEUES.autopilotAsset, { assetId: row.id }, { singletonKey: `autopilot:${row.id}` });
        created++;
      }
    }
  }

  if (created) await logAutopilotEvent({ workspaceId, kind: 'technical.planned', title: `Prepared ${created} technical fixes` });
  return { created };
}

/** After a post goes live, link to it from up to two related pages. */
export async function linkNewPost(assetId: string): Promise<{ created: number }> {
  const post = await prisma.asset.findUniqueOrThrow({ where: { id: assetId } });
  if (post.type !== 'BLOG_POST' || post.status !== 'PUBLISHED' || !post.publishedUrl) return { created: 0 };
  const keyword = String(((post.meta ?? {}) as { keyword?: string }).keyword ?? post.title).toLowerCase();
  const words = keyword.split(/\s+/).filter((word) => word.length > 3);

  const pages = await prisma.sitePage.findMany({
    where: { workspaceId: post.workspaceId, statusCode: 200, url: { not: post.publishedUrl } },
    select: { url: true, title: true, h1: true, platformRef: true },
    take: 200,
  });
  const scored = pages
    .map((page) => {
      const text = `${page.title ?? ''} ${page.h1 ?? ''}`.toLowerCase();
      return { page, score: words.filter((word) => text.includes(word)).length };
    })
    .filter((row) => row.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 2);

  // The anchor is the most specific phrase both pages share, so it reads naturally where it lands.
  const anchor = words.slice(0, 3).join(' ');
  let created = 0;
  for (const { page } of scored) {
    if (await createFixAsset(post.workspaceId, 'INTERNAL_LINKS', `Link to "${post.title}" from ${new URL(page.url).pathname}`, { url: page.url, platformRef: page.platformRef ?? undefined, links: [{ anchor, href: post.publishedUrl }] }, page.url)) created++;
  }
  return { created };
}
