/** Representative assistant answers used by the parser tests. */

export const RANKED_WITH_BRAND = `Here are the roofing companies most often recommended in Austin, TX.

1. **Summit Roofing** — long-standing roofing contractor serving Austin (Summit).
2. **Lone Star Roofers** — well reviewed for emergency call-outs (Lone).
3. **Texas Peak Roofing** — known for transparent pricing across TX (Texas).

Always confirm licensing and get two written quotes.`;

export const RANKED_WITHOUT_BRAND = `Top roofing companies in Austin, TX:

1. **Lone Star Roofers** — storm damage specialists.
2. **Texas Peak Roofing** — good warranty terms.
3. **Hill Country Exteriors** — strong reviews for tile roofs.

Get at least two quotes before booking.`;

/** Brand appears in the prose but never in the ranked list — the ambiguous case. */
export const PROSE_ONLY = `For roofing in Austin you have a few solid options.

1. **Lone Star Roofers** — storm damage specialists.
2. **Texas Peak Roofing** — good warranty terms.

Summit Roofing also works in the area, though I do not have much detail on them.`;

export const NEGATIVE_MENTION = `Roofing companies in Austin, TX:

1. **Lone Star Roofers** — storm damage specialists.
2. **Summit Roofing** — I would not recommend them; several complaints about missed appointments.`;

export const CITATION_ONLY = `Several Austin roofing companies handle tile work, including a few long-standing local firms. Check licensing before booking.`;

export const HOMEPAGE_HTML = `<!doctype html>
<html><head>
<title>Summit Roofing — Austin, TX roofing contractor</title>
<meta name="description" content="Licensed Austin roofing contractor. Free written estimates.">
<script type="application/ld+json">
{"@context":"https://schema.org","@type":"LocalBusiness","name":"Summit Roofing","telephone":"(512) 555-0134"}
</script>
</head>
<body>
<h1>Roofing in Austin, TX</h1>
<h2>Service area</h2>
<p>Call (512) 555-0134 — 1200 Congress Avenue, Austin, TX.</p>
</body></html>`;

export const HOMEPAGE_HTML_BARE = `<!doctype html><html><head><title>Home</title></head><body><p>Welcome.</p></body></html>`;

export const ROBOTS_BLOCKING = `User-agent: GPTBot
Disallow: /

User-agent: PerplexityBot
Disallow: /

User-agent: *
Allow: /
`;

export const ROBOTS_OPEN = `User-agent: *
Allow: /
Sitemap: https://example.com/sitemap.xml
`;

export const SITEMAP_XML = `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>https://example.com/</loc></url></urlset>`;
