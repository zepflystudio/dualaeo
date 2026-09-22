import { normalizeDomain } from '@/lib/free-check/limits';
import { parseHtml, parseSitemap } from '@/lib/html';
import { parseRobots, robotsAllows, safeFetchText, SafeFetchError, type SafeResponse } from '@/lib/fetch/safeFetch';
import { pLimit } from '@/lib/concurrency';

/**
 * The $0 tools (spec 12.2): nothing here calls an AI provider. Every fetch of
 * a user-supplied URL goes through safeFetch.
 */

export class ToolInputError extends Error {}

/** Accepts "example.com", "https://example.com/page", " Example.com "; returns the bare host. */
export function toolDomain(input: string): string {
  const domain = normalizeDomain(input ?? '');
  if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/i.test(domain)) throw new ToolInputError('Enter a website address like example.com.');
  return domain;
}

async function get(url: string): Promise<SafeResponse | null> {
  try {
    return await safeFetchText(url);
  } catch (error) {
    if (error instanceof SafeFetchError && error.code === 'PRIVATE_ADDRESS') throw new ToolInputError(error.message);
    return null;
  }
}

// ───────────────────────────── AI crawler checker ─────────────────────────────

export const AI_BOTS = [
  { agent: 'GPTBot', owner: 'OpenAI', use: 'Model training' },
  { agent: 'OAI-SearchBot', owner: 'OpenAI', use: 'ChatGPT search results' },
  { agent: 'ChatGPT-User', owner: 'OpenAI', use: 'Pages a ChatGPT user asks it to open' },
  { agent: 'ClaudeBot', owner: 'Anthropic', use: 'Model training and retrieval' },
  { agent: 'Claude-User', owner: 'Anthropic', use: 'Pages a Claude user asks it to open' },
  { agent: 'PerplexityBot', owner: 'Perplexity', use: 'Perplexity search index' },
  { agent: 'Google-Extended', owner: 'Google', use: 'Gemini training and grounding' },
  { agent: 'Applebot-Extended', owner: 'Apple', use: 'Apple Intelligence training' },
  { agent: 'CCBot', owner: 'Common Crawl', use: 'Open dataset many models train on' },
  { agent: 'Amazonbot', owner: 'Amazon', use: 'Alexa and Amazon answers' },
] as const;

export type CrawlerRow = { agent: string; owner: string; use: string; allowed: boolean };

export function crawlerReport(robotsText: string | null): { rows: CrawlerRow[]; fix: string | null } {
  const groups = robotsText ? parseRobots(robotsText) : [];
  const rows = AI_BOTS.map((bot) => ({ ...bot, allowed: robotsAllows(groups, bot.agent, '/') }));
  const blocked = rows.filter((row) => !row.allowed);
  const fix = blocked.length
    ? [...blocked.map((row) => `User-agent: ${row.agent}\nAllow: /`), ''].join('\n\n').trim()
    : null;
  return { rows, fix };
}

export async function checkAiCrawlers(input: string) {
  const domain = toolDomain(input);
  const robots = await get(`https://${domain}/robots.txt`);
  const found = Boolean(robots?.ok);
  return { domain, robotsFound: found, ...crawlerReport(found ? robots!.body : null) };
}

// ───────────────────────────── llms.txt generator ─────────────────────────────

export type LlmsPage = { url: string; title: string; description: string | null };

export function buildLlmsTxt(input: { siteName: string; summary: string | null; pages: LlmsPage[] }): string {
  const lines = [`# ${input.siteName}`, ''];
  if (input.summary) lines.push(`> ${input.summary}`, '');
  lines.push('## Pages');
  for (const page of input.pages) {
    lines.push(`- [${page.title.replace(/[[\]]/g, '')}](${page.url})${page.description ? `: ${page.description}` : ''}`);
  }
  return `${lines.join('\n')}\n`;
}

export async function generateLlmsTxt(input: string, maxUrls = 50) {
  const domain = toolDomain(input);
  const origin = `https://${domain}`;

  // Sitemaps listed in robots.txt first, then the conventional location.
  const robots = await get(`${origin}/robots.txt`);
  const listed = robots?.ok
    ? robots.body
        .split(/\r?\n/)
        .map((line) => line.match(/^\s*sitemap:\s*(\S+)/i)?.[1])
        .filter((value): value is string => Boolean(value))
    : [];
  const candidates = listed.length ? listed : [`${origin}/sitemap.xml`];

  const urls: string[] = [];
  const queue = [...candidates];
  let sitemapsRead = 0;
  while (queue.length && urls.length < maxUrls && sitemapsRead < 5) {
    const next = queue.shift()!;
    sitemapsRead += 1;
    const response = await get(next);
    if (!response?.ok) continue;
    const parsed = parseSitemap(response.body);
    queue.push(...parsed.sitemaps);
    for (const url of parsed.urls) {
      if (urls.length >= maxUrls) break;
      try {
        if (new URL(url).hostname.replace(/^www\./, '') === domain.replace(/^www\./, '')) urls.push(url);
      } catch {
        // Skip malformed <loc>.
      }
    }
  }
  if (urls.length === 0) urls.push(`${origin}/`);

  const limit = pLimit(5);
  const pages = (
    await Promise.all(
      urls.map((url) =>
        limit(async () => {
          const page = await get(url);
          if (!page?.ok) return null;
          const facts = parseHtml(page.body);
          return { url, title: facts.title ?? url, description: facts.metaDescription } satisfies LlmsPage;
        }),
      ),
    )
  ).filter((page): page is LlmsPage => page !== null);

  const home = pages.find((page) => new URL(page.url).pathname === '/') ?? pages[0];
  const text = buildLlmsTxt({
    siteName: home?.title.split(/[|–-]/)[0]?.trim() || domain,
    summary: home?.description ?? null,
    pages,
  });
  return { domain, sitemapFound: listed.length > 0 || sitemapsRead > 0, pages, text };
}

// ───────────────────────────── schema generator ─────────────────────────────

export type SchemaInput = {
  type: string;
  name: string;
  url: string;
  description?: string;
  phone?: string;
  email?: string;
  street?: string;
  city?: string;
  region?: string;
  postalCode?: string;
  country?: string;
  sameAs?: string[];
};

export function buildSchema(input: SchemaInput): string {
  const hasAddress = Boolean(input.street || input.city || input.region || input.postalCode);
  const json = {
    '@context': 'https://schema.org',
    '@type': input.type,
    name: input.name,
    url: input.url,
    ...(input.description ? { description: input.description } : {}),
    ...(input.phone ? { telephone: input.phone } : {}),
    ...(input.email ? { email: input.email } : {}),
    ...(hasAddress
      ? {
          address: {
            '@type': 'PostalAddress',
            ...(input.street ? { streetAddress: input.street } : {}),
            ...(input.city ? { addressLocality: input.city } : {}),
            ...(input.region ? { addressRegion: input.region } : {}),
            ...(input.postalCode ? { postalCode: input.postalCode } : {}),
            ...(input.country ? { addressCountry: input.country } : {}),
          },
        }
      : {}),
    ...(input.sameAs?.length ? { sameAs: input.sameAs } : {}),
  };
  return JSON.stringify(json, null, 2);
}

// ───────────────────────────── AI readiness checker ─────────────────────────────

export type ReadinessCheck = { label: string; passed: boolean; weight: number; fix: string };

/** Agentic-readiness checks on server-rendered HTML: what an assistant sees before any JavaScript runs. */
export function readinessChecks(input: {
  html: string | null;
  robotsText: string | null;
  llmsTxt: boolean;
  sitemap: boolean;
  performance: number | null;
}): { score: number; checks: ReadinessCheck[] } {
  const facts = input.html ? parseHtml(input.html) : null;
  const crawlers = crawlerReport(input.robotsText);
  const blocked = crawlers.rows.filter((row) => !row.allowed).length;
  const types = facts ? facts.jsonLd.length : 0;

  const checks: ReadinessCheck[] = [
    { label: 'AI crawlers can read the site', passed: blocked === 0, weight: 20, fix: `robots.txt blocks ${blocked} AI crawler(s). Allow the ones you want to be recommended by.` },
    { label: 'Structured data (JSON-LD) on the homepage', passed: types > 0, weight: 15, fix: 'Add Organization or LocalBusiness JSON-LD so assistants know who you are and where you work.' },
    { label: 'An llms.txt file', passed: input.llmsTxt, weight: 10, fix: 'Publish /llms.txt that lists your key pages in plain language.' },
    { label: 'A sitemap', passed: input.sitemap, weight: 5, fix: 'Publish /sitemap.xml so crawlers find every service page.' },
    { label: 'Exactly one H1 that says what you do', passed: facts?.h1Count === 1, weight: 10, fix: 'Use a single H1 that states your service and where you offer it.' },
    { label: 'Title and meta description', passed: Boolean(facts?.title && facts.metaDescription), weight: 10, fix: 'Write a specific title and a 120–158 character description.' },
    { label: 'Content visible without JavaScript', passed: (facts?.textLength ?? 0) >= 500, weight: 15, fix: 'Render the main content on the server; many AI crawlers do not run JavaScript.' },
    { label: 'Semantic landmarks (main, nav, header, footer)', passed: Boolean(facts && facts.landmarks.main && facts.landmarks.nav), weight: 5, fix: 'Wrap content in <main> and navigation in <nav> so agents can find their way.' },
    { label: 'Form fields have labels', passed: !facts || facts.inputs === 0 || facts.labelledInputs === facts.inputs, weight: 5, fix: 'Give every form field a <label> or aria-label so agents can fill forms.' },
    ...(input.performance !== null
      ? [{ label: 'Loads fast on mobile (PageSpeed ≥ 50)', passed: input.performance >= 50, weight: 5, fix: 'Speed up the mobile page: compress images and cut unused JavaScript.' }]
      : []),
  ];
  const total = checks.reduce((sum, check) => sum + check.weight, 0);
  const earned = checks.filter((check) => check.passed).reduce((sum, check) => sum + check.weight, 0);
  return { score: Math.round((earned / total) * 100), checks };
}

export async function checkAiReadiness(input: string, options: { pageSpeedKey?: string | null } = {}) {
  const domain = toolDomain(input);
  const origin = `https://${domain}`;
  const [home, robots, llms, sitemap] = await Promise.all([
    get(`${origin}/`),
    get(`${origin}/robots.txt`),
    get(`${origin}/llms.txt`),
    get(`${origin}/sitemap.xml`),
  ]);

  let performance: number | null = null;
  if (options.pageSpeedKey) {
    try {
      // Fixed Google endpoint (not a user URL), so plain fetch is fine here.
      const response = await fetch(
        `https://www.googleapis.com/pagespeedonline/v5/runPagespeed?url=${encodeURIComponent(`${origin}/`)}&strategy=mobile&category=performance&key=${options.pageSpeedKey}`,
        { signal: AbortSignal.timeout(20_000) },
      );
      const body = (await response.json()) as { lighthouseResult?: { categories?: { performance?: { score?: number } } } };
      const score = body.lighthouseResult?.categories?.performance?.score;
      performance = typeof score === 'number' ? Math.round(score * 100) : null;
    } catch {
      performance = null;
    }
  }

  return {
    domain,
    reachable: Boolean(home?.ok),
    ...readinessChecks({
      html: home?.ok ? home.body : null,
      robotsText: robots?.ok ? robots.body : null,
      llmsTxt: Boolean(llms?.ok && llms.body.trim().startsWith('#')),
      sitemap: Boolean(sitemap?.ok && sitemap.body.includes('<')),
      performance,
    }),
    performance,
  };
}
