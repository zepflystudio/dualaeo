## 15. Security, QA and cross-testing (production-ready bar)

### 15.1 Security
- **Secrets and credentials:**
  - Env holds only DATABASE_URL, APP_URL, AUTH_SECRET, ENCRYPTION_KEY and AI_MOCK.
  - Every third-party key is entered in `/admin/integrations` and encrypted with AES-256-GCM, using a unique IV per value.
  - Keys are never returned to the browser after save (masked, last 4 characters only) and never logged.
  - Error messages from providers are scrubbed before they are stored.
- **Auth:**
  - Better Auth sessions use httpOnly, Secure, SameSite=Lax cookies.
  - TOTP 2FA is required for SUPER_ADMIN and TEAM.
  - Magic links expire after 15 minutes and can be used once.
  - Impersonation is audited and shows a visible banner.
- **Authorization:**
  - Role guards run in middleware **and** in every server action and route.
  - Tenant scoping goes through `withWorkspace()`.
  - Entitlement checks run on the server (spec 13).
- **Input:**
  - Zod validates every action and route.
  - Markdown/HTML is sanitized with an allow-list, including AI output and CMS content.
  - JSON-LD is serialized safely (escape `<`).
  - Outbound fetching uses `safeFetch` (spec 12.3).
- **Headers:**
  - Strict CSP: nonce-based scripts, and allow-list only these third-party hosts: Razorpay checkout, Turnstile, GA4, PostHog, Sentry.
  - HSTS, X-Content-Type-Options, Referrer-Policy, Permissions-Policy, and frame-ancestors none. The exception is the Razorpay iframe as a child, never as a parent.
- **Rate limits:** Postgres-backed limits on auth, free check, tools, checkout creation, webhooks (generous) and admin login.
- **Webhooks:** signature check on the raw body, idempotency, and replay protection by event id plus timestamp window where the provider supplies one.
- **Payments:**
  - The client never decides price or plan. The server creates orders and subscriptions from DB prices.
  - Checkout success only shows "Activating…". Access comes from verified webhooks.
- **Uploads:** type and size checks, re-encode images, no SVG uploads.
- **Audit log:** every admin change to plans, prices, integrations, settings, refunds, overrides and roles.
- **Backups and ops:**
  - A daily `pg_dump` job to the S3-compatible bucket if configured. Otherwise rely on Railway backups and show a Launch checklist item.
  - `/api/health` for uptime monitors.

### 15.2 Tests that must pass (gates)
- **Unit:**
  - crypto, cost math
  - entitlements matrix
  - webhook handlers
  - safeFetch
  - JSON-LD builders
  - sitemap/robots/llms output
  - data gate
  - content-lint wrapper
  - delivery-check calculations
- **Content:** `node scripts/content-lint.mjs content --strict` must exit 0 for every launch page (see WRITING_RULES.md).
- **SEO:** a unit test builds the sitemap and asserts:
  - every PUBLISHED indexable page is present;
  - no noindex page is present;
  - every page has title, description, one H1, a canonical and at least one JSON-LD block.
- **E2E (Playwright, mock providers; the 5 existing flows are replaced/extended by these 10):**
  1. **Free check:** home → checker → result → email unlock.
  2. **Each free tool:** returns a result (5 tools in one spec).
  3. **Starter subscribe:** pricing (GBP) → checkout (mock Razorpay) → webhook → onboarding → first scan → dashboard shows only Starter features, and a Pro-only action is refused.
  4. **Upgrade Starter → Pro:** Pro features unlock after the webhook.
  5. **Payment failed:** dunning banner → halted → paused → recharge → restored.
  6. **Cancel:** access until the period end, then read-only.
  7. **Audit purchase:** order paid → full-audit job → report visible ≤ mock SLA → Growth credit coupon issued.
  8. **Growth delivery:** asset draft → team approve → client approve → published (mock WP) → Delivery Monitor ON_TRACK.
  9. **Admin plan change:** admin adds a feature to Pro and changes the GBP price → pricing page shows it → a new Razorpay plan ID is stored (mock) → the existing subscriber is unchanged until "apply now".
  10. **Admin integration:** admin saves a provider key → test → the Usage & Cost page shows mock spend; the SEO tab loads score, checklist and calendar; the Today page lists due items.
- **Performance:** `pnpm perf` (Lighthouse CI on 3 templates) meets spec 11.7.
- **Accessibility:** axe check on home, pricing, checker result and checkout, with no serious violations.

### 15.3 Production readiness report (write `docs/READINESS.md` at the end)
Include:
- a table of every gate and test with its result;
- a list of every integration with its status (mock/untested until real keys);
- a list of pages with their lint score;
- known limitations;
- the exact owner steps to go live, in this order:
  1. deploy on Railway;
  2. connect the domain;
  3. set `AI_MOCK=0`;
  4. add keys in /admin/integrations and press Test on each;
  5. set up Razorpay live + webhook URL;
  6. make a $1 live test payment and refund it;
  7. verify GA4, GSC and Bing, and submit the sitemap;
  8. run seed scans;
  9. publish the city pages that passed the data gate;
  10. go live.
