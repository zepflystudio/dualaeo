import { describe, expect, it } from 'vitest';
import {
  auditScore,
  auditSite,
  parseJsonLdTypes,
  parseHeadings,
  parseRobotsBlocks,
  type FetchLike,
} from '@/lib/scan/site-audit';
import {
  HOMEPAGE_HTML,
  HOMEPAGE_HTML_BARE,
  ROBOTS_BLOCKING,
  ROBOTS_OPEN,
  SITEMAP_XML,
} from '../fixtures/answers';

function fakeFetch(routes: Record<string, { status?: number; body: string }>): FetchLike {
  return async (url) => {
    const path = new URL(url).pathname;
    const route = routes[path];
    if (!route) return new Response('', { status: 404 });
    return new Response(route.body, { status: route.status ?? 200 });
  };
}

describe('robots.txt parsing', () => {
  it('lists the AI crawlers that are fully disallowed', () => {
    const blocked = parseRobotsBlocks(ROBOTS_BLOCKING);
    expect(blocked).toContain('GPTBot');
    expect(blocked).toContain('PerplexityBot');
    expect(blocked).not.toContain('ClaudeBot');
  });

  it('treats a wildcard disallow as blocking everything', () => {
    expect(parseRobotsBlocks('User-agent: *\nDisallow: /').length).toBeGreaterThan(5);
  });

  it('reports nothing for an open robots.txt', () => {
    expect(parseRobotsBlocks(ROBOTS_OPEN)).toEqual([]);
  });

  it('ignores partial disallows', () => {
    expect(parseRobotsBlocks('User-agent: GPTBot\nDisallow: /admin/')).toEqual([]);
  });

  it('ignores comments', () => {
    expect(parseRobotsBlocks('# User-agent: GPTBot\n# Disallow: /')).toEqual([]);
  });
});

describe('HTML parsing', () => {
  it('collects JSON-LD types, including inside @graph', () => {
    expect(parseJsonLdTypes(HOMEPAGE_HTML)).toEqual(['LocalBusiness']);
    const graph = `<script type="application/ld+json">{"@context":"https://schema.org","@graph":[{"@type":"Organization"},{"@type":["FAQPage","WebPage"]}]}</script>`;
    expect(parseJsonLdTypes(graph).sort()).toEqual(['FAQPage', 'Organization', 'WebPage']);
  });

  it('survives malformed JSON-LD', () => {
    expect(parseJsonLdTypes('<script type="application/ld+json">{oops</script>')).toEqual([]);
  });

  it('reads H1 and H2 headings', () => {
    const headings = parseHeadings(HOMEPAGE_HTML);
    expect(headings[0]).toBe('H1: Roofing in Austin, TX');
    expect(headings[1]).toBe('H2: Service area');
  });
});

describe('auditSite()', () => {
  it('scores a well-prepared site highly and finds the remaining gaps', async () => {
    const result = await auditSite('summitroofing.example.com', {
      city: 'Austin',
      fetchImpl: fakeFetch({
        '/': { body: HOMEPAGE_HTML },
        '/robots.txt': { body: ROBOTS_OPEN },
        '/sitemap.xml': { body: SITEMAP_XML },
      }),
    });

    expect(result.reachable).toBe(true);
    expect(result.robotsBlocks).toEqual([]);
    expect(result.schemaFound).toContain('LocalBusiness');
    expect(result.llmsTxt).toBe(false);
    expect(result.nap.phone).toBe(true);
    expect(result.nap.address).toBe(true);
    expect(result.nap.city).toBe(true);
    expect(result.sitemap).toBe(true);
    expect(result.score).toBeGreaterThan(70);
    expect(result.findings.map((f) => f.fix)).toContain('LLMS_TXT');
  });

  it('flags blocked crawlers as the highest-severity finding', async () => {
    const result = await auditSite('blocked.example.com', {
      fetchImpl: fakeFetch({
        '/': { body: HOMEPAGE_HTML },
        '/robots.txt': { body: ROBOTS_BLOCKING },
      }),
    });

    const blocking = result.findings.find((f) => f.fix === 'ROBOTS');
    expect(blocking?.severity).toBe('high');
    expect(result.score).toBeLessThan(80);
  });

  it('turns a bare site into a full fix list', async () => {
    const result = await auditSite('bare.example.com', {
      fetchImpl: fakeFetch({ '/': { body: HOMEPAGE_HTML_BARE } }),
    });

    const fixes = result.findings.map((finding) => finding.fix);
    expect(fixes).toContain('SCHEMA');
    expect(fixes).toContain('FAQ');
    expect(fixes).toContain('LLMS_TXT');
    expect(fixes).toContain('PAGE');
    // 30/100: the only thing going for it is that no crawler is blocked.
    expect(result.score).toBe(30);
  });

  it('reports an unreachable site instead of throwing', async () => {
    const result = await auditSite('gone.example.com', {
      fetchImpl: async () => {
        throw new Error('ENOTFOUND');
      },
    });
    expect(result.reachable).toBe(false);
    expect(result.score).toBe(0);
    expect(result.findings[0].severity).toBe('high');
  });

  it('finds llms.txt when it is served', async () => {
    const result = await auditSite('ready.example.com', {
      fetchImpl: fakeFetch({
        '/': { body: HOMEPAGE_HTML },
        '/robots.txt': { body: ROBOTS_OPEN },
        '/llms.txt': { body: '# Summit Roofing\n\n> Roofing in Austin.' },
        '/sitemap.xml': { body: SITEMAP_XML },
      }),
    });
    expect(result.llmsTxt).toBe(true);
  });
});

describe('auditScore()', () => {
  it('is bounded and rewards an unblocked, marked-up site', () => {
    const perfect = auditScore({
      robotsBlocks: [],
      schemaFound: ['LocalBusiness', 'FAQPage', 'Service'],
      llmsTxt: true,
      hasSitemap: true,
      nap: { phone: true, address: true },
      h1Count: 1,
      metaDescription: 'x',
    });
    expect(perfect).toBe(100);

    const worst = auditScore({
      robotsBlocks: ['GPTBot', 'ClaudeBot', 'PerplexityBot', 'Google-Extended', 'CCBot'],
      schemaFound: [],
      llmsTxt: false,
      hasSitemap: false,
      nap: { phone: false, address: false },
      h1Count: 0,
      metaDescription: null,
    });
    expect(worst).toBe(0);
  });
});
