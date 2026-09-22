### 7a. Marketing site (public, SEO-first, fast — static where possible)
Research basis: competitors that win sell outcomes, lead with a free check, and rank through comparison and programmatic pages. Build:
- `/` — hero with the free-check form (business name, website, industry, country; city appears only for local-business industries) above the fold; "What AI says about you" sample report; how it works (4 steps); offer ladder; proof section (case-study placeholders); 12-question FAQ written as real buyer questions; final CTA.
- **Full page inventory, URL map, templates, schema, sitemap, llms.txt, IndexNow, analytics and performance budget: spec 11.** Page copy: `docs/content/PAGE_BRIEFS.md` written under `docs/content/WRITING_RULES.md`.
- Every public page has the **inline checker** (prefilled with that page's industry / country / city) above the fold and again before the footer → result → pricing (spec 12).
- Design: clean, trustworthy, global professional audience (founders, doctors, IT firms, agencies). Light theme primary. Large numbers, plain words, no jargon above the fold. Mobile-first.

### 7b. Free check flow (cost rules: spec 12)
Form → Turnstile → queue job → live progress screen (engines checking, ~40s) → teaser: score, per-engine result, 5 prompts won/lost, top competitors, one real AI quote, on-site audit findings (all visible) → **email gate** (magic link) to unlock full teaser + PDF → locked action plan with CTA to Starter/Pro (self-serve) and $297 audit / Growth (done-for-you). Limits: 1 check per domain per 30 days, 3 per email lifetime, 5/hour per IP, disposable-email block, `FREE_CHECK_DAILY` cap (over cap → waitlist). Creates `Lead` and a `PublicProfile`.
