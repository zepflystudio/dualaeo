# Phases — one per session

| # | Build | Read these spec files | Done when |
|---|---|---|---|
| P0 | Scaffold: create-next-app, Tailwind, shadcn init (button, input, card, table, dialog, badge, tabs, dropdown-menu, sonner), ESLint, Prettier, Vitest, Playwright installed, pnpm scripts (`typecheck lint test build worker db:migrate db:seed`), `.env.example`, route groups `(marketing) (app) (team) (admin)` with placeholder pages | 01 | gates pass |
| P1 | Prisma schema (all models), migration, seed, Better Auth (magic link + Google) with roles, route guards, `withWorkspace()` + cross-tenant test, `lib/crypto.ts`, `getProviderConfig()`, `/admin/integrations` page with save + test buttons (mock) | 02, 03 | admin logs in, saves + tests a provider, tenant test passes |
| P2 | `lib/ai/call.ts`, ModelPrice, CostLog, SpendCap, cache layer, admin pages for prices + caps | 04 | unit tests for cost math + cap blocking |
| P3 | Engine adapters (OpenRouter, Perplexity Sonar, DataForSEO), prompt generator, parser, scorer, site audit, fix generator, pg-boss queues + cron + `worker.ts`, mock fixtures | 05, 09 (jobs table only) | mock weekly scan creates results, score, assets, tasks, cost rows |
| P4 | Marketing site + SEO pages + free-check flow, leads, public profiles, email gate, limits, Turnstile | 06, 10 (copy rules) | free check works end to end in mock mode |
| P5 | Stripe + Razorpay checkout, plans, idempotent webhooks, billing portal, dunning, audit purchase → full-audit job | 02 (payments part) | test-mode purchase creates subscription + workspace |
| P6 | Client dashboard + Team panel + task queue + asset state machine + timers | 07 | draft → team approve → client approve → published (mock WP) |
| P7 | Super Admin: overview, usage & cost, revenue, clients, leads, team, plans, engines, emails, webhooks, jobs, audit log, impersonation, CSV export | 08 | numbers reconcile with CostLog sums in a test |
| P8 | WordPress plugin (PHP), GSC + GBP OAuth + GBP posts, Shopify behind flag | 02 (integrations rows) | plugin zip builds; OAuth works against mocks |
| P9 | React Email templates + sending, Sentry, PostHog, rate limits (Postgres), security headers/CSP, sanitize AI HTML, Dockerfile, Railway config, README, `docs/LAUNCH_CHECKLIST.md`, 5 Playwright E2E flows | 09 (emails), 10 | all gates + E2E green, Lighthouse ≥ 90 on `/` |

E2E flows (P9): free check · buy audit · subscribe Growth · asset approve → publish · admin changes provider key and sees cost dashboard.

## Final report (after P9)
Print: what was built, gate + E2E results, how to run locally (`pnpm dev` + `pnpm worker`), and the top items from `docs/LAUNCH_CHECKLIST.md` the owner must do (real API keys in /admin/integrations, Stripe/Razorpay live mode, Resend domain, Railway deploy).
