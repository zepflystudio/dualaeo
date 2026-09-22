import { jsonLdTypes, parseHtml } from '@/lib/html';
import { parseRobots, robotsAllows, safeFetch } from '@/lib/fetch/safeFetch';
export type AuditFinding = {
  severity: 'high' | 'medium' | 'low';
  title: string;
  detail: string;
  /** Which fix asset would resolve it. */
  fix?: 'SCHEMA' | 'FAQ' | 'LLMS_TXT' | 'PAGE' | 'META' | 'ROBOTS';
};

export type SiteAuditResult = {
  reachable: boolean;
  robotsBlocks: string[];
  schemaFound: string[];
  llmsTxt: boolean;
  headings: string[];
  findings: AuditFinding[];
  score: number;
  nap: { phone: boolean; address: boolean; city: boolean };
  sitemap: boolean;
  title: string | null;
  metaDescription: string | null;
};

export type FetchLike = (url: string, init?: RequestInit) => Promise<Response>;

/** The crawlers that decide whether an assistant can read the site at all. */
export const AI_CRAWLERS = [
  'GPTBot',
  'OAI-SearchBot',
  'ChatGPT-User',
  'ClaudeBot',
  'Claude-Web',
  'PerplexityBot',
  'Google-Extended',
  'Applebot-Extended',
  'CCBot',
];

const SCHEMA_TYPES_WE_WANT = ['Organization', 'LocalBusiness', 'FAQPage', 'Service'];

function normalizeDomain(domain: string): string {
  return domain
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/\/.*$/, '');
}

async function safeGet(
  fetchImpl: FetchLike,
  url: string,
): Promise<{ ok: boolean; status: number; body: string }> {
  try {
    // safeFetch owns the timeout, size cap and user agent.
    const response = await fetchImpl(url, { redirect: 'follow' });
    const body = response.ok ? await response.text() : '';
    return { ok: response.ok, status: response.status, body };
  } catch {
    // SafeFetchError (private address, too large, timeout) or network: unreachable.
    return { ok: false, status: 0, body: '' };
  }
}

/**
 * Parses robots.txt into the AI crawlers it blocks. A `Disallow: /` under a
 * matching User-agent (or under `*`) counts as a block.
 */
/** The AI crawlers robots.txt keeps out of the whole site (Allow rules respected). */
export function parseRobotsBlocks(robots: string): string[] {
  const groups = parseRobots(robots);
  return AI_CRAWLERS.filter((crawler) => !robotsAllows(groups, crawler, '/'));
}

/** JSON-LD `@type` values present on the page, including inside `@graph`. */
export function parseJsonLdTypes(html: string): string[] {
  return jsonLdTypes(parseHtml(html).jsonLd);
}

export function parseHeadings(html: string): string[] {
  return parseHtml(html)
    .headings.filter((heading) => heading.level <= 2)
    .map((heading) => `H${heading.level}: ${heading.text}`.slice(0, 160))
    .slice(0, 25);
}

/**
 * On-site AI readiness. Pure HTTP — no AI call, so this costs effectively
 * nothing and runs on every scan.
 */
export async function auditSite(
  domain: string,
  options: { fetchImpl?: FetchLike; city?: string } = {},
): Promise<SiteAuditResult> {
  // Every URL here comes from a user, so the default is the SSRF-safe fetcher.
  const fetchImpl = options.fetchImpl ?? safeFetch;
  const host = normalizeDomain(domain);
  const origin = `https://${host}`;

  const [home, robots, llms, sitemap] = await Promise.all([
    safeGet(fetchImpl, `${origin}/`),
    safeGet(fetchImpl, `${origin}/robots.txt`),
    safeGet(fetchImpl, `${origin}/llms.txt`),
    safeGet(fetchImpl, `${origin}/sitemap.xml`),
  ]);

  const findings: AuditFinding[] = [];

  if (!home.ok) {
    return {
      reachable: false,
      robotsBlocks: [],
      schemaFound: [],
      llmsTxt: false,
      headings: [],
      sitemap: false,
      nap: { phone: false, address: false, city: false },
      title: null,
      metaDescription: null,
      findings: [
        {
          severity: 'high',
          title: 'We could not load the homepage',
          detail: `${origin}/ did not respond${home.status ? ` (HTTP ${home.status})` : ''}. AI assistants that cannot read the site will not recommend it.`,
        },
      ],
      score: 0,
    };
  }

  const html = home.body;
  const page = parseHtml(html);
  const plain = page.text;

  const robotsBlocks = robots.ok ? parseRobotsBlocks(robots.body) : [];
  const schemaFound = parseJsonLdTypes(html);
  const headings = parseHeadings(html);
  const llmsTxt = llms.ok && llms.body.trim().length > 0;
  const hasSitemap = sitemap.ok && sitemap.body.includes('<urlset');

  const nap = {
    phone: /\(?\b\d{3}\)?[\s.-]\d{3}[\s.-]\d{4}\b/.test(plain),
    address: /\b\d{1,6}\s+[A-Za-z0-9.\s]{3,40}\b(street|st|avenue|ave|road|rd|drive|dr|boulevard|blvd|lane|ln|way|suite|ste)\b/i.test(
      plain,
    ),
    city: options.city ? plain.toLowerCase().includes(options.city.toLowerCase()) : false,
  };

  if (robotsBlocks.length > 0) {
    findings.push({
      severity: 'high',
      title: 'AI crawlers are blocked in robots.txt',
      detail: `${robotsBlocks.join(', ')} cannot read the site, so assistants have nothing to cite.`,
      fix: 'ROBOTS',
    });
  }

  const missingSchema = SCHEMA_TYPES_WE_WANT.filter((type) => !schemaFound.includes(type));
  if (missingSchema.includes('LocalBusiness') && missingSchema.includes('Organization')) {
    findings.push({
      severity: 'high',
      title: 'No business schema on the homepage',
      detail: 'Without LocalBusiness or Organization JSON-LD, assistants cannot tie the name, address and service area together.',
      fix: 'SCHEMA',
    });
  }
  if (missingSchema.includes('FAQPage')) {
    findings.push({
      severity: 'medium',
      title: 'No FAQPage schema',
      detail: 'FAQ markup is the cheapest way to get answer-shaped content quoted back by assistants.',
      fix: 'FAQ',
    });
  }
  if (missingSchema.includes('Service')) {
    findings.push({
      severity: 'low',
      title: 'No Service schema',
      detail: 'Service markup tells assistants exactly which jobs the business takes on.',
      fix: 'SCHEMA',
    });
  }

  if (!llmsTxt) {
    findings.push({
      severity: 'medium',
      title: 'No /llms.txt',
      detail: 'llms.txt gives assistants a short, authoritative summary of the business and its best pages.',
      fix: 'LLMS_TXT',
    });
  }

  const h1Count = headings.filter((heading) => heading.startsWith('H1:')).length;
  if (h1Count === 0) {
    findings.push({
      severity: 'medium',
      title: 'No H1 on the homepage',
      detail: 'A single H1 stating service + city is the strongest on-page signal of what the business does.',
      fix: 'PAGE',
    });
  } else if (h1Count > 1) {
    findings.push({
      severity: 'low',
      title: `${h1Count} H1 headings on the homepage`,
      detail: 'Multiple H1s dilute the main claim. Keep one, stating the service and the city.',
      fix: 'PAGE',
    });
  }

  if (!nap.phone || !nap.address) {
    findings.push({
      severity: 'medium',
      title: 'Name, address and phone are not both in the page text',
      detail: 'NAP in plain text (not only in an image or a widget) is what assistants match against directories.',
      fix: 'PAGE',
    });
  }

  if (!hasSitemap) {
    findings.push({
      severity: 'low',
      title: 'No XML sitemap',
      detail: 'A sitemap at /sitemap.xml helps crawlers find every service and city page.',
    });
  }

  const title = page.title;
  const metaDescription = page.metaDescription;
  if (!metaDescription) {
    findings.push({
      severity: 'low',
      title: 'No meta description',
      detail: 'A 150-character summary gives assistants a ready-made description of the business.',
      fix: 'META',
    });
  }

  return {
    reachable: true,
    robotsBlocks,
    schemaFound,
    llmsTxt,
    headings,
    sitemap: hasSitemap,
    nap,
    title,
    metaDescription,
    findings,
    score: auditScore({ robotsBlocks, schemaFound, llmsTxt, hasSitemap, nap, h1Count, metaDescription }),
  };
}

/** 0–100 readiness, weighted by how much each signal actually moves AI answers. */
export function auditScore(input: {
  robotsBlocks: string[];
  schemaFound: string[];
  llmsTxt: boolean;
  hasSitemap: boolean;
  nap: { phone: boolean; address: boolean };
  h1Count: number;
  metaDescription: string | null;
}): number {
  let score = 0;
  score += input.robotsBlocks.length === 0 ? 30 : Math.max(0, 30 - input.robotsBlocks.length * 6);
  if (input.schemaFound.some((t) => t === 'LocalBusiness' || t === 'Organization')) score += 20;
  if (input.schemaFound.includes('FAQPage')) score += 10;
  if (input.schemaFound.includes('Service')) score += 5;
  if (input.llmsTxt) score += 10;
  if (input.h1Count === 1) score += 10;
  else if (input.h1Count > 1) score += 4;
  if (input.nap.phone) score += 5;
  if (input.nap.address) score += 5;
  if (input.hasSitemap) score += 3;
  if (input.metaDescription) score += 2;
  return Math.max(0, Math.min(100, score));
}
