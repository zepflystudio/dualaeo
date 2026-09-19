## 1. Product (what we are building)

A service-hybrid AEO platform for **US local home-service businesses** (roofing, HVAC, plumbing first). It checks whether ChatGPT, Claude, Gemini, Perplexity and Google AI Overviews recommend a business for real buyer questions, shows who wins instead and why, generates fixes (schema, FAQ, llms.txt, AI-optimized pages, GBP posts), and publishes them after human review.

Delivery is ~80% automated, ~20% done by our internal team (review + off-site work).

**Offer ladder**
| Tier | Price | Includes |
|---|---|---|
| Free AI Visibility Check | $0 | 5 prompts × 3 engines, score, competitor names, on-site AI-readiness audit, fix plan locked |
| Full Audit | $297 one-time | 50 prompts × 5 engines, competitor gap + cited sources, 90-day plan (PDF + dashboard) |
| Growth | $997/mo | Weekly tracking, Monday brief email, schema/FAQ/llms.txt done-for-you, 4 content pieces/mo, GBP posts, monthly report, 1 location |
| Dominate | $1,997/mo | Growth + off-site tasks (listings, citation outreach), 3 locations, 8 content pieces/mo |

All limits (prompts, engines, frequency, content credits, locations) are **data in the `Plan` table**, editable from Super Admin — never hardcoded.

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
- **Stripe** + **Razorpay (International)** payments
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
  lib/                  db, auth, crypto, cost, settings, email, payments
  engines/              AI engine adapters
  jobs/                 pg-boss queues + processors
  emails/               React Email templates
  worker.ts
prisma/schema.prisma
tests/  (unit, fixtures, e2e)
wordpress-plugin/       PHP plugin (Phase P8)
```

---
