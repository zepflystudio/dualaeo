## 1. Product (what we are building)

A **global**, service-hybrid AI SEO / AEO / GEO platform for **any business in any country and any industry** — IT and SaaS companies, doctors and clinics, dentists, law firms, CA/accounting firms, real estate, education, e-commerce, restaurants, agencies, local services. Industry is a data-driven list (`Industry` table), never hardcoded; it drives prompt templates, schema types and page content. It checks whether ChatGPT, Claude, Gemini, Perplexity and Google AI Overviews recommend a business for real buyer questions, shows who wins instead and why, generates fixes (schema, FAQ, llms.txt, AI-optimized pages, GBP posts), and publishes them after human review.

Delivery is ~80% automated, ~20% done by our internal team (review + off-site work).

**Global by design, sold outside India first:** every workspace has `country`, `language`, `currency`, `timezone`, optional `city/region`. Scans run with that locale. UI is English (US spelling) at launch; all strings go through `next-intl`. Launch markets live in the `Market` table (see spec 13): **US (primary), UK, Canada, Australia** enabled at launch; New Zealand, Ireland, UAE, Singapore = phase 2 (admin toggle). **India is not a launch market**: no INR prices, no India pages; Indian visitors see USD. Prices are stored per currency in `PlanPrice` (USD, GBP, CAD, AUD, EUR, AED at launch); checkout shows the visitor's currency by country with a switcher.

**Offer ladder** (USD shown; per-currency prices in `PlanPrice`; every feature and limit is a row in `PlanFeature`, editable in Super Admin — spec 13)
| Tier | Type | USD | Who it is for |
|---|---|---|---|
| Free AI Visibility Check | free | $0 | anyone — 3 buyer questions × 3 engines, score, competitors, site AI-readiness audit, fix plan locked (spec 12) |
| Starter | DIY subscription | $49/mo | small businesses that want tracking + fix suggestions and do the work themselves |
| Pro | DIY subscription | $149/mo | businesses/marketers who want weekly tracking, more questions, AI-drafted fixes |
| Full Audit | one-time | $297 | 50 prompts × 5 engines, competitor gap + cited sources, 90-day plan (PDF + dashboard) |
| Growth | done-for-you subscription | $997/mo | we do the work: weekly tracking, schema/FAQ/llms.txt, 4 content pieces/mo, GBP posts, monthly report, 1 location |
| Dominate | done-for-you subscription | $1,997/mo | Growth + off-site tasks, 3 locations, 8 content pieces/mo |

Annual billing = 2 months free (admin toggle per plan). The main business goal is **recurring subscriptions**: every public page pushes free check → email → Starter/Pro (self-serve) or Audit → Growth (done-for-you).

All limits (prompts, engines, frequency, content credits, locations) are **data in `PlanFeature`**, editable from Super Admin — never hardcoded.

**Out of scope (do not build):** Reddit/Quora/forum posting, storing client CMS admin passwords, mobile apps. Agency white-label: schema support only (`Workspace.parentId`), no UI.

---

## 2. Stack (fixed — do not debate or substitute)

- **Next.js 15** (App Router, Server Components, Server Actions), **TypeScript**, **pnpm**
- **Tailwind CSS + shadcn/ui**, `lucide-react` icons, `recharts` for charts
- **PostgreSQL + Prisma**
- **pg-boss** (Postgres-backed job queue) for all background jobs and cron schedules; a separate worker process `src/worker.ts`. **No Redis** — the whole system runs on Next.js + PostgreSQL only.
- **Better Auth** (email magic link + Google OAuth), with roles
- **Zod** validation, **Vitest** unit tests, **Playwright** for 5 critical E2E flows
- **Resend** for email (Gmail SMTP via Nodemailer as fallback), **React Email** templates
- **Razorpay (International)** payments — primary gateway; **Stripe** adapter optional behind an admin toggle (spec 13)
- **Sentry** (errors), **PostHog** (product analytics)
- Deploy target: **Railway** (web + worker + Postgres). Provide `railway.json`/`Procfile` and a Dockerfile.

Single Next.js app (no monorepo) unless a phase needs otherwise:
```
src/
  app/(marketing)/      public site
  app/(app)/app/        client dashboard   → /app
  app/(team)/team/      team panel         → /team
  app/(admin)/admin/    super admin        → /admin
  app/api/              webhooks, OAuth callbacks, cron endpoints, public API
  lib/                  db, auth, crypto, cost, settings, email, payments, entitlements, seo
  engines/              AI engine adapters
  jobs/                 pg-boss queues + processors
  emails/               React Email templates
  worker.ts
prisma/schema.prisma
content/              launch page content (markdown, seeded into DB)
scripts/content-lint.mjs  human-writing linter (already provided)
tests/  (unit, fixtures, e2e)
wordpress-plugin/       PHP plugin (Phase P8)
```

---
