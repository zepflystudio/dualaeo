# Production readiness — BrandStudio360 (brandstudio360.com)

Written at the end of P16. Everything below was checked on this repository, with
`AI_MOCK=1` (no provider was ever called for real) against a local Postgres.

## 1. Gates and tests

| Gate | Command | Result |
|---|---|---|
| Types | `pnpm typecheck` | Pass |
| Lint | `pnpm lint` | Pass |
| Unit + integration | `pnpm test` | Pass — 24 files, 391 tests |
| Build | `pnpm build` | Pass (standalone output, no database needed) |
| Content | `pnpm content:lint` (`--strict`) | Pass — 67 pages, 0 failures |
| E2E | `pnpm e2e` (Playwright, mock providers) | Pass — 20 tests across the 10 flows |
| Performance | `pnpm perf` | Pass — home 2.24 s, industry 1.88 s, guide 1.80 s LCP; CLS 0; 174 KB JS |
| Accessibility | axe, in the E2E suite | No serious or critical violations on home, pricing, checker, checkout |

### Unit coverage of the items spec 15.2 lists
crypto · cost math · entitlements matrix · webhook handlers (Razorpay signature,
dedupe, retry) · safeFetch (SSRF, redirects, robots) · JSON-LD builders and the
shape checker · sitemap, robots and llms.txt output · the data gate · the
content-lint wrapper · delivery-check calculations · checklist periods and
auto-checks · lead scoring · TOTP · key-rotation fingerprints.

### E2E flows (tests/e2e)
1. `free-check.spec.ts` — home → checker → report → email unlock → PDF.
2. `tools.spec.ts` — all five free tools return a result; tool pages stay indexable.
3. `subscribe.spec.ts` — Starter checkout in GBP → webhook → workspace → Starter-only features.
4. `subscribe.spec.ts` — upgrade to Pro; the Pro-only feature unlocks.
5. `subscribe.spec.ts` — payment failed → dunning banner → recovered.
6. `subscribe.spec.ts` — cancel keeps access to the period end, then read-only.
7. `purchase.spec.ts` — Audit order paid → workspace, payment, no subscription.
8. `approve-publish.spec.ts` — draft → team approve → client approve → published.
9. `admin-growth.spec.ts` — admin changes a plan price; the pricing page follows the database.
10. `admin-growth.spec.ts` — admin saves a provider key (stored encrypted), Today/SEO/checklist/calendar load, brief + AI draft produce a NEEDS_REVIEW page.

Run them with a database and the worker available: `pnpm build && pnpm e2e`.
Playwright starts both the app and the worker; the worker announces itself on
`WORKER_HEALTH_PORT` (3312 in the suite), so make sure no earlier `pnpm worker`
is still running — a stale one picks jobs off the same queue and fails them.

## 2. Integrations

Every key is entered in `/admin/integrations` and stored AES-256-GCM encrypted.
None of them has been tested against a live account in this repository.

| Provider | Used for | Status |
|---|---|---|
| OpenRouter | scan parsing, content drafts | Mock — needs a real key |
| Perplexity | Perplexity answers | Mock — needs a real key |
| DataForSEO | Google AI Overviews, SERP data | Mock — needs login + password |
| Anthropic (optional) | alternative content model | Not set |
| Razorpay International | payments, subscriptions, refunds | Mock — needs live keys + webhook |
| Stripe (optional) | second gateway, off by default | Not set |
| Resend | transactional email | Mock — needs a verified domain |
| Gmail SMTP | email fallback | Not set |
| Google OAuth | sign-in, Search Console access | Not set |
| Google Search Console | indexation, queries | Not connected |
| Bing Webmaster | indexation | Not connected |
| IndexNow | instant indexing pings | Key generated on first use |
| GA4 | analytics, server-side events | Not set (consent-gated) |
| PostHog | product analytics | Not set (consent-gated) |
| Sentry | error tracking | Not set |
| Cloudflare Turnstile | bot protection on the free check | Not set |
| PageSpeed Insights | weekly performance | Not set |
| WordPress plugin / Shopify app | publishing | Built; needs a real site to connect |

## 3. Content

67 pages, all passing `content-lint --strict` (score ≥ 85, no errors):

| Type | Pages | Lowest score | Average words |
|---|---|---|---|
| HOME | 1 | 100 | 897 |
| CORE | 5 | 94 | 467 |
| SERVICE | 3 | 97 | 916 |
| TOOL | 5 | 97 | 628 |
| INDUSTRY | 12 | 94 | 1,116 |
| COUNTRY | 4 | 94 | 910 |
| CITY | 10 | 94 | 520 |
| GUIDE | 10 | 94 | 1,418 |
| ALTERNATIVE | 4 | 97 | 913 |
| REPORT | 1 | 97 | 613 |
| HUB | 6 | 100 | 154 |
| LEGAL | 6 | 100 | 530 |

Status in the database after `pnpm content:sync`: 47 published and indexable,
10 city pages `NOINDEX_DATA_PENDING` (they publish themselves once the data gate
passes: 20 results, 60 days, 5 distinct businesses), 4 alternatives
`NEEDS_REVIEW` (every competitor fact carries a `[VERIFY: … | source: … |
checked: pending]` marker), 1 report published but noindex until it has enough
scans behind it.

## 4. Known limitations

- **Legal pages are templates.** Privacy, terms, refund, delivery, cookie and
  disclaimer were written by engineers and need a lawyer for your jurisdiction.
  The Launch tab has a manual tick for this.
- **Alternatives pages are unpublished** until someone checks each competitor
  fact and sets `humanReviewed`.
- **About and contact** use the legal name, address and booking URL from
  Settings. Fill those in before launch or the pages read awkwardly.
- **Search Console, Bing, GA4 and PageSpeed** show empty states until connected;
  the SEO score treats indexation and performance as unknown (0.5) until then.
- **Media library and S3 uploads** from spec 14.5 are not built. Images are
  referenced by URL; there is no upload endpoint, so the upload rules in spec
  15.1 do not apply yet.
- **Coupons** exist in the data model but have no admin screen.
- **`pnpm perf`** measures LCP, CLS and JS weight with Playwright. It runs
  Lighthouse too if the optional `lighthouse` package is installed; it is not a
  dependency, so the default run is the budget check only.
- **Backups** rely on Railway. The daily `pg_dump` to S3 in spec 15.1 is not
  implemented; the Launch tab tracks it as a manual item.
- **Two-factor enforcement is off by default.** Turn it on in Security once
  every admin has enrolled, or the next sign-in will send them to setup.
- **The worker must run** for free checks, audits, publishing, nurture and the
  nightly SEO jobs. Deploy it as its own Railway service
  (`node dist/worker.mjs`).

## 5. Going live, in order

1. **Deploy on Railway.** Two services from this repo: web (the image CMD runs
   `prisma migrate deploy`, the seed, `content:sync`, then `node server.js`) and
   worker (`node dist/worker.mjs`). Set `DATABASE_URL`, `APP_URL`,
   `AUTH_SECRET`, `ENCRYPTION_KEY` (32 random bytes, base64) and `AI_MOCK=1` for
   the first boot.
2. **Connect the domain** to the web service, then set `APP_URL` to
   `https://brandstudio360.com` and the same domain in `/admin/settings`.
3. **Set `AI_MOCK=0`** once the keys below are in.
4. **Add keys in `/admin/integrations`** and press Test on each: OpenRouter,
   Perplexity, DataForSEO, Razorpay, Resend, Turnstile. The Launch tab turns
   green as each one connects.
5. **Razorpay live:** add live keys, set the webhook to
   `https://brandstudio360.com/api/webhooks/razorpay`, copy the webhook secret into
   the integration, and choose the billing mode per currency.
6. **Make a live test payment of the smallest amount you can, then refund it.**
   The Launch tab checks that a webhook arrived and a refund exists.
7. **Verify GA4, Search Console and Bing**, submit `https://brandstudio360.com/sitemap.xml`,
   and confirm the IndexNow key file loads at `/<key>.txt`.
8. **Run seed scans** from the SEO tab so city and industry pages have data.
9. **Publish the city pages that passed the data gate** (the daily job does this
   on its own; the SEO tab shows which are still pending).
10. **Go live:** turn on 2FA enforcement, review the spend caps, and check the
    Today page each morning.

## 6. Day-one checks after launch

- `/api/health` returns 200 (point your uptime monitor at it). It is a pure
  liveness probe and never touches the database; `/api/health/db` is the
  readiness probe that reports the Postgres round-trip and 503s when it is down.
- A free check completes end to end on the live site.
- The Monday brief and the 08:00 daily digest arrive.
- `/admin/usage` shows real provider spend and the caps are sensible.
- `/admin/seo/audit` has no CRITICAL issues after the first nightly crawl.
