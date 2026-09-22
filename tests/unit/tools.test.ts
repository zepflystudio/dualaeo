import { describe, expect, it } from 'vitest';
import { validateJsonLd } from '@/lib/assets/generate';
import { jsonLdTypes, parseHtml, parseSitemap } from '@/lib/html';
import { buildLlmsTxt, buildSchema, crawlerReport, readinessChecks, toolDomain, ToolInputError } from '@/lib/tools/checks';

const PAGE = `<!doctype html><html lang="en"><head>
<title>Harbor Dental | Family dentist in Austin</title>
<meta name="description" content="Family and cosmetic dentistry in Austin, TX.">
<script type="application/ld+json">{"@context":"https://schema.org","@graph":[{"@type":"Dentist"},{"@type":"WebSite"}]}</script>
</head><body><header><nav><a href="/services">Services</a></nav></header>
<main><h1>Family dentist in Austin</h1><h2>Services</h2><p>${'We see families and children. '.repeat(30)}</p>
<form><label for="n">Name</label><input id="n" name="n"><input name="phone"></form>
<img src="a.jpg" alt="Front desk"><img src="b.jpg"></main><footer>Harbor Dental</footer>
<script>document.write('ignored')</script></body></html>`;

describe('HTML facts (parser, not regex)', () => {
  it('reads title, description, headings, JSON-LD, landmarks and labels', () => {
    const facts = parseHtml(PAGE);
    expect(facts.title).toBe('Harbor Dental | Family dentist in Austin');
    expect(facts.metaDescription).toBe('Family and cosmetic dentistry in Austin, TX.');
    expect(facts.h1Count).toBe(1);
    expect(jsonLdTypes(facts.jsonLd)).toEqual(['Dentist', 'WebSite']);
    expect(facts.landmarks).toEqual({ main: true, nav: true, header: true, footer: true });
    expect(facts.inputs).toBe(2);
    expect(facts.labelledInputs).toBe(1);
    expect(facts.text).not.toContain('ignored');
    expect(facts.lang).toBe('en');
  });

  it('reads sitemaps and sitemap indexes', () => {
    const index = parseSitemap('<sitemapindex><sitemap><loc>https://a.com/s1.xml</loc></sitemap></sitemapindex>');
    expect(index.sitemaps).toEqual(['https://a.com/s1.xml']);
    const urls = parseSitemap('<urlset><url><loc> https://a.com/ </loc></url><url><loc>https://a.com/x</loc></url></urlset>');
    expect(urls.urls).toEqual(['https://a.com/', 'https://a.com/x']);
  });
});

describe('free tools', () => {
  it('normalizes domains and rejects junk', () => {
    expect(toolDomain(' https://www.Example.com/page ')).toBe('example.com');
    expect(() => toolDomain('not a site')).toThrow(ToolInputError);
  });

  it('reports blocked AI crawlers and the lines that fix them', () => {
    const report = crawlerReport('User-agent: GPTBot\nDisallow: /\n\nUser-agent: CCBot\nDisallow: /\n');
    const blocked = report.rows.filter((row) => !row.allowed).map((row) => row.agent);
    expect(blocked).toEqual(['GPTBot', 'CCBot']);
    expect(report.fix).toContain('User-agent: GPTBot\nAllow: /');
    expect(crawlerReport(null).rows.every((row) => row.allowed)).toBe(true);
    expect(crawlerReport(null).fix).toBeNull();
  });

  it('drafts llms.txt in the llmstxt.org shape', () => {
    const text = buildLlmsTxt({
      siteName: 'Harbor Dental',
      summary: 'Family dentistry in Austin.',
      pages: [{ url: 'https://harbor.test/', title: 'Home [main]', description: 'Who we are' }],
    });
    expect(text.startsWith('# Harbor Dental\n\n> Family dentistry in Austin.')).toBe(true);
    expect(text).toContain('- [Home main](https://harbor.test/): Who we are');
  });

  it('builds valid JSON-LD with only the fields given', () => {
    const json = buildSchema({ type: 'Dentist', name: 'Harbor Dental', url: 'https://harbor.test', city: 'Austin', country: 'US' });
    expect(validateJsonLd(json).valid).toBe(true);
    const parsed = JSON.parse(json) as Record<string, unknown>;
    expect(parsed['@type']).toBe('Dentist');
    expect(parsed.address).toEqual({ '@type': 'PostalAddress', addressLocality: 'Austin', addressCountry: 'US' });
    expect(parsed).not.toHaveProperty('telephone');
  });

  it('scores readiness from what a crawler sees without JavaScript', () => {
    const good = readinessChecks({ html: PAGE, robotsText: '', llmsTxt: true, sitemap: true, performance: null });
    const bad = readinessChecks({ html: '<html><body><div id="root"></div></body></html>', robotsText: 'User-agent: *\nDisallow: /', llmsTxt: false, sitemap: false, performance: null });
    expect(good.score).toBeGreaterThan(bad.score);
    expect(good.checks.find((check) => check.label.startsWith('Form fields'))?.passed).toBe(false);
    expect(bad.checks.find((check) => check.label.startsWith('Content visible'))?.passed).toBe(false);
    expect(bad.checks.find((check) => check.label.startsWith('AI crawlers'))?.passed).toBe(false);
  });
});
