import { auditSite, type AuditFinding, type FetchLike, type SiteAuditResult } from './site-audit';

/**
 * A shared view of the site audit for the places that show it: the internal
 * API, the free report and the client dashboard. It adds no scoring of its own
 * — `readiness_score` is `SiteAuditResult.score`, straight from `auditScore`.
 */
export const SCORER_VERSION = 'site-audit-1';

export type Grade = 'A' | 'B' | 'C' | 'D' | 'F';

export type ReadinessCheck = { id: string; label: string; passed: boolean; detail: string };

export type Readiness = {
  readiness_score: number;
  grade: Grade;
  top_gaps: string[];
  checks: ReadinessCheck[];
  evidence: {
    reachable: boolean;
    robots_blocks: string[];
    schema_found: string[];
    llms_txt: boolean;
    sitemap: boolean;
    h1_count: number;
    title: string | null;
    meta_description: string | null;
    nap: { phone: boolean; address: boolean; city: boolean };
  };
  scorer_version: string;
};

export function gradeFor(score: number): Grade {
  if (score >= 90) return 'A';
  if (score >= 75) return 'B';
  if (score >= 60) return 'C';
  if (score >= 40) return 'D';
  return 'F';
}

const SEVERITY_ORDER: Record<AuditFinding['severity'], number> = { high: 0, medium: 1, low: 2 };

/** The three biggest gaps, worst first, as sentences a person can act on. */
export function topGaps(findings: AuditFinding[]): string[] {
  return [...findings]
    .sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity])
    .slice(0, 3)
    .map((finding) => {
      const detail = finding.detail.trim();
      const sentence = detail.endsWith('.') ? detail : `${detail}.`;
      return `${finding.title.replace(/\.$/, '')}. ${sentence}`;
    });
}

/** Turns the audit's raw evidence into the pass/fail list the UI renders. */
export function checksFor(audit: SiteAuditResult): ReadinessCheck[] {
  const h1Count = audit.headings.filter((heading) => heading.startsWith('H1:')).length;
  const schema = audit.schemaFound;

  return [
    {
      id: 'crawlers',
      label: 'AI crawlers can read the site',
      passed: audit.robotsBlocks.length === 0,
      detail: audit.robotsBlocks.length === 0 ? 'No AI crawler is blocked in robots.txt.' : `Blocked: ${audit.robotsBlocks.join(', ')}.`,
    },
    {
      id: 'schema',
      label: 'Business schema on the homepage',
      passed: schema.includes('LocalBusiness') || schema.includes('Organization'),
      detail: schema.length > 0 ? `Found: ${schema.join(', ')}.` : 'No JSON-LD found on the homepage.',
    },
    {
      id: 'llms_txt',
      label: 'An llms.txt file',
      passed: audit.llmsTxt,
      detail: audit.llmsTxt ? 'Published at /llms.txt.' : 'No /llms.txt was served.',
    },
    {
      id: 'sitemap',
      label: 'A sitemap',
      passed: audit.sitemap,
      detail: audit.sitemap ? 'Served at /sitemap.xml.' : 'No /sitemap.xml was served.',
    },
    {
      id: 'one_h1',
      label: 'Exactly one H1',
      passed: h1Count === 1,
      detail: h1Count === 1 ? 'The homepage has one H1.' : `The homepage has ${h1Count} H1 headings.`,
    },
    {
      id: 'meta',
      label: 'Title and meta description',
      passed: Boolean(audit.title && audit.metaDescription),
      detail: audit.metaDescription ? 'Both are present.' : 'The meta description is missing.',
    },
    {
      id: 'nap',
      label: 'Phone and address on the page',
      passed: audit.nap.phone && audit.nap.address,
      detail: `Phone ${audit.nap.phone ? 'found' : 'missing'}, address ${audit.nap.address ? 'found' : 'missing'}.`,
    },
  ];
}

/** Shapes an audit that has already run — no fetching, no scoring. */
export function readinessFrom(audit: SiteAuditResult): Readiness {
  return {
    readiness_score: audit.score,
    grade: gradeFor(audit.score),
    top_gaps: topGaps(audit.findings),
    checks: checksFor(audit),
    evidence: {
      reachable: audit.reachable,
      robots_blocks: audit.robotsBlocks,
      schema_found: audit.schemaFound,
      llms_txt: audit.llmsTxt,
      sitemap: audit.sitemap,
      h1_count: audit.headings.filter((heading) => heading.startsWith('H1:')).length,
      title: audit.title,
      meta_description: audit.metaDescription,
      nap: audit.nap,
    },
    scorer_version: SCORER_VERSION,
  };
}

/** Runs the same audit the dashboard uses, then shapes it. */
export async function runReadiness(
  domain: string,
  options: { fetchImpl?: FetchLike; city?: string } = {},
): Promise<Readiness> {
  return readinessFrom(await auditSite(domain, options));
}
