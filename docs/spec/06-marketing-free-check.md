### 7a. Marketing site (public, SEO-first, fast — static where possible)
Research basis: competitors that win sell outcomes, lead with a free check, and rank through comparison and programmatic pages. Build:
- `/` — hero with the free-check form (business name, website, city, category) above the fold; "What AI says about you" sample report; how it works (4 steps); offer ladder; proof section (case-study placeholders); 12-question FAQ written as real buyer questions; final CTA.
- `/ai-visibility-checker` — the free check tool page
- `/pricing`, `/how-it-works`, `/about`, `/contact`, `/privacy`, `/terms`
- `/aeo-for-roofers`, `/aeo-for-hvac`, `/aeo-for-plumbers` (template-driven vertical pages)
- `/alternatives/[slug]` for profound, peec-ai, otterly, airix, hubspot-aeo (honest comparison tables, template-driven from a data file)
- `/b/[slug]` public AI-visibility profiles (noindex unless the owner opts in or score data is anonymized)
- `/blog` (MDX)
- Technical SEO: sitemap.xml, robots.txt (allow AI crawlers), `/llms.txt`, JSON-LD (Organization, SoftwareApplication, FAQPage, Product/Offer), OG images via `next/og`, Core Web Vitals green.
- Design: clean, trustworthy, US SMB audience. Light theme primary. Large numbers, plain words, no jargon above the fold. Mobile-first.

### 7b. Free check flow
Form → Turnstile → queue job → live progress screen (engines checking, ~40s) → teaser: score, per-engine result, 5 prompts won/lost, top competitors, one real AI quote, on-site audit findings (all visible) → **email gate** (magic link) to unlock full teaser + PDF → locked action plan with CTA to $297 audit / Growth. Limits: 1 check per domain per 30 days, 3 per email lifetime, 5/hour per IP, disposable-email block, `FREE_CHECK_DAILY` cap (over cap → waitlist). Creates `Lead` and a `PublicProfile`.
