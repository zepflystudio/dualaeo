# Progress (Claude updates this at the end of every phase — max 30 lines)

Brand: AEO Platform (placeholder) · Domain: example.com (placeholder)

## Done
- P0 scaffold · P1 data+auth · P2 cost meter · P3 scan engine · P4 marketing + free check · P5 payments · P6 client + team panels · P7 super admin · P8 integrations · P9 launch hardening. **All phases complete.**

## Key files & interfaces
- DB: Prisma 7 needs a driver adapter + `prisma.config.ts`; client generated to `src/generated/prisma` (gitignored), row types are `XxxModel`. Local DB: `docker compose up postgres` → `aeo_pg` on 55432.
- `lib/db.ts` lazy `prisma` proxy · `lib/env.ts` `env/requireEnv/appUrl/isAiMock/isProduction` · `lib/crypto.ts` AES-256-GCM `encrypt/decrypt/encryptJson/decryptJson/maskSecret/randomToken/safeEqual`.
- `lib/settings.ts` `getProviderConfig/setProviderConfig` (60s cache, per-field env fallback), `getSetting/setSetting`, `SETTING_KEYS`. `lib/providers/registry.ts` 14 providers; `providers/test-connection.ts` mock-aware.
- `lib/auth.ts::getAuth()` (rebuilt every 60s so DB Google creds apply) · `lib/session.ts` `getSessionUser/requireUser/requireRole` · `middleware.ts` optimistic cookie gate, real role checks in layouts.
- `lib/workspace.ts` `withWorkspace/resolveWorkspaceAccess/listAccessibleWorkspaces` + `Forbidden/NotFound/UnauthorizedError` — the only door to tenant data.
- `lib/ai/call.ts::callAi({provider,model,kind,attribution,cacheKey,cacheTtlSeconds,execute,mock,requiredFields})` — cache → caps → call/mock → price → CostLog. Nothing else may call a provider.
- `lib/ai/cache.ts` `buildScanCacheKey` (engine+prompt+locale+isoWeek) / `buildFreeCheckCacheKey` (per domain, 30d) · `lib/cost/pricing.ts` `computeCost/getModelPricing/roundUsd/formatUsd` (unpriced ⇒ $0) · `lib/cost/spend-caps.ts` `assertWithinSpendCaps` (BLOCK throws `SpendCapExceeded`, ALERT notifies).
- `engines/` `getAdapter(provider).query(engine, {prompt,locale}, ctx)`; `mockAnswer()` deterministic per engine+prompt+domain.
- `lib/scan/run.ts::runScan({target,jobId,fetchImpl,scanRunId})` for FREE/AUDIT/WEEKLY, idempotent per scanRunId. `scan/parser.ts` (LLM only when unsure), `scan/scorer.ts` (`visibilityScore/scoreByEngine/scoreBand`), `scan/prompts.ts`, `scan/site-audit.ts::auditSite` (no AI, injectable `fetchImpl`).
- `lib/assets/transition.ts::transitionAsset()` — the ONLY writer of `Asset.status`. `assets/generate.ts::generateAssetsForScan()` → plan + DRAFT assets + REVIEW tasks within plan contentCredits. `assets/publish.ts::publishAsset()` (mock transport; WP/GBP in P8).
- `jobs/` `queues.ts` (12 queues, 5 cron), `boss.ts` `getBoss/enqueue/stopBoss`, `processors.ts`, `runtime.ts::startWorker()` ← `src/worker.ts`. `lib/concurrency.ts` `pLimit/withRetry/withTimeout`.
- `lib/email.ts::sendEmail` (Resend → Gmail SMTP → console) + EmailLog · `lib/audit.ts::writeAuditLog/redactedDiff` · `lib/reports/monday-brief.ts`, `reports/monthly.ts`, `integrations/health.ts`, `payments/dunning.ts` (working, extended in P5/P9).
- Marketing: `content/marketing.ts` (BRAND/FAQS/OFFER_LADDER/VERTICALS/ALTERNATIVES/CATEGORIES/US_STATES/SAMPLE_REPORT), `content/legal.ts`, `content/blog.ts`. Components in `components/marketing/` (site-chrome, pieces, free-check-form, vertical-page, legal-page). MDX posts live in `app/(marketing)/blog/(post)/<slug>/page.mdx`.
- Free check: `lib/free-check/limits.ts` (disposable email, 1/domain/30d, 3/email lifetime, 5/IP/hour, cap→waitlist), `free-check/start.ts::startFreeCheck`, `free-check/report.ts` (`getFreeCheckStatus`/`buildFreeCheckReport`/`buildLockedPlan`/`isUnlocked`). Free tier limits come from the `free` Plan row via `scan/run.ts::freeCheckPlan()`.
- `lib/rate-limit.ts::consumeRateLimit` (Postgres fixed window) · `lib/turnstile.ts` · `lib/pdf/report.ts::renderReportPdf` (block language, reused by audit + monthly).
- Routes: `/check/[leadId]` (noindex teaser → email gate → plan), `/api/check/[leadId]/status`, `/api/check/[leadId]/report.pdf` (403 until unlocked), `/b/[slug]` profiles (noindex unless `indexable`), `robots.ts`, `sitemap.ts`, `llms.txt`, `opengraph-image.tsx`.
- Base UI buttons take `render={<Link/>}`, not `asChild`.
- Payments: `lib/payments/gateways.ts` (`resolveGateway`/`defaultGatewayFor`, routing from `SETTING_KEYS.defaultGatewayByCurrency`), `checkout.ts::startCheckout` (+ `billingPortalUrl`), `provision.ts::provisionPurchase` (idempotent on provider+paymentId; creates user+workspace+membership+subscription, queues full-audit or weekly scan), `webhooks.ts` (`claimWebhookEvent` dedupe, `handleSuccessfulPayment/handleFailedPayment/updateSubscriptionStatus/handleRefund/recordInvoice`), `stripe.ts`, `razorpay.ts` (REST + HMAC).
- Routes: `/checkout?plan=&lead=`, `/checkout/success`, `/api/webhooks/stripe`, `/api/webhooks/razorpay`, `/app/billing` (portal link + cancel at period end).
- With no gateway connected outside production, `startCheckout` simulates the purchase end to end (`Payment.meta.simulated`); production refuses instead.
- Client app is workspace-scoped: `/app` picks or redirects, then `/app/[workspaceId]/{,questions,competitors,fixes,approvals,reports,connections,billing,settings}`. Read models in `lib/dashboard/queries.ts` (`getDashboardOverview/getQuestionBreakdown/getCompetitorBreakdown/getFixTimeline`, `ASSET_TYPE_LABEL`, `autoApproveUnlocked`) — never expose costs, tasks or notes.
- Team panel `/team{,/clients,/clients/[id],/review/[assetId],/offsite,/issues,/templates}`. `lib/team/task-types.ts` is the client-safe half (types, `readChecklist`, `formatDuration`, `serializeTasks`); `lib/team/tasks.ts` adds `listQueue`/`assertTeamAccess`. `lib/team/diff.ts::diffLines` powers the review diff. Templates in `content/team-templates.ts`.
- Task timer: `Task.timerStartedAt` + start/stop actions; starting one stops the person's others. `WorkspaceNote` holds internal client notes.
- `Workspace.autoApprove` (unlocks 90 days after signup) makes team approval publish directly. `lib/assets/regenerate.ts` redrafts an asset; `lib/assets/faq.ts` holds the FAQ writer.
- Admin: `lib/admin/metrics.ts` is the single source for every admin number (`getRevenueSummary/getTotalCost/getCostBy{Day,Provider,Model,Kind,User}/getWorkspaceEconomics/getFunnel/getAlerts/getClientRows/getTeamStats`, `teamHourlyRate`, `COST_RATIO_FLAG`). `lib/admin/csv.ts::toCsv` guards formula injection; exports at `/api/admin/export/[dataset]`.
- Admin pages: overview, usage, revenue, clients, leads, team, plans, engines, prices, caps, emails, webhooks, jobs, audit, integrations. Ops actions live in `admin/ops-actions.ts`.
- Impersonation: HMAC-signed cookie ticket (`lib/admin/impersonation.ts`), consumed in `getSessionUser()` only for a SUPER_ADMIN, 1-hour expiry, banner + audit log. `getActingAdmin()` returns the real user.
- Queue pause is a setting the worker honours (`jobs/pause.ts`) — pg-boss 12 has no native pause. Webhook replay via `lib/payments/replay.ts`. Email previews in `lib/email-templates.ts`.
- WordPress plugin in `wordpress-plugin/aeo-platform/` (PHP, signed REST endpoints, JSON-LD + FAQ + llms.txt + pages + meta). `pnpm plugin:build` → `wordpress-plugin/dist/*.zip`, served by `/api/plugin/download`.
- `lib/integrations/wordpress.ts` `signRequest` (HMAC over `timestamp.nonce.body`, 5-min window, single-use nonce) / `saveWordPressCredentials` / `publishToWordPress` / `verifyPublishedUrl`.
- `lib/integrations/google.ts` signed OAuth state, token storage (encrypted), `getFreshAccessToken`; `gbp.ts` posts + location picker; `gsc.ts` top queries. Routes `/api/integrations/google/{start,callback}`. With no Google creds (or AI_MOCK=1) `start` connects a clearly-marked simulated account.
- `publishAsset` now routes CONNECTED workspaces to the real transport; unconnected ones fail loudly outside mock mode. Client pages at `/app/[id]/connections/[kind]`; Shopify 404s until `features.shopifyEnabled`.
- Email: `emails/templates.tsx` (React Email, 16 templates) → `lib/email/render.tsx::renderEmail` → `lib/email/send.ts::sendTemplate`. Non-transactional mail (monday-brief, monthly-report) carries a signed unsubscribe link and is suppressed for opted-out users; `/unsubscribe` verifies the HMAC. Previews at /admin/emails render the real template via `lib/email/preview.ts`.
- Security: nonce CSP + `strict-dynamic` in `middleware.ts` (Node runtime — the edge runtime cannot bundle Prisma); static headers in `next.config.ts`. `lib/sanitize.ts` cleans AI HTML before preview and before publishing. `lib/guard.ts` throttles free check, unlock, contact, checkout and sign-in.
- Observability: `lib/observability.ts` reads Sentry/PostHog from the DB. Server Sentry is initialised by `lib/sentry-server.ts::ensureServerSentry()` from the root layout — **never from `instrumentation.ts`**, which Next compiles for the edge runtime where `pg` cannot resolve `fs`. `instrumentation.ts` only holds `onRequestError`. `serverExternalPackages` keeps pg + Sentry's OTel hooks out of the bundler.
- Deploy: `Dockerfile` (standalone, gated on `NEXT_OUTPUT`), `railway.json`, `Procfile`, `/api/health`. `README.md` and `docs/LAUNCH_CHECKLIST.md` written.
- E2E: 5 Playwright flows. `tests/e2e/db.ts` uses raw `pg` — Playwright transpiles to CJS and the Prisma 7 client is ESM.
- Monthly PDF at `/api/workspaces/[workspaceId]/report.pdf?month=YYYY-MM` (tenant-checked).
- UI: `components/layout/app-shell.tsx` `AppShell`/`PageHeader`. Admin: /admin, /admin/prices, /admin/caps, /admin/integrations.
- Tests: `tests/helpers/db.ts::describeDb` skips when DATABASE_URL is unset. 164 tests. `fileParallelism: false` — DB suites share one Postgres and would race on aggregates.
- Client components must not import modules that reach `lib/db` — that is what `task-types.ts` exists for.

## Deviations from spec
- Prisma 7 datasource URL lives in `prisma.config.ts`, not `schema.prisma`.
- shadcn CLI v4 uses `@base-ui/react` + `cn` + `shadcn` packages instead of Radix.
- Platform-wide `SpendCap` rows (workspaceId null) are matched with findFirst — Postgres treats NULLs as distinct in the compound unique.
- `next.config.ts` sets `eslint.ignoreDuringBuilds` because `pnpm lint` is its own gate step.
- Simulated checkout is gated on `AI_MOCK`, not `NODE_ENV`, so a production build can never take a fake payment once `AI_MOCK=0`.
- Server-side Sentry reads its DSN from the DB at boot; middleware runs on the Node runtime so that import graph is legal.
- `p-limit` is a 20-line local helper in `lib/concurrency.ts` rather than a dependency.
