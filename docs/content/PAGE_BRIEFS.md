# Page briefs: launch content (≈54 written pages + legal + hubs)

## How to use this file
- Write every page below to `content/<type-lowercase>/<slug>.md`, following WRITING_RULES.md.
- Each brief is the plan, not the copy. Write in your own words. Never paste brief lines into the page as-is.
- **Brand:** read the brand name from `SiteSetting.brandName`. In content, write the literal `{{brand}}`; the renderer replaces it. Default brand: BrandStudio360.
- **Every page has:**
  - the checker shortcode after the lead paragraph;
  - FAQ in frontmatter;
  - `[[faq]]` near the end;
  - `[[related]]` at the end;
  - at least 3 internal links.
- **Plan mentions:**
  - Self-serve plans are Starter and Pro.
  - The one-time plan is Audit.
  - Done-for-you plans are Growth and Dominate.
  - Prices always come from `[[pricing-table]]`. Never type a price into body text, because admin can change prices.
- **Engines:** the AI engines we check are ChatGPT, Perplexity, Google AI Overviews, Gemini and Claude. The free check covers three of them.
- **Brief legend:**

  | Field | Meaning |
  |---|---|
  | KW | primary keyword |
  | Also | secondary keywords |
  | Angle | the specific take for this page |
  | H2s | suggested outline; adapt as needed |
  | Must | required elements |
  | Links | internal links to include |

---

## A. Home and core pages

### HOME `/` (slug: home)
- **KW:** ai visibility checker
- **Also:** ai seo, ai search visibility, get recommended by chatgpt
- **H1:** "See if ChatGPT recommends your business"
- **Lead:** Customers now ask AI tools who to hire. We check if they name you, who they name instead, and why. Free, about 40 seconds.
- **Angle:** The shift from "ten blue links" to one answer. Being in the answer is the new page one.
- **H2s:**
  - What AI says about you (show an illustrative sample report)
  - How the check works (4 steps)
  - Why AI picks one business over another (sources, reviews, consistent details, answer-ready pages, crawler access)
  - What we fix
  - Do it yourself or done for you (`[[pricing-table]]`)
  - Who it's for (industries grid linking to /ai-seo-for/*)
  - Where we work (US, UK, Canada, Australia linking to /ai-seo/*)
  - FAQ
- **Must:**
  - A "not affiliated" line.
  - No logos or testimonials until real ones exist.
- **Links:** /ai-visibility-checker, /pricing, /how-it-works, /ai-seo-for, /tools

### CORE `/ai-visibility-checker` (slug: ai-visibility-checker)
- **KW:** ai visibility checker
- **Also:** free ai visibility check, chatgpt visibility checker, check if chatgpt recommends my business
- **H1:** "Free AI visibility checker"
- **Angle:** This is the tool page, so the tool comes first and the explanation second.
- **H2s:**
  - What the free check tests (3 real buyer questions, 3 engines, site AI-readiness)
  - How to read your score
  - What "mentioned" vs "recommended" means
  - Why results change week to week (AI answers vary)
  - What the paid plans add
  - Privacy (what we store)
- **Links:** /pricing, /guides/how-to-rank-in-chatgpt, /tools/ai-readiness-checker

### CORE `/pricing` (slug: pricing)
- **KW:** ai seo pricing
- **Also:** aeo services pricing, ai visibility tool pricing
- **H1:** "Pricing"
- **Angle:** Two ways to buy: do it yourself (Starter, Pro) or we do it (Growth, Dominate), with the Audit as a one-time entry point.
- **Structure:**
  1. Short intro.
  2. `[[pricing-table]]`.
  3. "Which plan fits you" as 4 short scenarios: a solo local business, a marketing lead, a busy clinic or firm, a multi-location brand.
  4. What's included in done-for-you, as a concrete list.
  5. Billing and cancellation terms.
  6. Currency note (USD, GBP, CAD, AUD, EUR, AED).
  7. FAQ.
- **Must:** Say that the Audit fee is credited if Growth starts within 30 days.
- **Links:** /services/*, /refund-policy

### CORE `/how-it-works` (slug: how-it-works)
- **KW:** how ai seo works
- **Also:** how to track ai visibility, ai rank tracking
- **H1:** "How it works"
- **Angle:** Walk the customer through their first 30 days, week by week.
- **H2s:**
  - Week 1: questions we track, first scan, baseline
  - Week 1–2: fixes (crawler access, schema, llms.txt, answer pages)
  - Weekly: re-scan and Monday brief
  - Monthly: report
  - What we don't do (no fake reviews, no spam posting, no ranking promises)
  - How approvals work (you approve before anything goes live)
- **Links:** /pricing, /services/done-for-you-ai-seo, /guides/why-chatgpt-recommends-your-competitor

### CORE `/about` (slug: about)
- **KW:** about {{brand}}
- **H1:** "About us"
- **Angle:** Built by a web and marketing team that got tired of guessing what AI tools say about clients.
- **Must:**
  - The real company name comes from `SiteSetting.legalName`.
  - Real team profiles link to /authors/*.
  - Say plainly where we're based.
  - Explain how we work with clients abroad (time zones, response times).
- No inflated claims.

### CORE `/contact` (slug: contact)
- **KW:** contact {{brand}}
- **H1:** "Contact"
- **Must:**
  - Support email, registered address and legal name, from settings. Razorpay requires these.
  - Booking link.
  - Response time.
- This page is short (≥ 400 words) and includes a short FAQ about sales vs support.

---

## B. Services

### SERVICE `/services/ai-seo-audit` (slug: ai-seo-audit)
- **KW:** ai seo audit
- **Also:** aeo audit, ai visibility audit, generative engine optimization audit
- **H1:** "AI SEO audit"
- **Angle:** In 48 hours you learn exactly where you stand in AI answers, and get a 90-day plan you can run yourself or hand to us.
- **H2s:**
  - What we test (50 buyer questions × 5 engines, cited sources, competitor gap)
  - What you receive (PDF + dashboard; describe sections, and show an illustrative sample)
  - Who should buy it
  - How it differs from an SEO audit
  - After the audit
  - FAQ
- **Must:** `[[cta:audit]]`, `[[pricing-table]]`
- **Links:** /pricing, /guides/geo-vs-aeo-vs-seo

### SERVICE `/services/done-for-you-ai-seo` (slug: done-for-you-ai-seo)
- **KW:** aeo services
- **Also:** geo agency, generative engine optimization services, ai seo agency
- **H1:** "Done-for-you AI SEO"
- **Angle:** We do the work every week, and you approve everything before it goes live.
- **H2s:**
  - What we do each week
  - What we do each month
  - Off-site work (listings, citations; never fake reviews)
  - How we publish (WordPress plugin, Shopify, or we send files; we never ask for your admin password)
  - Reporting
  - Growth vs Dominate
  - Fit and not-fit (be honest)
  - FAQ
- **Links:** /pricing, /how-it-works, /ai-seo-for

### SERVICE `/services/ai-visibility-tracking` (slug: ai-visibility-tracking)
- **KW:** ai visibility tracking
- **Also:** ai rank tracker, chatgpt rank tracker, ai search tracking
- **H1:** "AI visibility tracking"
- **Angle:** This is the self-serve Starter and Pro page. Track the questions your customers actually ask, not vanity prompts.
- **H2s:**
  - What we track
  - How we pick questions
  - Share of voice vs competitors
  - Weekly brief
  - AI-drafted fixes you can copy
  - Starter vs Pro
  - FAQ
- **Must:** `[[cta:starter]]`
- **Links:** /pricing, /tools/ai-overview-checker

---

## C. Free tools
Every tool page follows the same order:
1. The tool UI (via shortcode `[[tool:<name>]]`).
2. "How to use it."
3. "What the result means."
4. "How to fix what it finds."
5. FAQ.
6. `[[checker]]` as the next step.

| Path | KW | Also | Angle |
|---|---|---|---|
| `/tools/llms-txt-generator` | llms.txt generator | create llms.txt, llms.txt example | Say plainly that llms.txt support by AI companies is uneven. It's cheap to add and useful, but it's not magic. |
| `/tools/ai-crawler-checker` | ai crawler checker | check if gptbot is blocked, robots.txt ai crawlers | The most common silent problem: a CDN or security plugin blocking AI bots. List the bots we check. |
| `/tools/schema-generator` | schema markup generator | schema for ai search, json-ld generator | Pick the right type for your business (Dentist, LegalService, AccountingService, RoofingContractor, SoftwareApplication…). Only mark up what's visible on the page. |
| `/tools/ai-readiness-checker` | ai readiness checker | is my website ai ready, ai search readiness | One score across crawler access, llms.txt, schema, headings, business details, speed and agent-readability. |
| `/tools/ai-overview-checker` | google ai overview checker | does my keyword have an ai overview, ai overview sources | See which sites Google's AI Overview cites for your keyword, and whether you're one of them. |

The tool shortcode is `[[tool:llms-txt]]`, `[[tool:crawler]]`, `[[tool:schema]]`, `[[tool:readiness]]` or `[[tool:aio]]`. Each tool page also needs `[[checker]]` further down.

---

## D. Industry pages (`/ai-seo-for/<slug>`): 12 unique pages
All industry pages share this outline:
1. The lead: what patients or clients now ask AI.
2. `[[checker]]`
3. The questions your buyers ask (6–10 real examples, local and non-local)
4. Where AI gets its answers for this industry (named platforms)
5. Why competitors get named (industry-specific reasons)
6. What to fix first (ordered)
7. `[[industry-stats]]`
8. Rules for your profession (regulated industries only)
9. How we help (DIY vs done-for-you)
10. FAQ
11. `[[related]]`

The angle and sources **must differ** per page. The similarity check fails pages that overlap more than 30%.

| Slug | KW | Also | Angle and specifics to use |
|---|---|---|---|
| dentists | ai seo for dentists | dental ai marketing, get dental practice recommended by chatgpt | Patients ask for procedures and insurance ("Invisalign dentist that takes Delta Dental"). Sources: Google reviews, Zocdoc, Healthgrades, Yelp, practice site service pages. Schema: Dentist. Tip: one page per procedure. Advertising rules reminder. |
| law-firms | ai seo for law firms | lawyer ai visibility, attorney chatgpt marketing | Queries by practice area + city ("best personal injury lawyer in Houston"). Sources: Avvo, Justia, Martindale-Hubbell, Super Lawyers, bar listings, Google reviews. Schema: LegalService / Attorney. Rules: bar advertising rules, no outcome promises. UK: say "solicitor". |
| med-spas | ai seo for med spas | med spa marketing ai, botox clinic chatgpt | Treatment-level queries (Botox, filler, laser). Sources: RealSelf, Google reviews, Instagram mentions in articles, local press. Safety: credentials of injectors, medical director; no before/after claims in schema. |
| plastic-surgeons | ai seo for plastic surgeons | plastic surgeon marketing ai | High-trust decisions; AI leans on board certification signals and review platforms (RealSelf, Healthgrades). Procedure pages with surgeon credentials. Rules reminder. |
| chiropractors | ai seo for chiropractors | chiropractor marketing ai | Symptom-led queries ("chiropractor for sciatica near me"). Sources: Google reviews, Yelp, Healthgrades. Condition pages written carefully (no medical claims). |
| accountants | ai seo for accountants | cpa firm marketing ai, accounting firm chatgpt | Niche queries ("CPA for startups", "accountant for contractors UK"). Sources: CPA directories, Clutch for B2B firms, LinkedIn, Google reviews. UK: ICAEW/ACCA; AU: CPA Australia / CA ANZ; CA: CPA Canada. Schema: AccountingService. |
| real-estate-agents | ai seo for real estate agents | realtor ai marketing | Queries by neighborhood and buyer type. Sources: Zillow, Realtor.com, Homes.com agent profiles, Google reviews; UK Rightmove/Zoopla; AU realestate.com.au / Domain. Schema: RealEstateAgent. |
| roofers | ai seo for roofers | roofing seo, roofing contractor chatgpt | Urgent + storm queries. Sources: Google reviews, Angi, BBB, manufacturer certification listings, Nextdoor. Schema: RoofingContractor. Service-area pages done honestly. |
| hvac-companies | hvac seo | ai seo for hvac, hvac company chatgpt | Emergency and seasonal queries ("AC repair same day Dallas"). Sources: Google reviews, Angi, Yelp, manufacturer dealer locators. Schema: HVACBusiness. Hours and emergency service stated consistently everywhere. |
| plumbers | plumber seo | ai seo for plumbers, 24 hour plumber chatgpt | "Near me" + emergency queries. Consistency of name/address/phone; licensing mention; UK Checkatrade, AU hipages. Schema: Plumber. |
| saas-companies | ai seo for saas | saas geo, get saas recommended by chatgpt | Category + use-case queries ("best CRM for small law firms"). Sources: G2, Capterra, comparison listicles, docs, Reddit threads (read, not posted), YouTube reviews. Fix: use-case pages, comparison pages, clear pricing page, docs crawlable. Schema: SoftwareApplication. |
| it-services | ai seo for it companies | msp marketing ai, managed it services chatgpt | Queries by city + vertical ("managed IT for dental offices Chicago"). Sources: Clutch, GoodFirms, MSP directories, partner listings (Microsoft), case pages. Schema: ProfessionalService. |

---

## E. Country pages (`/ai-seo/<slug>`)
Outline:
1. The lead: how AI answers differ in this market.
2. `[[checker]]` prefilled with the country.
3. Which AI tools people use there (no numbers without a source)
4. Local sources AI leans on
5. Spelling, terms and business details that must match local formats (addresses, phone formats, postcodes)
6. Industries we see most (from data)
7. Pricing in local currency (`[[pricing-table]]`)
8. Email and privacy rules that affect marketing here, in one paragraph with no legal advice
9. City pages list
10. FAQ

| Slug | KW | Specifics |
|---|---|---|
| united-states | ai seo services usa | Yelp, BBB, Angi, Google reviews, industry directories. State-by-state licensing shows in answers. |
| united-kingdom | ai seo uk | Trustpilot, Checkatrade, Yell, Companies House details matching your site, UK spelling in queries ("solicitor", "GP"), £ pricing. |
| canada | ai seo canada | HomeStars, Yelp, Google reviews. English + French queries in Quebec. CASL affects email follow-ups. |
| australia | ai seo australia | hipages, ProductReview.com.au, Yellow Pages AU, Google reviews. ABN on site. Spam Act for email. |

---

## F. City pages (`/ai-seo/<country>/<city>`): data-gated
- Outline:
  1. The lead: what a business in {city} should check first.
  2. `[[checker]]` prefilled with the city.
  3. `[[city-stats]]`
  4. Which questions we track for {city} (examples across 3–4 industries)
  5. Local sources for {city}
  6. What to fix first
  7. Industries in {city} (links to industry pages; industry-city pages come later)
  8. FAQ
- Minimum 500 words. Don't invent local facts. Uniqueness comes from the angle, the query examples and the local sources.

| City | Angle and specifics |
|---|---|
| new-york | Dense competition means AI names only 3–5 businesses. Borough-level queries (Brooklyn vs Manhattan). |
| los-angeles | Aesthetics and wellness heavy. Neighborhood queries (Beverly Hills, Santa Monica). |
| chicago | Professional services (law, accounting, IT). Neighborhood + suburb queries. |
| houston | Home services, with heat driving HVAC urgency. Bilingual queries. |
| dallas | Fast-growing suburbs (Plano, Frisco). Queries name suburbs, not the city. |
| miami | Many queries in Spanish; AI answers differ by language. Check both. |
| london | Borough queries, Checkatrade, Trustpilot. "Solicitor", "GP". |
| toronto | GTA suburbs (Mississauga, Markham). HomeStars. |
| sydney | Suburb-level queries. hipages, ProductReview. |
| melbourne | Suburb queries. The same sources as Sydney, but different competitors, so the stats must be the city's own. |

---

## G. Guides (`/guides/<slug>`): 1,400+ words each, author required

| Slug | KW | Also | Angle / must cover |
|---|---|---|---|
| how-to-rank-in-chatgpt | how to rank in chatgpt | show up in chatgpt, chatgpt seo | How ChatGPT search finds pages (OAI-SearchBot, Bing index), what gets a business named, a 10-step order of fixes, how to measure. |
| how-to-get-recommended-by-chatgpt | how to get recommended by chatgpt | get my business recommended by ai | Recommendations vs mentions. The role of reviews and third-party lists. Local vs non-local businesses. |
| how-to-appear-in-google-ai-overviews | how to appear in google ai overviews | ai overview optimization | AI Overviews draw on pages that already rank. Answer-first sections, structured data, freshness. Use the AI Overview checker. |
| how-to-rank-on-perplexity | how to rank on perplexity | perplexity seo | Perplexity cites sources visibly. Which source types it favors. PerplexityBot access. |
| what-is-generative-engine-optimization | generative engine optimization | what is geo, geo seo | A plain definition, where the term came from (the 2023 academic paper, cited), what's real vs hype. |
| geo-vs-aeo-vs-seo | geo vs seo | aeo vs seo, aeo vs geo | A table of differences. Why the same fundamentals serve all three. What to do differently. |
| llms-txt-guide | llms.txt | llms.txt example, what is llms.txt | What it is (cite the llmstxt.org proposal). Honest about uneven adoption. How to write one. Link the generator. |
| why-chatgpt-recommends-your-competitor | why does chatgpt recommend my competitor | chatgpt recommends competitor | The 6 usual reasons, diagnosed with our scan data (illustrative), and what to do about each. |
| schema-markup-for-ai-search | schema markup for ai | structured data ai search | Which types matter by business type. Visible-content rule. Examples in JSON-LD. |
| ai-overviews-traffic-drop | ai overviews traffic drop | zero click search, traffic drop ai overviews | How to confirm it in Search Console, which pages are hit, what to change (be the cited source, capture the brand search). |

---

## H. Alternatives (`/alternatives/<slug>`): status NEEDS_REVIEW
- Outline:
  1. One-paragraph honest summary.
  2. `[[checker]]`
  3. Who {competitor} is good for.
  4. Where {brand} differs (done-for-you option, local/industry focus, pricing model).
  5. A comparison table with every competitor fact written as `[VERIFY: … — source URL, checked <date>]`.
  6. When to pick them instead.
  7. FAQ.
- No disparaging claims.

| Slug | KW | Note |
|---|---|---|
| profound | profound alternative | Enterprise-focused; we are for SMBs and agencies. |
| otterly-ai | otterly ai alternative | Tracking tool vs our tracking + done-for-you. |
| peec-ai | peec ai alternative | Same framing. |
| hubspot-aeo-grader | hubspot aeo grader alternative | Theirs is a free grader; ours is a free check plus ongoing work. |

---

## I. Report `/reports/ai-visibility-index` (type REPORT)
- The page renders its data from our scans (`[[report:index]]`).
- The written part covers:
  - method (how we pick questions, which engines, sample size shown from data)
  - how to read the numbers
  - limits
  - how to cite the report
- It updates monthly. NOINDEX until ≥ 200 scans.

## J. Hubs (type HUB, ≥ 150 words intro each)
`/guides`, `/tools`, `/ai-seo-for`, `/ai-seo`, `/alternatives`, `/blog`: an intro paragraph plus the auto-listed children.

## K. Legal (type LEGAL, templates; mark "Have a lawyer review" in the Launch tab)
| Page | Must cover |
|---|---|
| privacy | what we collect (free check inputs, scan data, cookies), processors (AI providers, Razorpay, Resend, analytics), retention, rights (GDPR/UK GDPR, CCPA wording), contact |
| terms | service description, no ranking guarantee, acceptable use, client approvals, liability cap, governing law from settings |
| refund-policy | Audit refundable before delivery starts; subscriptions cancel anytime, access until period end, no partial refunds; how to request |
| delivery-policy | digital service; what is delivered and when (free check instantly, audit within 48 h, subscription onboarding within 24 h) |
| cookie-policy | categories, consent, how to change |
| disclaimer | not affiliated with OpenAI, Google, Anthropic, Perplexity; AI answers vary |

All legal pages pull the legal name, address and email from settings.
