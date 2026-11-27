import { createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import type { Subject } from '@/lib/assets/generate';
import { calendarSlots, dedupeCandidates, extractFaqs, mockArticle } from '@/lib/autopilot/content';
import { detectPlatformFromHtml } from '@/lib/autopilot/detect';
import { digestCounts } from '@/lib/autopilot/digest';
import { profileFacts } from '@/lib/autopilot/facts';
import { deterministicChecks, parseBannedPhrases, type GateContext } from '@/lib/autopilot/quality';
import { mockReviewReply } from '@/lib/autopilot/reviews';
import { OUTREACH_HARD_CAP, readAutopilotSettings } from '@/lib/autopilot/settings';
import { bestRedirectTarget, pageIssues } from '@/lib/autopilot/technical';
import { createInstallToken, verifyInstallToken } from '@/lib/integrations/install-token';
import { normalizeShop, verifyProxySignature, verifyShopifyHmac } from '@/lib/integrations/shopify';
import { rfc822 } from '@/lib/outreach/mailbox';
import { linksTo, pickContactEmail } from '@/lib/outreach/prospects';
import { isOptOut, optOutFooter } from '@/lib/outreach/sequence';
import { insertLinks } from '@/lib/publishers/html';
import { faqPairs, opForAsset, slugify, splitTitle } from '@/lib/publishers/ops';
import { applyOp, emptySnippetConfig, pathOf } from '@/lib/publishers/snippet';
import { edgeWorkerSource, snippetScript } from '@/lib/publishers/snippet-script';

const SUBJECT = {
  workspaceId: 'ws',
  name: 'Summit Roofing',
  domain: 'summitroofing.example',
  industry: 'roofing',
  city: 'Austin',
  region: 'TX',
  country: 'US',
  isLocal: true,
  language: 'en',
  phone: null,
} as unknown as Subject;
const FACTS = profileFacts(SUBJECT);
const CONTEXT: GateContext = { brandName: SUBJECT.name, domain: SUBJECT.domain, facts: FACTS, published: [], bannedPhrases: parseBannedPhrases('[error]\ndelve') };
const errors = (issues: { severity: string; code: string }[]) => issues.filter((issue) => issue.severity === 'error').map((issue) => issue.code);

describe('publish ops', () => {
  it('maps a blog post with its SEO fields', () => {
    const op = opForAsset({
      type: 'BLOG_POST',
      title: 'x',
      content: '# How much does a roof cost?\n\nIt depends on size.\n\n## Materials\n\nAsphalt or metal.',
      targetUrl: null,
      meta: { slug: 'roof-cost', metaTitle: 'Roof cost in Austin', metaDescription: 'What a roof costs.' },
    });
    expect(op.kind).toBe('post');
    if (op.kind !== 'post') return;
    expect(op.title).toBe('How much does a roof cost?');
    expect(op.slug).toBe('roof-cost');
    expect(op.html).toContain('<h2');
    expect(op.html).not.toContain('<h1');
    expect(op.metaTitle).toBe('Roof cost in Austin');
  });

  it('reads FAQ pairs back from the JSON-LD', () => {
    const content = '<h3>Q?</h3><p>A.</p>\n<!-- JSON-LD -->\n{"@context":"https://schema.org","@type":"FAQPage","mainEntity":[{"@type":"Question","name":"Q?","acceptedAnswer":{"@type":"Answer","text":"A."}}]}';
    expect(faqPairs(content)).toEqual([{ question: 'Q?', answer: 'A.' }]);
    const op = opForAsset({ type: 'FAQ', title: 'FAQ block — 1 question', content, targetUrl: 'https://x.example/faq' });
    expect(op.kind === 'faq' && op.slug).toBe('faq');
  });

  it('maps structured fixes from their JSON body', () => {
    const redirect = opForAsset({ type: 'REDIRECT', title: 'r', content: '{"from":"https://x.example/old","to":"https://x.example/new"}', targetUrl: null });
    expect(redirect).toEqual({ kind: 'redirect', from: 'https://x.example/old', to: 'https://x.example/new', code: 301 });
    const meta = opForAsset({ type: 'PAGE_META', title: 'm', content: '{"url":"https://x.example/a","title":"T"}', targetUrl: null });
    expect(meta).toMatchObject({ kind: 'page_meta', url: 'https://x.example/a', title: 'T' });
  });

  it('refuses to send GBP types to a website', () => {
    expect(() => opForAsset({ type: 'GBP_POST', title: 'g', content: 'hello', targetUrl: null })).toThrow(/Google Business Profile/);
  });

  it('slugs and titles', () => {
    expect(slugify('Best Roofer in Austin, TX?')).toBe('best-roofer-in-austin-tx');
    expect(splitTitle('no heading', 'Fallback')).toEqual({ title: 'Fallback', body: 'no heading' });
  });
});

describe('internal links', () => {
  it('links the first plain mention, never inside a link or heading, never twice', () => {
    const html = '<h2>Roof repair</h2><p>See <a href="/x">roof repair</a> or call about roof repair today.</p>';
    const { html: out, added } = insertLinks(html, [{ anchor: 'roof repair', href: 'https://x.example/repair' }]);
    expect(added).toBe(1);
    expect(out).toContain('<h2>Roof repair</h2>');
    expect(out).toContain('call about <a href="https://x.example/repair">roof repair</a> today');
    expect(insertLinks(out, [{ anchor: 'roof repair', href: 'https://x.example/repair' }]).added).toBe(0);
  });
});

describe('any-site tag', () => {
  it('builds the config op by op', () => {
    let config = emptySnippetConfig();
    config = applyOp(config, { kind: 'site_schema', jsonLd: '{"@type":"Organization"}' }).config;
    config = applyOp(config, { kind: 'page_meta', url: 'https://x.example/about/', title: 'About us', description: 'Who we are.' }).config;
    config = applyOp(config, { kind: 'redirect', from: 'https://x.example/old', to: 'https://x.example/new', code: 301 }).config;
    expect(config.pages['/about']).toMatchObject({ title: 'About us', description: 'Who we are.' });
    expect(config.redirects['/old']).toEqual({ to: 'https://x.example/new', code: 301 });
    expect(pathOf('https://x.example/')).toBe('/');
  });

  it('refuses ops it cannot do', () => {
    expect(() => applyOp(emptySnippetConfig(), { kind: 'post', title: 't', slug: 's', html: '' })).toThrow(/cannot do/);
  });

  it('ships a self-contained script that cannot break out of its own tag', () => {
    const script = snippetScript({ ...emptySnippetConfig(), siteJsonLd: '{"name":"</script><script>alert(1)</script>"}' });
    expect(script).not.toContain('</script>');
    expect(() => new Function(script)).not.toThrow();
  });

  it('produces a parseable edge worker', () => {
    const source = edgeWorkerSource('https://app.example/s/abc.json');
    expect(source).toContain('HTMLRewriter');
    expect(source).toContain('"https://app.example/s/abc.json"');
  });
});

describe('install tokens', () => {
  it('round-trips, and rejects other purposes, tampering and expiry', () => {
    const token = createInstallToken('ws_1', 'wp-install', 60_000, 1_000);
    expect(verifyInstallToken(token, 'wp-install', 2_000)).toEqual({ workspaceId: 'ws_1' });
    expect(verifyInstallToken(token, 'oauth-state', 2_000)).toBeNull();
    expect(verifyInstallToken(token, 'wp-install', 70_000)).toBeNull();
    expect(verifyInstallToken(`${token}x`, 'wp-install', 2_000)).toBeNull();
  });
});

describe('shopify', () => {
  it('normalizes store addresses', () => {
    expect(normalizeShop('https://My-Store.myshopify.com/admin')).toBe('my-store.myshopify.com');
    expect(normalizeShop('my-store')).toBe('my-store.myshopify.com');
    expect(normalizeShop('evil.com/../x')).toBeNull();
  });

  it('verifies OAuth and app proxy signatures', () => {
    const secret = 'shh';
    const params = new URLSearchParams({ shop: 'a.myshopify.com', code: 'c', state: 's', timestamp: '1' });
    const message = [...params.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => `${k}=${v}`).join('&');
    params.set('hmac', createHmac('sha256', secret).update(message).digest('hex'));
    expect(verifyShopifyHmac(params, secret)).toBe(true);
    params.set('code', 'tampered');
    expect(verifyShopifyHmac(params, secret)).toBe(false);

    const proxy = new URLSearchParams({ shop: 'a.myshopify.com', path_prefix: '/apps/brandstudio360', timestamp: '1' });
    const proxyMessage = [...proxy.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => `${k}=${v}`).join('');
    proxy.set('signature', createHmac('sha256', secret).update(proxyMessage).digest('hex'));
    expect(verifyProxySignature(proxy, secret)).toBe(true);
  });
});

describe('platform detection', () => {
  it('recognises the common builders from their markup', () => {
    expect(detectPlatformFromHtml('<link href="/wp-content/themes/x.css">')).toBe('wordpress');
    expect(detectPlatformFromHtml('<script src="https://cdn.shopify.com/s/x.js">')).toBe('shopify');
    expect(detectPlatformFromHtml('<html data-wf-site="abc">')).toBe('webflow');
    expect(detectPlatformFromHtml('<img src="https://static.wixstatic.com/media/x.jpg">')).toBe('wix');
    expect(detectPlatformFromHtml('<html><body>hand made</body></html>')).toBe('custom');
  });
});

describe('content autopilot', () => {
  it('spreads publish dates over the month, on weekdays', () => {
    const slots = calendarSlots(4, new Date('2026-11-27T00:00:00Z'));
    expect(slots).toHaveLength(4);
    for (const slot of slots) expect([0, 6]).not.toContain(slot.getUTCDay());
    expect(slots[3].getTime()).toBeGreaterThan(slots[0].getTime());
  });

  it('keeps the strongest candidate per keyword and skips planned ones', () => {
    const result = dedupeCandidates(
      [
        { keyword: 'Roof Cost Austin', source: 'ai', priority: 50 },
        { keyword: 'roof cost austin', source: 'gsc', priority: 80 },
        { keyword: 'gutter cleaning', source: 'ai', priority: 40 },
      ],
      ['gutter cleaning'],
    );
    expect(result).toEqual([{ keyword: 'roof cost austin', source: 'gsc', priority: 80 }]);
  });

  it('pulls FAQ pairs out of an article for FAQPage schema', () => {
    const faqs = extractFaqs('# T\n\nIntro.\n\n## FAQ\n\n### First?\nYes.\n\n### Second?\nNo.\n');
    expect(faqs).toEqual([
      { question: 'First?', answer: 'Yes.' },
      { question: 'Second?', answer: 'No.' },
    ]);
  });

  it('writes mock articles that pass the gate, so dev runs end to end', () => {
    expect(errors(deterministicChecks('BLOG_POST', mockArticle(SUBJECT, FACTS, 'how to choose a roofer in austin'), CONTEXT))).toEqual([]);
  });
});

describe('quality gate for structured fixes', () => {
  it('checks title and description lengths and keeps changes on the client site', () => {
    expect(errors(deterministicChecks('PAGE_META', JSON.stringify({ url: 'https://summitroofing.example/a', title: 'Roof repair in Austin, TX | Summit Roofing', description: 'Roof repair in Austin: what we fix, how long it takes and how to book an inspection with our team.' }), CONTEXT))).toEqual([]);
    expect(errors(deterministicChecks('PAGE_META', JSON.stringify({ url: 'https://summitroofing.example/a', title: 'Hi' }), CONTEXT))).toContain('title_length');
    expect(errors(deterministicChecks('PAGE_META', JSON.stringify({ url: 'https://other.example/a', title: 'A fine title for a page' }), CONTEXT))).toContain('foreign_url');
  });

  it('rejects poor alt text, foreign redirects and too many links', () => {
    expect(errors(deterministicChecks('ALT_TEXT', JSON.stringify({ items: [{ imageUrl: 'x', alt: 'Image of a roof' }] }), CONTEXT))).toContain('alt_style');
    expect(errors(deterministicChecks('REDIRECT', JSON.stringify({ from: 'https://summitroofing.example/a', to: 'https://elsewhere.example/' }), CONTEXT))).toContain('foreign_url');
    const links = Array.from({ length: 6 }, (_, index) => ({ anchor: `roof page ${index}`, href: `/p${index}` }));
    expect(errors(deterministicChecks('INTERNAL_LINKS', JSON.stringify({ url: '/a', links }), CONTEXT))).toContain('link_count');
  });

  it('replies to reviews in a way that passes the prose rules', () => {
    const reply = mockReviewReply({ reviewer: 'Sam Lee', stars: 2, business: 'Summit Roofing', contact: '512-555-0100' });
    expect(errors(deterministicChecks('REVIEW_REPLY', reply, CONTEXT))).toEqual([]);
  });
});

describe('technical SEO', () => {
  it('lists issues for a page', () => {
    expect(pageIssues({ statusCode: 200, title: null, metaDescription: 'short', h1Count: 2, wordCount: 100, imagesMissingAlt: 1, jsonLdCount: 0 })).toEqual([
      'missing_title',
      'description_length',
      'h1_count',
      'thin_content',
      'images_missing_alt',
      'no_structured_data',
    ]);
    expect(pageIssues({ statusCode: 404, title: null, metaDescription: null, h1Count: 0, wordCount: 0, imagesMissingAlt: 0, jsonLdCount: 0 })).toEqual(['not_found']);
  });

  it('redirects a dead path to the closest live one, or nowhere', () => {
    expect(bestRedirectTarget('/services/roof-repair-austin', ['/services/roof-repair', '/about', '/contact'])).toBe('/services/roof-repair');
    expect(bestRedirectTarget('/xyz', ['/about'])).toBeNull();
  });
});

describe('outreach', () => {
  it('picks a usable contact address and skips roles we must not mail', () => {
    const html = '<a href="mailto:noreply@site.example">x</a> privacy@site.example editor@site.example jane@gmail.com';
    expect(pickContactEmail(html, 'site.example')).toBe('editor@site.example');
    expect(pickContactEmail('no emails here', 'site.example')).toBeNull();
  });

  it('knows when a page already links to the client', () => {
    expect(linksTo(['/about', 'https://www.summitroofing.example/'], 'summitroofing.example', 'https://blog.example/post')).toBe(true);
    expect(linksTo(['/about'], 'summitroofing.example', 'https://blog.example/post')).toBe(false);
  });

  it('always carries an opt-out line and spots opt-out replies', () => {
    expect(optOutFooter({ senderName: 'Priya', business: 'Summit Roofing', address: '1 Main St' })).toMatch(/no thanks/);
    expect(isOptOut('Please remove me from your list')).toBe(true);
    expect(isOptOut('Sounds good, send it over')).toBe(false);
  });

  it('builds an RFC 822 message Gmail accepts', () => {
    const raw = Buffer.from(rfc822({ from: 'a@x.example', to: 'b@y.example', subject: 'Héllo', text: 'Body' }), 'base64url').toString('utf8');
    expect(raw).toContain('To: b@y.example');
    expect(raw).toContain('Subject: =?UTF-8?B?');
    expect(raw.endsWith('Body')).toBe(true);
  });

  it('caps outreach whatever the workspace asks for', () => {
    expect(readAutopilotSettings({ outreachPerDay: 500 }).outreachPerDay).toBe(12);
    expect(readAutopilotSettings({ outreachPerDay: OUTREACH_HARD_CAP }).outreachPerDay).toBe(OUTREACH_HARD_CAP);
    expect(readAutopilotSettings(null).blogPostsPerMonth).toBe(4);
  });
});

describe('weekly digest', () => {
  it('counts what was published', () => {
    const counts = digestCounts([
      { kind: 'asset.published', detail: { type: 'BLOG_POST' } },
      { kind: 'asset.published', detail: { type: 'PAGE_META' } },
      { kind: 'asset.gate_failed', detail: {} },
      { kind: 'outreach.won', detail: {} },
    ]);
    expect(counts).toEqual({ published: 2, heldBack: 1, posts: 1, fixes: 1, outreach: 0, links: 1 });
  });
});
