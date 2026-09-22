# Progress (max 30 lines)

Brand: RankInAISEO · Domain: rankinaiseo.com

## Done
- P0–P9 (V1: scaffold, data+auth, cost meter, scan engine, marketing+free check, payments, client/team panels, super admin, integrations, launch hardening). Deploy fix: HOSTNAME=0.0.0.0, worker bundled to `dist/worker.mjs` (`pnpm build:worker`, esbuild), build needs no DATABASE_URL, `railway.worker.json`.
- P10 V2 foundation: Market/MarketCity/Industry/Feature/PlanFeature/PlanPrice/WorkspaceOverride/UsageCounter/SiteSetting; migration `20260922090000_v2_foundation` backfills category→Industry, state→region, Plan columns→PlanPrice/PlanFeature before dropping them; 6 plans, 54 prices, 9 markets, 47 industries in `prisma/catalog.ts`; next-intl (en).

## Key files & interfaces
- `lib/db.ts` lazy prisma · `lib/env.ts` · `lib/crypto.ts` · `lib/settings.ts` (`getSetting(key, fallback)`, `SETTING_KEYS.freeCheckEngines`) · `lib/site-settings.ts` `getSiteSettings/updateSiteSettings/canonicalUrl`.
- `lib/entitlements.ts`: `getEntitlements` (React-cached) · `can/limit/text/assertCan/usage/consume/release` · pure `allows/limitOf/textOf` · `planGrants/snapshotForPlan` · errors `EntitlementError > FeatureNotIncluded | LimitReached`. Snapshot → plan → free; overrides replace; CANCELLED → free. `consume` is one atomic SQL upsert; period = subscription periodStart or UTC month.
- `lib/plans.ts` `intervalFor/resolvePlanPrice (USD fallback)/formatMoney/featureLabel/planFeatureLabels`. `lib/markets.ts` `countryFromHeaders/currencyForCountry/resolveCurrency/visitorCurrency`, cookie `currency`, 6 currencies.
- `lib/business.ts` `BusinessSubject`, `placeLabel` (city if local else country), `locationLine`, `localeOf`, `subjectFromWorkspace/Lead`. `lib/business-options.ts` industry/country pickers. `lib/workspace.ts` `Workspace` type includes `industry`.
- Scan: `scan/prompts.ts` `templatesFor(industry)` + `renderTemplates(templates, subject)` ({industry} {place} {city} {region} {country}); `scan/run.ts` limits from entitlements, `engineKeysForLimit` (first N enabled), `freeCheckPlan` (free plan + setting engine order).
- Assets: `generate.ts` `featureForAsset` (PAGE→content_pieces, GBP_POST→gbp_posts local only, else ai_fix_drafts), consume per draft; drafts carry `[Reviewer: …]` placeholders instead of invented facts.
- Payments (P5, migrated): `gateways.ts` Razorpay default for all currencies, Stripe needs `SiteSetting.flags.stripe`; `checkout.ts` uses PlanPrice; `provision.ts` writes `interval` + `entitlementSnapshot`; `toPaymentProvider('MOCK')='MOCK'`.
- Jobs: `jobs/` queues, `runtime.ts::startWorker` ← `src/worker.ts`; weekly dispatch filters by `scan_frequency` entitlement.
- Admin: `lib/admin/metrics.ts` single source for numbers; `/admin/plans` is a read-only matrix until P11's editor.
- Email `lib/email/*` React Email; security CSP nonce in `middleware.ts` (root layout reads headers → every page is dynamic, build never hits DB).
- Tests: `tests/helpers/db.ts::describeDb`, `tests/helpers/plans.ts::createTestPlan/testIndustry`; vitest testTimeout 30s, fileParallelism false. E2E `tests/e2e/db.ts` raw pg.
- Base UI buttons take `render={<Link/>}`. Client components never import modules reaching `lib/db` (type-only imports are fine).

## Deviations
- Prisma 7: URL in `prisma.config.ts` (tolerates missing URL); client in `src/generated/prisma`.
- `Plan.key` is the spec's `slug`. `Feature.metered` marks per-period LIMIT features. Seed resets catalogue outside production only (`--reset-catalog`, `--demo` for prod).
- MRR sums subscription amounts without FX conversion (P11 revisits). DataForSEO uses country-level location names.
- Simulated checkout gated on AI_MOCK. `eslint.ignoreDuringBuilds` (lint is its own gate).
