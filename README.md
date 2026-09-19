# AEO Platform

A service-hybrid AEO platform for US local home-service businesses (roofing, HVAC, plumbing).
It checks whether ChatGPT, Claude, Gemini, Perplexity and Google AI Overviews recommend a
business for real buyer questions, shows who wins instead and why, generates the fixes
(schema, FAQ, llms.txt, pages, GBP posts), and publishes them after a human review.

Roughly 80% of the delivery is software; the other 20% is a person checking what is about to
go on a client's website.

---

## Running it locally

**You need:** Node 22+, pnpm 11+, and Docker (for Postgres).

Run each command on its own line. Windows PowerShell 5.1 does not support `&&`.

```bash
# 1. Database
docker compose up -d postgres

# 2. Environment — the only five variables that live in env
cp .env.example .env
#   DATABASE_URL=postgresql://aeo:aeo@localhost:55432/aeo
#   APP_URL=http://localhost:3000
#   AUTH_SECRET=<32 random bytes, base64>
#   ENCRYPTION_KEY=<32 random bytes, base64>
#   AI_MOCK=1
#   SEED_ADMIN_EMAIL=you@example.com

# 3. Install, migrate, seed
pnpm install
pnpm db:migrate
pnpm db:seed

# 4. Run — the app and the worker are two processes
pnpm dev        # http://localhost:3000
pnpm worker     # in a second terminal
```

`pnpm dev:all` runs both together.

Sign in at `/login` with the `SEED_ADMIN_EMAIL` address. With no email provider configured the
magic link is printed to the terminal.

### If something does not start

**`Conflict. The container name "/aeo_pg" is already in use`** — you already have the database
container. Start the existing one instead, and keep its data:

```bash
docker start aeo_pg
```

Only use `docker compose up -d postgres` on a machine that has no `aeo_pg` container. Compose
uses its own named volume, so a container created any other way holds a different database —
if you switch, re-run `pnpm db:migrate` and `pnpm db:seed`.

**`Port 3000 is in use ... using available port 3001`** — Next moves on, but `APP_URL` no longer
matches, and magic-link sign-in will bounce you to the wrong origin. Either free port 3000, or
set both:

```bash
# PowerShell
$env:APP_URL = "http://localhost:3001"
$env:PORT = "3001"
pnpm dev
```

**`The token '&&' is not a valid statement separator`** — Windows PowerShell 5.1. Run the
commands one per line, or use `;` to chain them.

### With `AI_MOCK=1` (the default)

No provider is ever called. Scans return deterministic fixtures, provider "Test connection"
buttons validate the stored fields without a network call, and a checkout with no gateway
connected runs a **simulated** purchase that still creates the workspace, queues the scan and
sends the emails. Set `AI_MOCK=0` to use real providers — production must run with it off.

---

## Commands

| Command | What it does |
|---|---|
| `pnpm dev` / `pnpm worker` / `pnpm dev:all` | app · background jobs · both |
| `pnpm typecheck` `pnpm lint` `pnpm test` `pnpm build` | the gate, in order |
| `pnpm e2e` | 5 Playwright flows against a real build + worker |
| `pnpm db:migrate` `pnpm db:seed` `pnpm db:studio` | schema, demo data, browser |
| `pnpm db:deploy` | apply migrations in production |
| `pnpm plugin:build` | builds `wordpress-plugin/dist/aeo-platform-*.zip` |

---

## How it is put together

```
src/
  app/(marketing)/   public site, free check, checkout, public profiles
  app/(app)/app/     client dashboard, scoped to /app/[workspaceId]
  app/(team)/team/   team queue, review screen, client 360
  app/(admin)/admin/ money, cost, clients, plans, engines, jobs, audit
  app/api/           webhooks, OAuth callbacks, exports, health
  engines/           one adapter per provider + deterministic mocks
  lib/               db, auth, crypto, cost, scan, assets, payments, email
  jobs/              pg-boss queues, processors, cron, worker runtime
  emails/            React Email templates
  worker.ts          the background process
prisma/              schema, migrations, seed
wordpress-plugin/    the PHP plugin clients install
tests/               unit + integration (vitest) and e2e (playwright)
```

### Rules the code depends on

- **Every provider call goes through `lib/ai/call.ts`.** It checks spend caps, calls (or mocks),
  prices the call from the `ModelPrice` table, and writes a `CostLog` row with workspace, lead,
  user and job attribution. Nothing else may call a provider.
- **Tenant data is only reachable through `withWorkspace()` / `resolveWorkspaceAccess()`.**
- **`Asset.status` is only ever written by `lib/assets/transition.ts`.**
- **Prices, plan limits, engines and provider keys are database rows**, never constants.
  Changing a plan's prompt limit in `/admin/plans` changes what the next scan does.
- **Only five variables live in the environment** (plus `SEED_ADMIN_EMAIL`). Every other
  credential is AES-256-GCM encrypted in the database and managed at `/admin/integrations`.
- **Webhooks are signature-verified and idempotent**, keyed on the provider's own event id.

### The job queue

pg-boss runs on the same Postgres as the app — there is no Redis. The worker registers 12
queues and 5 cron schedules (weekly scan dispatch, integration health, hourly cost rollup,
monthly reports, cache purge). Every processor is idempotent.

---

## Deploying to Railway

Three services off this one repo:

1. **Postgres** — Railway's managed plugin.
2. **web** — `Dockerfile`, start command `node_modules/.bin/prisma migrate deploy && node server.js`, health check
   `/api/health`.
3. **worker** — same image, start command `node_modules/.bin/tsx src/worker.ts`.

Set `DATABASE_URL`, `APP_URL`, `AUTH_SECRET`, `ENCRYPTION_KEY`, `AI_MOCK=0` on both. Everything
else goes into `/admin/integrations` after the first deploy.

`railway.json` and `Procfile` carry these commands already.

> **Keep `ENCRYPTION_KEY` safe.** Losing it makes every stored provider key unreadable.

Before taking real money or sending real email, work through
[`docs/LAUNCH_CHECKLIST.md`](docs/LAUNCH_CHECKLIST.md).

---

## The WordPress plugin

`pnpm plugin:build` produces an installable zip, which the app serves at `/api/plugin/download`.
The client installs it, copies the connection key from *Settings → AEO Platform*, and pastes it
into *Connections → WordPress*. Every request we send is signed with HMAC-SHA256 over
`timestamp.nonce.body`, must arrive within five minutes, and its nonce cannot be reused.

We never ask for, receive or store a client's WordPress password.

---

## What this product will not do

- Post to Reddit, Quora or community forums on a client's behalf.
- Store client CMS admin passwords.
- Promise a ranking. AI answers are probabilistic; we improve how often a business is
  recommended and show the movement honestly, including the weeks it goes down.

We are not affiliated with OpenAI, Google, Anthropic or Perplexity.
