# Progress (max 30 lines)

Brand: RankInAISEO · Domain: rankinaiseo.com

## Done
- P0–P9 (V1). Deploy: HOSTNAME=0.0.0.0; `pnpm build:worker` bundles `dist/worker.mjs` + `dist/seed.mjs` (esbuild); image CMD = migrate → seed (prod fills gaps only) → serve; `railway.worker.json`.
- P10: Market/MarketCity/Industry/Feature/PlanFeature/PlanPrice/WorkspaceOverride/UsageCounter/SiteSetting (backfilling migration); `prisma/catalog.ts` (6 plans, 54 prices, 9 markets, 47 industries); next-intl (en).
- P11: provider layer (Razorpay default, Stripe optional, mock), NormalizedEvent billing, checkout sessions, invoices, plan change/cancel/refund, payment-link billing, audit credit, delivery monitor, Plans & Features editor, DB pricing.
- P12: free-check recipe from `AppSetting.freeCheck` (`lib/free-check/settings.ts`: on/off, promptCount 3, engines, cacheTtlDays 7; kill switch also via SiteSetting.flags.freeCheck), shared cache key (engine+prompt+country+city+language), no LLM parsing (`ScanResult.unclear`, `cached`), waitlist released next day by `free-check-waitlist` job + emailed report; `lib/fetch/safeFetch.ts` (`safeFetchText/safeFetch`, pinned DNS, private-range block per hop, 10 s, 2 MB decoded, robots, 24 h cache); `lib/html.ts` (node-html-parser); 5 tools (`lib/tools/{registry,checks,aio}.ts`, `components/tools/{tool-widget,tool-page}.tsx`, `/tools/*`, `/api/tools/llms-txt`), email-me → Lead `tool:<key>`; no-JS inline checker (`submitFreeCheckForm` + flash cookie); report upsell (`components/pricing/report-upsell.tsx`); TOOLS_DAILY cap + CostKind TOOL; SEO provider rows (ga4, gsc, bing, indexnow, verification, pagespeed).

## Key files & interfaces
- `lib/entitlements.ts` `getEntitlements/can/limit/text/assertCan/usage/consume/release`, pure `allows/limitOf/textOf`, `planGrants/snapshotForPlan`; errors `FeatureNotIncluded|LimitReached`. Snapshot → plan → free; overrides replace; CANCELLED → free.
- `lib/plans.ts` (DB: `resolvePlanPrice`, `planFeatureLabels`) + `lib/plan-format.ts` (client-safe `featureLabel/formatMoney/intervalSuffix`). `lib/pricing.ts` `loadPricing/loadComparison` + cached `getPricing/getComparison` (tag `pricing`). `components/pricing/{plan-cards,pricing-section}.tsx`.
- `lib/markets.ts` currency detection (`visitorCurrency`, cookie via `/api/currency?c=&next=`). `lib/business.ts` `BusinessSubject/placeLabel/locationLine`. `lib/site-settings.ts`.
- Payments: `provider.ts` (interface, `NormalizedEvent`, `CheckoutPayload`), adapters `razorpay.ts`/`stripe.ts`/`mock.ts`, `providers.ts` (`adapterFor`, `handleWebhookRequest`: 401 bad sig, WebhookEvent dedupe, `failed:` errors retryable), `events.ts::applyEvent` (the only billing state machine), `checkout.ts` (`beginCheckout` → CheckoutSession + gateway sub/order; mock completes instantly; `confirmCheckout`; `ensureProviderPlan`), `provision.ts` (`provisionPurchase/ensureAccount/recordPayment`), `invoices.ts` (INV-YYYY-YY-NNNN per Apr–Mar FY, PDF), `manage.ts` (`changePlan` up=now/down=cycle_end, `cancelAtPeriodEnd`, `refundPayment`, `applyPlanToSubscribers`, `syncPlanPrices`, `migrateSubscribers`), `lifecycle.ts` (expiry, renewal links, abandoned checkout).
- Routes: `/checkout/[planSlug]?currency=&interval=`, `/api/checkout/verify`, `/checkout/success?session=` (auto-refresh), `/api/invoices/[id]/pdf`, `/api/webhooks/{razorpay,stripe}`.
- `lib/delivery/check.ts` pure `assess*` + `runDeliveryCheck` (DeliveryCheck rows, URGENT/HIGH tasks). Jobs: delivery-check, subscription-expiry, payment-links, abandoned-checkout.
- Admin: `/admin/plans` (matrix editor + preview + scope, prices, sync, migrate, reorder, add plan/feature via `catalog-actions.ts`), `/admin/delivery`, refunds on `/admin/revenue`. `lib/admin/metrics.ts::toUsd` converts MRR via plan price lists.
- Gates on the server: WP connect/publish, GBP, team seats, monthly/audit PDF, Monday brief, monthly report, competitors, on-demand rescans (`/app/[id]` action).
- Scan: `scan/prompts.ts` `templatesFor + renderTemplates` ({industry} {place}); `scan/run.ts` `engineKeysForLimit`, `freeCheckPlan`. Assets consume `ai_fix_drafts|content_pieces|gbp_posts`.
- Tests: `tests/helpers/{db,plans}.ts`, fixtures `tests/fixtures/razorpay.ts`; testTimeout 30s, fileParallelism false. Client components import DB modules type-only.

## Deviations
- Prisma 7 URL in `prisma.config.ts` (tolerates missing URL). `Plan.key` = spec slug. `Feature.metered` marks per-period limits.
- Audit credit = automatic partial refund of the audit payment when a done-for-you plan starts within 30 days (Razorpay subscriptions take no negative add-ons).
- Stripe uses hosted Checkout (redirect); its subscription id arrives by webhook, keyed via `notes.checkoutSessionId`. DataForSEO uses country-level locations.
- Simulated checkout gated on AI_MOCK. `eslint.ignoreDuringBuilds` (lint is its own gate).
