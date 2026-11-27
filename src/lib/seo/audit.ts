import { prisma } from '@/lib/db';
import { isAiMock } from '@/lib/env';
import { parseHtml } from '@/lib/html';
import { getProviderConfig } from '@/lib/settings';
import { absoluteUrl, siteInfo } from './site';
import { segmentEntries, SEGMENTS } from './sitemap';
import type { IssueSeverity } from '@/generated/prisma/enums';

/**
 * Nightly crawl of our own site (spec 14.4.7). It fetches the pages in our
 * sitemap, checks the things that break AI and search visibility, and keeps
 * `SeoIssue` in sync: new problems are inserted, fixed ones get `resolvedAt`.
 *
 * Our own URLs are not user-supplied, so `safeFetch` is not required here.
 */

export type AuditFinding = { severity: IssueSeverity; type: string; url: string; hint: string };

const MAX_PAGES = 200;
const TIMEOUT_MS = 15_000;

type Fetched = { url: string; status: number; html: string; bytes: number };

async function fetchPage(url: string): Promise<Fetched | null> {
  try {
    const response = await fetch(url, {
      redirect: 'follow',
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: { 'user-agent': 'BrandStudio360-audit/1.0' },
    });
    const html = await response.text();
    return { url, status: response.status, html, bytes: Buffer.byteLength(html) };
  } catch {
    return null;
  }
}

function lengthIssues(facts: ReturnType<typeof parseHtml>, url: string): AuditFinding[] {
  const out: AuditFinding[] = [];
  const title = facts.title ?? '';
  const description = facts.metaDescription ?? '';

  if (!title) out.push({ severity: 'HIGH', type: 'title.missing', url, hint: 'Add a <title>.' });
  else if (title.length > 65) out.push({ severity: 'LOW', type: 'title.long', url, hint: `Title is ${title.length} characters.` });

  if (!description) out.push({ severity: 'MEDIUM', type: 'meta.missing', url, hint: 'Add a meta description of 120–158 characters.' });
  else if (description.length < 120 || description.length > 158) {
    out.push({ severity: 'LOW', type: 'meta.length', url, hint: `Meta description is ${description.length} characters.` });
  }

  if (facts.h1Count === 0) out.push({ severity: 'HIGH', type: 'h1.missing', url, hint: 'Every page needs exactly one H1.' });
  if (facts.h1Count > 1) out.push({ severity: 'MEDIUM', type: 'h1.multiple', url, hint: `${facts.h1Count} H1 elements found.` });

  if (facts.textLength < 500) {
    out.push({ severity: 'HIGH', type: 'content.thin', url, hint: 'Less than 500 characters render without JavaScript.' });
  }
  if (facts.images > facts.imagesWithAlt) {
    out.push({ severity: 'LOW', type: 'image.alt', url, hint: `${facts.images - facts.imagesWithAlt} images without alt text.` });
  }
  if (facts.jsonLd.length === 0) out.push({ severity: 'MEDIUM', type: 'schema.missing', url, hint: 'No JSON-LD found on the page.' });
  if (!facts.landmarks.main) out.push({ severity: 'LOW', type: 'landmark.main', url, hint: 'Wrap the content in <main>.' });
  return out;
}

export async function runSeoAudit(now: Date = new Date()): Promise<{ crawled: number; findings: number; resolved: number }> {
  const site = await siteInfo();
  const findings: AuditFinding[] = [];

  // 1. The files every crawler looks for.
  for (const [path, type] of [
    ['/robots.txt', 'robots'],
    ['/sitemap.xml', 'sitemap'],
    ['/llms.txt', 'llms'],
  ] as const) {
    const url = absoluteUrl(site, path);
    const response = await fetchPage(url);
    if (!response || response.status >= 400) {
      findings.push({ severity: 'CRITICAL', type: `${type}.unreachable`, url, hint: `${path} returned ${response?.status ?? 'no response'}.` });
      continue;
    }
    if (type === 'sitemap' && !response.html.includes('<urlset') && !response.html.includes('<sitemapindex')) {
      findings.push({ severity: 'HIGH', type: 'sitemap.invalid', url, hint: 'The sitemap is not valid XML.' });
    }
    if (type === 'robots' && /Disallow:\s*\/\s*$/im.test(response.html) && /User-agent:\s*\*/i.test(response.html)) {
      findings.push({ severity: 'CRITICAL', type: 'robots.blocks_all', url, hint: 'robots.txt disallows everything for all crawlers.' });
    }
  }

  // 2. Pages from our own sitemap segments.
  const entries = (await Promise.all(Object.keys(SEGMENTS).map((segment) => segmentEntries(segment)))).flat();
  const unique = [...new Set(entries.map((entry) => entry.loc))].slice(0, MAX_PAGES);
  const seen = new Map<string, number>();
  let crawled = 0;

  const internalLinks = new Map<string, number>();
  const titles = new Map<string, string[]>();
  for (const url of unique) {
    const response = await fetchPage(url);
    if (!response) {
      findings.push({ severity: 'HIGH', type: 'page.unreachable', url, hint: 'The page did not respond.' });
      continue;
    }
    crawled++;
    seen.set(url, response.status);
    if (response.status >= 400) {
      findings.push({ severity: 'CRITICAL', type: 'page.error', url, hint: `Returned ${response.status}.` });
      continue;
    }
    if (response.bytes > 900_000) {
      findings.push({ severity: 'LOW', type: 'page.weight', url, hint: `${Math.round(response.bytes / 1024)} KB of HTML.` });
    }

    const facts = parseHtml(response.html);
    findings.push(...lengthIssues(facts, url));
    if (facts.title) titles.set(facts.title, [...(titles.get(facts.title) ?? []), url]);

    if (facts.canonical) {
      const canonical = facts.canonical.startsWith('http') ? facts.canonical : absoluteUrl(site, facts.canonical);
      if (canonical.replace(/\/$/, '') !== url.replace(/\/$/, '')) {
        findings.push({ severity: 'LOW', type: 'canonical.mismatch', url, hint: `Canonical points to ${canonical}.` });
      }
    }
    if (/<meta[^>]+noindex/i.test(response.html)) {
      findings.push({ severity: 'HIGH', type: 'noindex.in_sitemap', url, hint: 'This page is noindex but listed in the sitemap.' });
    }

    for (const href of facts.links) {
      if (!href.startsWith('/') || href.startsWith('//')) continue;
      const target = absoluteUrl(site, href.split('#')[0].split('?')[0]);
      if (target === url) continue;
      internalLinks.set(target, (internalLinks.get(target) ?? 0) + 1);
    }
  }

  // 3. Duplicate titles and orphan pages.
  for (const url of unique) {
    const inbound = internalLinks.get(url) ?? 0;
    if (inbound === 0 && crawled > 1) {
      findings.push({ severity: 'MEDIUM', type: 'orphan', url, hint: 'No internal links point to this page.' });
    }
  }
  for (const [title, urls] of titles) {
    if (urls.length > 1) findings.push({ severity: 'MEDIUM', type: 'title.duplicate', url: urls[0], hint: `Shared with ${urls.length - 1} other pages: ${title}` });
  }

  // 4. Broken internal links: linked targets we know returned an error.
  for (const [target, count] of internalLinks) {
    const status = seen.get(target);
    if (status && status >= 400) {
      findings.push({ severity: 'HIGH', type: 'link.broken', url: target, hint: `${count} internal links point to a ${status}.` });
    }
  }

  // 5. Reconcile with the database.
  const before = await prisma.seoIssue.findMany({ where: { resolvedAt: null }, select: { id: true, type: true, url: true } });
  for (const finding of findings) {
    await prisma.seoIssue.upsert({
      where: { type_url: { type: finding.type, url: finding.url } },
      create: { ...finding, firstSeen: now, lastSeen: now },
      update: { severity: finding.severity, hint: finding.hint, lastSeen: now, resolvedAt: null },
    });
  }
  const current = new Set(findings.map((finding) => `${finding.type}|${finding.url}`));
  const resolvedIds = before.filter((issue) => !current.has(`${issue.type}|${issue.url}`)).map((issue) => issue.id);
  if (resolvedIds.length) {
    await prisma.seoIssue.updateMany({ where: { id: { in: resolvedIds } }, data: { resolvedAt: now } });
  }

  return { crawled, findings: findings.length, resolved: resolvedIds.length };
}

/** Weekly PageSpeed Insights run on the key templates (spec 14.4.7). */
export async function runPageSpeed(paths?: string[]): Promise<{ ran: number }> {
  const site = await siteInfo();
  const config = await getProviderConfig('pagespeed').catch(() => ({}) as Record<string, string>);
  const targets = paths ?? ['/', '/pricing', '/ai-seo-for/dentists', '/guides/how-to-rank-in-chatgpt', '/tools/ai-crawler-checker'];
  let ran = 0;

  for (const path of targets) {
    const url = absoluteUrl(site, path);
    for (const strategy of ['mobile', 'desktop'] as const) {
      if (isAiMock() || !config.apiKey) continue;
      try {
        const endpoint = new URL('https://www.googleapis.com/pagespeedonline/v5/runPagespeed');
        endpoint.searchParams.set('url', url);
        endpoint.searchParams.set('strategy', strategy);
        endpoint.searchParams.set('key', config.apiKey);
        const response = await fetch(endpoint, { signal: AbortSignal.timeout(60_000) });
        if (!response.ok) continue;
        const body = (await response.json()) as {
          lighthouseResult?: {
            categories?: { performance?: { score?: number } };
            audits?: Record<string, { numericValue?: number }>;
          };
        };
        const performance = Math.round((body.lighthouseResult?.categories?.performance?.score ?? 0) * 100);
        await prisma.psiResult.create({
          data: {
            url,
            strategy,
            performance,
            lcpMs: Math.round(body.lighthouseResult?.audits?.['largest-contentful-paint']?.numericValue ?? 0) || null,
            cls: body.lighthouseResult?.audits?.['cumulative-layout-shift']?.numericValue ?? null,
          },
        });
        ran++;
      } catch {
        // A failed PSI run is not worth failing the job for.
      }
    }
  }
  return { ran };
}
