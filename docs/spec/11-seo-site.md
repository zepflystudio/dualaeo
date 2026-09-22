## 11. SEO site: pages, templates, technical SEO, analytics

Goal: rankings are the main acquisition channel. Each page targets one search intent and turns visitors into free checks and then subscriptions. Page copy lives in `content/` and is written under `docs/content/WRITING_RULES.md`, following `docs/content/PAGE_BRIEFS.md`.

### 11.1 Target markets
- Content language: English, US spelling. The primary market is the US.
- Country and city pages at launch: US, UK, Canada, Australia (`Market.enabled`).
- Phase 2 markets (NZ, IE, AE, SG) are rows with `enabled=false`. Turning one on in admin makes its pages eligible. Content still needs writing first; they are in the content calendar.
- No India pages and no INR.

### 11.2 Content storage (admin-editable CMS)
- **`ContentPage`** fields: id, type, slug (unique per type), path (unique), title, metaTitle, metaDescription, h1, primaryKeyword, secondaryKeywords[], intent, bodyMd, faq json [{q,a}], schemaTypes[], industryId?, marketCode?, city?, status, indexable bool, canonical?, authorId, reviewedById?, publishedAt, updatedAt, lintScore, lintReport json, humanReviewed bool, sources json [{title,url}], internalLinks json, ogImage?.
- **`type`** is one of: HOME, CORE, SERVICE, TOOL, INDUSTRY, COUNTRY, CITY, INDUSTRY_CITY, GUIDE, BLOG, ALTERNATIVE, REPORT, HUB, LEGAL.
- **`status`** is one of: DRAFT, NEEDS_REVIEW, SCHEDULED, PUBLISHED, NOINDEX_DATA_PENDING, ARCHIVED.
- `ContentRevision` keeps every save: pageId, bodyMd, editorId, createdAt. Admin can restore any revision.
- Launch copy lives as markdown files with frontmatter in `content/<type>/<slug>.md`. `pnpm content:sync` upserts them into `ContentPage`:
  - It only creates a page, or updates one whose DB version was never edited in admin.
  - `--force` overwrites.
  - The DB is the source of truth after launch.
- Rendering:
  - Server Components with ISR, `revalidate` 1 day.
  - `revalidateTag('page:<path>')` fires on admin save or publish.
  - Markdown is rendered with an allow-list sanitizer.
  - A small MDX-like component set is allowed in markdown via shortcodes: `[[checker]]`, `[[pricing-table]]`, `[[faq]]`, `[[industry-stats]]`, `[[city-stats]]`, `[[cta:audit]]`, `[[cta:starter]]`, `[[related]]`, `[[tool:llms-txt|crawler|schema|readiness|aio]]`, `[[report:index]]`. `{{brand}}` in text renders `SiteSetting.brandName`.

### 11.3 Launch page inventory (≈65 URLs, ~54 written pages)
| Group | URLs | Template | Notes |
|---|---|---|---|
| Home | `/` | HOME | |
| Core | `/ai-visibility-checker`, `/pricing`, `/how-it-works`, `/about`, `/contact` | CORE | `/about` names the real company and team (E-E-A-T) |
| Services | `/services/ai-seo-audit`, `/services/done-for-you-ai-seo`, `/services/ai-visibility-tracking` | SERVICE | Audit $297 · Growth/Dominate · Starter/Pro |
| Free tools | `/tools/llms-txt-generator`, `/tools/ai-crawler-checker`, `/tools/schema-generator`, `/tools/ai-readiness-checker`, `/tools/ai-overview-checker` | TOOL | Spec 12. The first four cost no AI money. |
| Industries | `/ai-seo-for/{dentists, law-firms, med-spas, plastic-surgeons, chiropractors, accountants, real-estate-agents, roofers, hvac-companies, plumbers, saas-companies, it-services}` | INDUSTRY | 12 unique pages. Other `Industry` rows get pages later through the calendar. |
| Countries | `/ai-seo/{united-states, united-kingdom, canada, australia}` | COUNTRY | |
| Cities | `/ai-seo/united-states/{new-york, los-angeles, chicago, houston, dallas, miami}`, `/ai-seo/united-kingdom/london`, `/ai-seo/canada/toronto`, `/ai-seo/australia/{sydney, melbourne}` | CITY | **Data-gated** (11.4) |
| Guides | `/guides/{how-to-rank-in-chatgpt, how-to-get-recommended-by-chatgpt, how-to-appear-in-google-ai-overviews, how-to-rank-on-perplexity, what-is-generative-engine-optimization, geo-vs-aeo-vs-seo, llms-txt-guide, why-chatgpt-recommends-your-competitor, schema-markup-for-ai-search, ai-overviews-traffic-drop}` | GUIDE | |
| Alternatives | `/alternatives/{profound, otterly-ai, peec-ai, hubspot-aeo-grader}` | ALTERNATIVE | Saved as NEEDS_REVIEW. Competitor facts must be verified by the admin before publish (11.9). |
| Report | `/reports/ai-visibility-index` | REPORT | Built from our own anonymized scan data. Auto-updates monthly. NOINDEX until ≥ 200 scans. |
| Hubs | `/guides`, `/tools`, `/ai-seo-for`, `/ai-seo`, `/alternatives`, `/blog` | HUB | List children with short summaries |
| Legal | `/privacy`, `/terms`, `/refund-policy`, `/cookie-policy`, `/delivery-policy`, `/disclaimer` | LEGAL | Razorpay website compliance needs refund, delivery and contact pages. Mark "have a lawyer review" in the launch checklist. |
| Author | `/authors/[slug]` | — | Real team members from `User` (bio, role, LinkedIn). Required on guides and blog posts. |

**Later pages** come from the content calendar, 2–3 per week, via the SEO tab (spec 14):
- `INDUSTRY_CITY` pages (`/ai-seo-for/dentists/new-york`)
- more industries
- phase-2 countries
- blog posts
- `/for-agencies`
- more alternatives

### 11.4 Programmatic pages: data gate (doorway-page protection)
- A CITY or INDUSTRY_CITY page is indexable only when real scan data exists for it:
  - ≥ 20 `ScanResult` rows for that market/city (and industry)
  - within the last 60 days
  - from ≥ 5 distinct businesses
- Below that threshold the page is status `NOINDEX_DATA_PENDING`: it renders with `noindex` and is excluded from the sitemap.
- The `seo-data-gate` job (daily) flips a page to PUBLISHED when its data arrives, then pings IndexNow.
- **Seed scans:**
  - Admin button "Run seed scans" in the SEO tab queues `seed-scan` jobs for the chosen industries × cities: 10 generic buyer questions × 2 cheap engines.
  - Cost estimate is shown before running (≈ $0.03 per industry-city pair at seeded prices) and is capped by a `SEED_SCAN` spend cap.
  - The results feed `[[city-stats]]` / `[[industry-stats]]`: share of AI answers naming a business, most-cited source types, average number of businesses named.
  - Stats render from data only. Never write invented local facts in copy.
- Every programmatic page must also have ≥ 250 words of unique text, plus the data block, FAQ and checker. The lint check enforces the uniqueness of that text (content-lint `--similarity`).

### 11.5 Page template: every public marketing page
1. Breadcrumb
2. H1 with a 40–60 word **answer-first lead** paragraph
3. **Inline checker** prefilled from the page context: industry, country, city
4. Body sections from the brief
5. Data block where relevant
6. Pricing teaser (`[[pricing-table]]` compact, from DB)
7. FAQ (4–8 real questions)
8. Related links (3–6 internal)
9. Second checker CTA
10. Footer

Every page also has:
- **One H1**, a logical H2/H3 order, and descriptive alt text.
- A last-updated date and a visible author with a link to the author page (guides and blog posts).
- A sticky mobile CTA bar: "Check my AI visibility — free".

### 11.6 Technical SEO (all generated from DB, no manual files)
- **Metadata:** `generateMetadata` per page gives title ≤ 60 chars, description 120–158 chars, canonical (absolute, from `SiteSetting.primaryDomain`), OG and Twitter tags, and OG images via `next/og` using the brand template.
- **Sitemap:**
  - `/sitemap.xml` is an index of segmented sitemaps: `pages`, `tools`, `industries`, `locations`, `guides`, `blog`, `alternatives`.
  - Only PUBLISHED + indexable pages are included, each with `lastmod`.
  - Each segment holds at most 5,000 URLs.
- **`robots.txt`:**
  - Allows everything public, including GPTBot, OAI-SearchBot, ChatGPT-User, ClaudeBot, Claude-SearchBot, PerplexityBot, Google-Extended, Bingbot, Applebot-Extended.
  - Disallows `/app`, `/team`, `/admin`, `/api`, `/b/*` (unless opted-in), and query-string duplicates.
  - Points to the sitemap.
- **`/llms.txt` and `/llms-full.txt`:** generated from published pages (title, one-line summary, URL), grouped by type.
- **Structured data (JSON-LD), by page type:**

  | Page type | Schema |
  |---|---|
  | All pages | Organization + WebSite (with SearchAction if site search exists) + BreadcrumbList |
  | HOME, TOOL | SoftwareApplication (applicationCategory BusinessApplication, offers from DB) |
  | SERVICE, INDUSTRY, CITY | Service (serviceType, areaServed = country/city, provider = Organization) |
  | Pricing | Product + Offer per plan/currency |
  | Guides, blog | Article (author Person with url, datePublished, dateModified) |
  | Report | Dataset |
  | Pages with an FAQ | FAQPage |

  Validate with a unit test against a JSON-LD shape checker. Never mark up content that is not visible on the page.
- **Hreflang:** single English site at launch (`en` + `x-default`). Country pages are separate pages, not translations.
- **IndexNow:**
  - The key is auto-generated and stored in the DB, and served at `/<key>.txt`.
  - Changed URLs are pinged on publish/update (queued, batched).
  - Admin can "Ping all".
- **Redirects:** `Redirect` model (from, to, code 301/308, hits), managed in the SEO tab. When a slug changes, a redirect is created automatically.
- **Verification:** meta tags for Google, Bing, Yandex and Pinterest come from the admin Integrations page.
- **404 / 410:**
  - A custom 404 page with the checker and search.
  - ARCHIVED pages return 410 unless they are redirected.
- **Internal linking:**
  - Automatic "related" links by type and industry/market.
  - Each INDUSTRY page links to its CITY pages and vice versa.
  - Guides link to the relevant tool and industry pages.
  - The orphan-page check lives in the SEO audit (spec 14).
- **Pagination / filters:** blog pagination uses self-referencing canonicals, and filter query params get `noindex`.

### 11.7 Performance budget (from the DissectMac playbook)
- **Targets:**
  - Lighthouse mobile ≥ 90 and desktop ≥ 98 on `/`, one industry page and one guide.
  - LCP < 2.5 s, CLS < 0.1, INP < 200 ms.
- **Marketing pages:**
  - Server Components, no client JS except the checker form island.
  - The checker is a small client component that lazy-loads the progress UI only after submit.
  - Fonts through `next/font` (1 family, 2 weights).
  - Images through `next/image` in AVIF/WebP with sizes set.
- **Third-party scripts:**
  - GA4, PostHog and Sentry load `afterInteractive` or `lazyOnload`, and only after consent where consent is required.
  - Turnstile loads only when the form is focused.
  - No chat widget, no heavy animation libraries on marketing pages.
- **CI:** a Playwright + Lighthouse check (`pnpm perf`) fails if the budget is missed.
- **Agentic-browsing readiness:**
  - Semantic HTML, labels on every form field, buttons as `<button>`.
  - Nothing important rendered only by client JS.
  - The checker form still works without JS: it POSTs to a server action and shows the progress page.

### 11.8 Analytics and consent
- **Cookie consent banner** (Accept / Reject / Settings) using Consent Mode v2: `analytics_storage`, `ad_storage`, `ad_user_data` and `ad_personalization` default to `denied` and update on accept.
  - The banner shows for all visitors (simplest, safe for UK/EU/CA).
  - The choice is stored in a first-party cookie.
- **GA4** loads only when a measurement ID is set in admin.
- **Events:**
  - `free_check_start`, `free_check_complete`, `email_unlock`, `tool_used` (tool name)
  - `pricing_view`, `plan_select`, `checkout_start`, `purchase` (value, currency, plan)
  - `signup`, `cta_click` (location)
- **Server-side `purchase`** is sent through the GA4 Measurement Protocol from the Razorpay webhook when an API secret is set, so revenue is exact.
- **UTM + first-touch attribution:**
  - Store `utm_*`, referrer, landing page and country in a first-party cookie.
  - Save them on `Lead`, `User` and `Subscription`. The Marketing tab funnel uses this data (spec 14).
- **Search Console:** the SEO tab reads it through the GSC API once the Google OAuth row plus property are set (spec 14).

### 11.9 Content honesty rules (apply to all pages)
- No invented statistics, testimonials, case studies, client logos, awards, reviews or ratings.
- Every number needs a `sources` entry or must come from our own scan data. Example data is labeled "illustrative sample".
- **AggregateRating:**
  - No AggregateRating schema until real reviews exist.
  - After that, only for reviews collected on-site, with the source shown.
- **Alternatives pages:**
  - Only factual, dated statements with a source link: "Pricing as listed on their site on <date>".
  - Status NEEDS_REVIEW, and an admin must confirm before publish.
  - No disparaging claims.
- Never promise rankings or "#1 on ChatGPT". Always show "Not affiliated with OpenAI, Google, Anthropic or Perplexity" in the footer.
