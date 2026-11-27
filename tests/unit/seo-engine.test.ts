import { afterAll, describe, expect, it } from 'vitest';
import { LEGAL_ENTITY, REGISTERED_OFFICE } from '@/lib/site-settings';
import { featureLabel, planCtaLabel } from '@/lib/plan-format';
import { fitTitle } from '@/lib/seo/site';
import { bylineDates } from '@/components/content/byline';
import { buildFirstTouch, readFirstTouch, attributionRecord, storedAnalytics } from '@/lib/analytics/attribution';
import { consentModeState, readConsent, serializeConsent } from '@/lib/analytics/consent';
import { clientIdFromGaCookie } from '@/lib/analytics/events';
import { asMaps, asStringArray, parseFrontmatter } from '@/lib/content/frontmatter';
import { applyVariables, parseShortcode, renderMarkdown, toPlainMarkdown, toSegments, variablesOf } from '@/lib/content/markdown';
import { movePage, publishPage } from '@/lib/content/publish';
import { normalizePath } from '@/lib/content/pages';
import { prisma } from '@/lib/db';
import { passesDataGate } from '@/lib/seo/data-gate';
import * as ld from '@/lib/seo/jsonld';
import { urlsetXml } from '@/lib/seo/sitemap';
import { sourceTypeOf, summarize } from '@/lib/seo/stats';

const SITE: ld.SiteInfo = {
  brandName: 'BrandStudio360',
  origin: 'https://brandstudio360.com',
  logoUrl: null,
  supportEmail: 'support@brandstudio360.com',
  legalEntity: 'BrandStudio360',
  address: '',
};

describe('JSON-LD builders', () => {
  const offers = [{ name: 'Starter', price: 49, currency: 'USD', url: '/pricing' }];
  const cases: [string, ld.JsonLd][] = [
    ['Organization', ld.organization(SITE)],
    ['WebSite', ld.website(SITE, { searchPath: '/search' })],
    ['BreadcrumbList', ld.breadcrumbs(SITE, [{ name: 'Home', path: '/' }, { name: 'Pricing', path: '/pricing' }])],
    ['SoftwareApplication', ld.softwareApplication(SITE, { name: 'BrandStudio360', description: 'd', path: '/', offers })],
    ['Service', ld.service(SITE, { name: 'AI SEO for dentists', description: 'd', path: '/ai-seo-for/dentists', serviceType: 'AI SEO', areaServed: ['US'] })],
    ['Product', ld.product(SITE, { name: 'Audit', description: 'd', path: '/pricing', offers })],
    ['Article', ld.article(SITE, { headline: 'h', description: 'd', path: '/blog/x', datePublished: new Date(), dateModified: new Date(), author: { name: 'A', path: '/authors/a' } })],
    ['Dataset', ld.dataset(SITE, { name: 'Index', description: 'd', path: '/reports/index', dateModified: new Date() })],
  ];

  it.each(cases)('%s passes the shape check', (type, value) => {
    expect(value['@type']).toBe(type);
    expect(ld.validateShape(value)).toEqual([]);
  });

  it('builds FAQPage only when there are questions', () => {
    expect(ld.faqPage([])).toBeNull();
    const faq = ld.faqPage([{ q: 'What is AEO?', a: 'Answer engine optimization.' }]);
    expect(faq && ld.validateShape(faq)).toEqual([]);
  });

  it('reports missing fields and never allows a script breakout', () => {
    expect(ld.validateShape({ '@context': 'https://schema.org', '@type': 'Product' })).toContain('Product.name missing');
    const out = ld.serializeJsonLd([{ '@type': 'Thing', name: '</script><script>alert(1)</script>' }, null]);
    expect(out).not.toContain('</script>');
    expect(JSON.parse(out).name).toContain('alert');
  });
});

describe('CMS markdown', () => {
  it('parses known shortcodes and rejects unknown ones', () => {
    expect(parseShortcode('[[checker]]')).toEqual({ name: 'checker' });
    expect(parseShortcode('[[cta:audit]]')).toEqual({ name: 'cta', variant: 'audit' });
    expect(parseShortcode('[[tool:crawler]]')).toEqual({ name: 'tool', tool: 'crawler' });
    expect(parseShortcode('[[cta:free-money]]')).toBeNull();
    expect(parseShortcode('text [[checker]]')).toBeNull();
  });

  it('splits the body into ordered segments and applies variables', () => {
    const segments = toSegments('Hello {{brand}}.\n\n[[checker]]\n\n## After\n\n[[nope]]\nEnd', { brand: 'BrandStudio360' });
    expect(segments.map((segment) => segment.kind)).toEqual(['html', 'shortcode', 'html']);
    expect(segments[0].kind === 'html' && segments[0].html).toContain('Hello BrandStudio360.');
    expect(segments[2].kind === 'html' && segments[2].html).toContain('<h2 id="after">After</h2>');
    expect(toPlainMarkdown('A\n[[faq]]\nB', { brand: 'X' })).toBe('A\nB');
    expect(applyVariables('{{ brand }}!', { brand: 'X' })).toBe('X!');
    // An unset legal entity falls back to the company, never to the brand:
    // "BrandStudio360 is run by BrandStudio360" is not a sentence.
    const vars = variablesOf({ brandName: 'B', legalEntity: '', address: '', supportEmail: 's@b.com', origin: 'https://b.com' });
    expect(applyVariables('{{legalName}} at {{address}}, {{supportEmail}} {{other}}', vars)).toBe(
      `${LEGAL_ENTITY} at ${REGISTERED_OFFICE}, s@b.com {{other}}`,
    );
    expect(applyVariables('{{legalName}}', variablesOf({ brandName: 'B', legalEntity: 'Acme Ltd', address: '', supportEmail: '', origin: 'https://b.com' }))).toBe('Acme Ltd');
  });

  it('shows an article a second date only once it has been revised', () => {
    const same = bylineDates('2026-09-22', new Date('2026-09-22T11:00:00Z'));
    expect(same.published).toBe('2026-09-22');
    expect(same.updated).toBeNull();
    const revised = bylineDates('2026-09-22', new Date('2026-09-25T09:00:00Z'));
    expect(revised.updated).not.toBeNull();
    // No publication date on record: the revision date still stands.
    expect(bylineDates(null, new Date('2026-09-25T09:00:00Z')).updated).not.toBeNull();
  });

  it('adds the brand to a title once, and never mid-word', () => {
    expect(fitTitle('AI SEO pricing plans', 'BrandStudio360').absolute).toBe('AI SEO pricing plans | BrandStudio360');
    // Already names the brand: no second copy.
    expect(fitTitle('About BrandStudio360: Who We Are and How We Work', 'BrandStudio360').absolute).toBe(
      'About BrandStudio360: Who We Are and How We Work',
    );
    const long = 'A title long enough that the brand suffix will not fit inside the limit at all';
    expect(fitTitle(long, 'BrandStudio360').absolute).toBe(long);
  });

  it('writes plan limits and buttons the way a person would read them', () => {
    const locations = { key: 'locations', name: 'Locations', kind: 'LIMIT' as const, unit: 'locations' };
    expect(featureLabel(locations, { enabled: true, limitValue: 1, textValue: null })).toBe('1 location');
    expect(featureLabel(locations, { enabled: true, limitValue: 3, textValue: null })).toBe('3 locations');
    const questions = { key: 'tracked_prompts', name: 'Tracked buyer questions', kind: 'LIMIT' as const, unit: 'prompts' };
    expect(featureLabel(questions, { enabled: true, limitValue: 1, textValue: null })).toBe('1 tracked buyer question');
    expect(planCtaLabel({ name: 'Pro', ctaLabel: 'Start now' })).toBe('Start Pro');
    expect(planCtaLabel({ name: 'Pro', ctaLabel: 'Book a call' })).toBe('Book a call');
  });

  it('sanitizes HTML, demotes H1 and marks external links', () => {
    const html = renderMarkdown('# Title\n\n<script>alert(1)</script>\n\n[out](https://example.com) [in](/pricing) [bad](javascript:alert(1))\n\n![a](/x.png)');
    expect(html).not.toContain('<h1');
    expect(html).toContain('<h2 id="title">');
    expect(html).not.toContain('<script');
    expect(html).not.toContain('javascript:');
    expect(html).toContain('href="https://example.com" rel="noopener nofollow"');
    expect(html).toContain('<a href="/pricing">');
    expect(html).toContain('loading="lazy"');
  });
});

describe('frontmatter', () => {
  it('reads scalars, arrays and lists of maps', () => {
    const source = [
      '---',
      'type: industry',
      'title: "AI SEO for dentists: a guide"',
      'secondary: [ai seo dentist, "dental aeo"]',
      'schema:',
      '  - Service',
      '  - FAQPage',
      'draft: false',
      'faq:',
      '  - q: "What is it?"',
      '    a: It is a thing.',
      '  - q: Second?',
      '    a: "Yes: really."',
      '---',
      'Body line',
    ].join('\r\n');
    const { data, body } = parseFrontmatter(source);
    expect(data.type).toBe('industry');
    expect(data.title).toBe('AI SEO for dentists: a guide');
    expect(asStringArray(data.secondary)).toEqual(['ai seo dentist', 'dental aeo']);
    expect(asStringArray(data.schema)).toEqual(['Service', 'FAQPage']);
    expect(data.draft).toBe(false);
    expect(asMaps(data.faq)).toEqual([
      { q: 'What is it?', a: 'It is a thing.' },
      { q: 'Second?', a: 'Yes: really.' },
    ]);
    expect(body).toBe('Body line');
  });

  it('treats a file without frontmatter as body only', () => {
    expect(parseFrontmatter('Just text')).toEqual({ data: {}, body: 'Just text' });
  });
});

describe('sitemap XML', () => {
  it('escapes locations and keeps lastmod', () => {
    const xml = urlsetXml([{ loc: 'https://brandstudio360.com/search?q=a&b', lastmod: '2026-09-22' }]);
    expect(xml).toContain('<loc>https://brandstudio360.com/search?q=a&amp;b</loc>');
    expect(xml).toContain('<lastmod>2026-09-22</lastmod>');
    expect(xml.startsWith('<?xml')).toBe(true);
  });

  it('normalizes page paths', () => {
    expect(normalizePath('ai-seo-for/Dentists/')).toBe('/ai-seo-for/dentists');
    expect(normalizePath('/')).toBe('/');
  });
});

describe('data gate and stats', () => {
  const since = new Date('2026-07-01');
  const row = (competitors: string[], urls: string[]) => ({
    competitors,
    citations: urls.map((url) => ({ url })),
    createdAt: new Date('2026-09-01'),
  });

  it('summarizes real answers only', () => {
    const stats = summarize([row(['Harbor Dental', 'harbor dental ', 'Smile Co'], ['https://www.yelp.com/biz/x', 'https://harbordental.com']), row([], []), row(['Bright Teeth'], ['https://www.reddit.com/r/x'])], since);
    expect(stats.results).toBe(3);
    expect(stats.businesses).toBe(3);
    expect(stats.shareNamingBusiness).toBeCloseTo(2 / 3);
    expect(stats.sourceTypes[0].share).toBeCloseTo(1 / 3);
    expect(stats.lastScanAt?.toISOString()).toBe('2026-09-01T00:00:00.000Z');
  });

  it('needs 20 results and 5 distinct businesses', () => {
    expect(passesDataGate({ results: 20, businesses: 5 })).toBe(true);
    expect(passesDataGate({ results: 19, businesses: 9 })).toBe(false);
    expect(passesDataGate({ results: 40, businesses: 4 })).toBe(false);
  });

  it('classifies citation sources', () => {
    expect(sourceTypeOf('https://www.yelp.com/biz/a')).toBe('Review sites and directories');
    expect(sourceTypeOf('https://reddit.com/r/a')).toBe('Social media and forums');
    expect(sourceTypeOf('https://harbordental.com')).toBe('Business websites');
    expect(sourceTypeOf('not a url')).toBe('Other');
  });
});

describe('consent and attribution', () => {
  it('defaults every signal to denied', () => {
    expect(consentModeState(null)).toEqual({ analytics_storage: 'denied', ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied' });
    const consent = readConsent(serializeConsent({ analytics: true, ads: false }));
    expect(consentModeState(consent).analytics_storage).toBe('granted');
    expect(consentModeState(consent).ad_storage).toBe('denied');
    expect(readConsent('garbage')).toBeNull();
  });

  it('records first touch from UTM and external referrers only', () => {
    const url = new URL('https://brandstudio360.com/ai-seo-for/dentists?utm_source=google&utm_medium=cpc');
    const touch = buildFirstTouch({ url, referrer: 'https://www.google.com/search?q=x', country: 'US' });
    expect(touch).toMatchObject({ utm_source: 'google', utm_medium: 'cpc', referrer: 'https://www.google.com/search', landing: '/ai-seo-for/dentists', country: 'US' });
    expect(buildFirstTouch({ url, referrer: 'https://brandstudio360.com/pricing', country: 'zz' }).referrer).toBeUndefined();
    expect(readFirstTouch(encodeURIComponent(JSON.stringify(touch)))?.landing).toBe('/ai-seo-for/dentists');
    expect(attributionRecord(touch).utm_source).toBe('google');
    expect(storedAnalytics({ ga_cid: '123.456' })).toEqual({ clientId: '123.456', consent: true });
    expect(storedAnalytics({})).toBeNull();
    expect(clientIdFromGaCookie('GA1.1.123.456')).toBe('123.456');
    expect(clientIdFromGaCookie('bogus')).toBeNull();
  });
});

describe('publishing (database)', () => {
  const suffix = `t${Date.now()}`;
  afterAll(async () => {
    await prisma.redirect.deleteMany({ where: { from: { contains: suffix } } });
    await prisma.contentPage.deleteMany({ where: { slug: { contains: suffix } } });
  });

  it('holds city pages without data back from the index', async () => {
    const page = await prisma.contentPage.create({
      data: { type: 'CITY', slug: `austin-${suffix}`, path: `/ai-seo/us/austin-${suffix}`, title: 'Austin', marketCode: 'US', city: `Austin ${suffix}` },
    });
    const result = await publishPage(page.id);
    expect(result.status).toBe('NOINDEX_DATA_PENDING');
    const saved = await prisma.contentPage.findUniqueOrThrow({ where: { id: page.id } });
    expect(saved.indexable).toBe(false);
  });

  it('leaves a 301 behind when a page moves, without chains', async () => {
    const page = await prisma.contentPage.create({
      data: { type: 'GUIDE', slug: `move-${suffix}`, path: `/guides/a-${suffix}`, title: 'Move me' },
    });
    await movePage(page.id, `/guides/b-${suffix}`);
    await movePage(page.id, `/guides/c-${suffix}`);
    const redirects = await prisma.redirect.findMany({ where: { from: { contains: suffix } }, orderBy: { from: 'asc' } });
    expect(redirects.map((redirect) => [redirect.from, redirect.to, redirect.code])).toEqual([
      [`/guides/a-${suffix}`, `/guides/c-${suffix}`, 301],
      [`/guides/b-${suffix}`, `/guides/c-${suffix}`, 301],
    ]);
  });
});
