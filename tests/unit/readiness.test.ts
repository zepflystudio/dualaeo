import { describe, expect, it } from 'vitest';
import { auditSite } from '@/lib/scan/site-audit';
import { gradeFor, readinessFrom, SCORER_VERSION, topGaps } from '@/lib/scan/readiness';

/** A site an assistant can read: schema, llms.txt, sitemap, one H1, NAP. */
const GOOD_HTML = `<!doctype html><html><head>
<title>Northside Plumbing — emergency plumbers in Austin</title>
<meta name="description" content="Emergency plumbers in Austin, open 24 hours, with same-day callouts across the metro.">
<script type="application/ld+json">{"@context":"https://schema.org","@type":"LocalBusiness","name":"Northside Plumbing","telephone":"+1 512 555 0134","address":{"@type":"PostalAddress","streetAddress":"120 Burnet Road","addressLocality":"Austin"}}</script>
</head><body>
<h1>Emergency plumbers in Austin</h1>
<h2>What we fix</h2>
<p>Call +1 512 555 0134 or visit 120 Burnet Road, Austin.</p>
</body></html>`;

/** A site that blocks the crawlers and carries none of the signals. */
const BAD_HTML = `<!doctype html><html><head><title>Home</title></head><body>
<h1>Welcome</h1><h1>Also welcome</h1><p>Contact us.</p></body></html>`;

/** Serves the four URLs auditSite asks for, with no network. */
function fixtureFetch(pages: Record<string, { status: number; body: string }>) {
  return async (url: string) => {
    const path = new URL(url).pathname;
    const page = pages[path];
    if (!page) return new Response('', { status: 404 });
    return new Response(page.body, {
      status: page.status,
      headers: { 'content-type': path.endsWith('.xml') ? 'application/xml' : 'text/html' },
    });
  };
}

describe('AI readiness', () => {
  it('scores a site an assistant can read', async () => {
    const audit = await auditSite('northside.example', {
      fetchImpl: fixtureFetch({
        '/': { status: 200, body: GOOD_HTML },
        '/robots.txt': { status: 200, body: 'User-agent: *\nAllow: /\nSitemap: https://northside.example/sitemap.xml' },
        '/llms.txt': { status: 200, body: '# Northside Plumbing\n- /services' },
        '/sitemap.xml': { status: 200, body: '<urlset></urlset>' },
      }),
    });
    const readiness = readinessFrom(audit);

    // The score is the audit's own, not a second opinion.
    expect(readiness.readiness_score).toBe(audit.score);
    expect(readiness.readiness_score).toBeGreaterThanOrEqual(75);
    expect(readiness.grade).toBe(gradeFor(audit.score));
    expect(readiness.scorer_version).toBe(SCORER_VERSION);
    expect(readiness.evidence.reachable).toBe(true);
    expect(readiness.evidence.llms_txt).toBe(true);
    expect(readiness.evidence.h1_count).toBe(1);
    expect(readiness.checks.find((check) => check.id === 'crawlers')?.passed).toBe(true);
    expect(readiness.checks.find((check) => check.id === 'schema')?.passed).toBe(true);
  });

  it('scores a blocked, bare site low and names the gaps', async () => {
    const audit = await auditSite('blocked.example', {
      fetchImpl: fixtureFetch({
        '/': { status: 200, body: BAD_HTML },
        '/robots.txt': { status: 200, body: 'User-agent: GPTBot\nDisallow: /\n\nUser-agent: PerplexityBot\nDisallow: /' },
      }),
    });
    const readiness = readinessFrom(audit);

    expect(readiness.readiness_score).toBe(audit.score);
    expect(readiness.readiness_score).toBeLessThan(50);
    expect(readiness.evidence.robots_blocks.length).toBeGreaterThan(0);
    expect(readiness.evidence.llms_txt).toBe(false);
    expect(readiness.evidence.h1_count).toBe(2);
    expect(readiness.checks.find((check) => check.id === 'crawlers')?.passed).toBe(false);

    // At most three gaps, each a sentence someone could act on.
    expect(readiness.top_gaps.length).toBeGreaterThan(0);
    expect(readiness.top_gaps.length).toBeLessThanOrEqual(3);
    for (const gap of readiness.top_gaps) expect(gap.trim().endsWith('.')).toBe(true);
  });

  it('orders gaps worst first', () => {
    const gaps = topGaps([
      { severity: 'low', title: 'Minor', detail: 'A small thing' },
      { severity: 'high', title: 'Blocked', detail: 'GPTBot cannot read the site' },
      { severity: 'medium', title: 'Middling', detail: 'Something in between' },
      { severity: 'high', title: 'No schema', detail: 'Nothing describes the business' },
    ]);
    expect(gaps).toHaveLength(3);
    expect(gaps[0]).toContain('Blocked');
    expect(gaps[2]).toContain('Middling');
  });
});
