# Progress (Claude updates this at the end of every phase — max 30 lines)

Brand: AEO Platform (placeholder) · Domain: example.com (placeholder)

## Done
- P0 scaffold: Next.js 15.5 App Router, TS strict, Tailwind v4 + shadcn/ui, ESLint/Prettier, Vitest, Playwright, pnpm scripts, route groups.
- P3 scan engine: adapters (openrouter/perplexity/dataforseo) + deterministic mocks, prompt generator, parser, scorer, site audit, fix generator, asset state machine, pg-boss queues + cron + worker.
- P2 cost meter: `lib/ai/call.ts` (single door: cache → caps → call/mock → price → CostLog), shared response cache, spend caps, /admin/prices + /admin/caps.
- P1 data + auth: full Prisma schema (30 models) + `init` migration + seed; Better Auth (magic link + optional Google) with roles; route guards; `withWorkspace()`; `lib/crypto.ts`; `getProviderConfig()`; /admin/integrations with save + test.

## Key files & interfaces
- `src/lib/db.ts` → lazy `prisma` proxy (Prisma 7 + `@prisma/adapter-pg`). Client generated to `src/generated/prisma` (gitignored); row types are `XxxModel`.
- `src/lib/env.ts` → `env() requireEnv() appUrl() isAiMock() isProduction() resetEnvCache()`.
- `src/lib/crypto.ts` → `encrypt/decrypt`, `encryptJson/decryptJson`, `maskSecret`, `randomToken`, `safeEqual` (AES-256-GCM, `v1:` prefix).
- `src/lib/settings.ts` → `getProviderConfig/setProviderConfig` (60s per-process cache, env fallback per field), `recordProviderTest`, `getSetting/setSetting`, `SETTING_KEYS`.
- `src/lib/providers/registry.ts` → 14 providers (fields/envKey/dashboardUrl); `providers/test-connection.ts` → `testProviderConnection()` (mock-aware).
- `src/lib/auth.ts` → `getAuth()` (rebuilds every 60s so DB-stored Google creds apply), `invalidateAuth()`. `src/lib/session.ts` → `getSessionUser/requireUser/requireRole/defaultHomeFor`.
- `src/lib/workspace.ts` → `withWorkspace()`, `resolveWorkspaceAccess()`, `listAccessibleWorkspaces()`, `ForbiddenError/NotFoundError/UnauthorizedError`.
- `src/lib/ai/call.ts` → `callAi({provider,model,kind,attribution,cacheKey,cacheTtlSeconds,execute,mock,requiredFields})` → `{payload,usage,costUsd,cached,mocked,violations}`; `ProviderNotConfigured`.
- `src/lib/ai/cache.ts` → `buildScanCacheKey` (sha256 engine+prompt+locale+isoWeek), `buildFreeCheckCacheKey` (per domain, 30d), `readCache/writeCache/purgeExpiredCache`, `isoWeek`, `normalizePrompt`, `WEEK_TTL_SECONDS`/`FREE_CHECK_TTL_SECONDS`. Model: `AiCache`.
- `src/lib/cost/pricing.ts` → `computeCost`, `getModelPricing`, `roundUsd`, `formatUsd`, `ZERO_PRICING`, `clearPricingCache`. Unpriced model ⇒ $0, never a hardcoded guess.
- `src/lib/cost/spend-caps.ts` → `assertWithinSpendCaps`, `evaluateSpendCaps`, `SpendCapExceeded`, `startOfUtcDay/Month`. BLOCK throws, ALERT notifies admins.
- `src/engines/` → `getAdapter(provider).query(engine, {prompt,locale}, ctx)` → `{text,citations,usage,costUsd,cached}`; `mockAnswer()` is deterministic per engine+prompt+domain.
- `src/lib/scan/run.ts::runScan({target,jobId,fetchImpl,scanRunId})` — the one entry point for FREE/AUDIT/WEEKLY. Re-running a `scanRunId` is idempotent.
- `src/lib/scan/` → `parser.ts` (`parseAnswer`/`parseDeterministic`, LLM only when unsure), `scorer.ts` (`resultScore`/`visibilityScore`/`scoreByEngine`/`scoreBand`), `prompts.ts` (`renderTemplates`/`generateBuyerPrompts`/`ensureWorkspacePrompts`), `site-audit.ts` (`auditSite`, no AI, `fetchImpl` injectable).
- `src/lib/assets/transition.ts::transitionAsset()` — the ONLY writer of `Asset.status`; `ALLOWED_TRANSITIONS` + per-role rules. `assets/generate.ts::generateAssetsForScan()` → plan + DRAFT assets + REVIEW tasks, capped by plan contentCredits. `assets/publish.ts::publishAsset()` (mock transport now, WP/GBP in P8).
- `src/jobs/` → `queues.ts` (12 queues + 5 cron), `boss.ts` (`getBoss`/`enqueue`/`stopBoss`), `processors.ts`, `runtime.ts::startWorker()`. `src/lib/concurrency.ts` → `pLimit`/`withRetry`/`withTimeout`.
- `src/lib/reports/monday-brief.ts`, `reports/monthly.ts`, `integrations/health.ts`, `payments/dunning.ts` — working versions; React Email + real gateways land in P5/P9.
- `src/lib/email.ts` → `sendEmail()` (Resend → Gmail SMTP → console) + `EmailLog`; `src/lib/audit.ts` → `writeAuditLog/redactedDiff/requestIp`.
- `src/middleware.ts` optimistic cookie gate; real role checks in `(app|team|admin)` layouts. `src/components/layout/app-shell.tsx` → `AppShell`, `PageHeader`.
- Local DB: `docker-compose.yml` → `aeo_pg` on port 55432; DATABASE_URL in `.env`.
- Tests: `tests/helpers/db.ts::describeDb` (skips when no DATABASE_URL); crypto, settings, cross-tenant isolation.

## Deviations from spec
- Prisma 7 requires a driver adapter + `prisma.config.ts`; datasource URL lives there, not in `schema.prisma`.
- shadcn CLI v4 uses `@base-ui/react` + `cn` + `shadcn` packages instead of Radix.
- Platform-wide `SpendCap` rows (workspaceId null) are matched with findFirst — Postgres treats NULLs as distinct in the compound unique.
- `next.config.ts` sets `eslint.ignoreDuringBuilds` because `pnpm lint` is its own gate step.
