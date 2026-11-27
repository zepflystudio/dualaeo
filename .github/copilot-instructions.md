# CLAUDE.md — read every session, keep it short

Product: AI SEO / AEO / GEO platform for any business in any industry. Launch markets: US first, then UK, Canada, Australia (no India at launch). Main goal: sell subscriptions; SEO pages are the main acquisition channel. Full spec is split in `docs/spec/`; V2 changes are summarised in `docs/UPGRADE_V2.md` (read it once before P10, or before any phase if the project already exists). **Read only the spec files listed for the current phase in `docs/PHASES.md`.** Never read all spec files at once.

## Workflow (autonomous — build all phases P0 → P16 without stopping)
1. At the start of each phase, read `docs/PROGRESS.md` (create it if missing: title line, Brand: BrandStudio360 · Domain: brandstudio360.com, sections Done / Key files / Deviations) and that phase's row in `docs/PHASES.md`, then only the spec files listed for it.
2. Build the phase. Run `pnpm typecheck` while working; run the full gate once at the end.
3. Update `docs/PROGRESS.md` (max 30 lines: phases done, key files, public interfaces, deviations). This file is your memory — context may be compacted between phases, so keep it accurate.
4. Commit `feat(pN): …`, print a ≤ 5-line summary, and **continue straight to the next phase**. Do not wait for the user.
5. Stop only if: a gate fails after 2 fix attempts, or `DATABASE_URL` is missing. When everything is done, print the final report described in `docs/PHASES.md`.

## Token rules
- Never read node_modules, lockfiles, .next, dist, generated Prisma client, migration SQL.
- Read only the lines you need. Don't re-read files you just wrote. Edit, don't rewrite.
- Use generators (create-next-app, shadcn CLI, prisma) instead of writing boilerplate.
- No explanations. No new docs files except `docs/READINESS.md` (P16) and `content/**` pages (P14). README only in P9/P16.
- Don't use subagents. Don't use plan mode — the phases are already planned.
- `AI_MOCK=1` in dev and tests — never call real AI providers.
- If the same error survives 2 fixes, stop and report it in ≤ 5 lines.

## Gates (end of every phase)
`pnpm typecheck && pnpm lint && pnpm test && pnpm build` — Playwright E2E in P9 and P16; from P14 on also `pnpm content:lint`.

## Stack (fixed)
Next.js 15 App Router · TypeScript strict · pnpm · Tailwind + shadcn/ui · PostgreSQL + Prisma · pg-boss (jobs on same Postgres, no Redis) · Better Auth · Zod · Vitest · Resend (+ Gmail SMTP fallback) · Razorpay International (Stripe adapter optional, off) · Railway.

## Code rules
- No `any` / `@ts-ignore` without a reason. Zod on every server action + API route.
- Tenant data only via `withWorkspace()`.
- Every AI/provider call only through `lib/ai/call.ts` (spend caps + CostLog).
- Prices, plans, features/limits (`PlanFeature`), engines, provider keys come from DB — never hardcoded. Every paid feature is checked on the server with `lib/entitlements.ts`.
- Env holds only DATABASE_URL, APP_URL, AUTH_SECRET, ENCRYPTION_KEY, AI_MOCK. All other keys encrypted in DB (`lib/crypto.ts`), managed in /admin/integrations.
- Webhooks: verify signature, idempotent via WebhookEvent.
- Asset status changes only in `lib/assets/transition.ts`.
- Server Components by default. shadcn components, Tailwind tokens, no inline hex. Marketing pages ship almost no client JS (performance budget in spec 11.7).
- Content: read `docs/content/WRITING_RULES.md` fully before writing any page copy; every page must pass `node scripts/content-lint.mjs <file> --strict`. Never invent numbers, testimonials, reviews or local facts.
- User-supplied URLs are fetched only through `safeFetch` (SSRF-safe).

## Never
Post to Reddit/Quora/forums · store client CMS admin passwords · promise "#1 on ChatGPT" · commit secrets · weaken a gate, the linter or the banned-phrase list to pass it · send cold email from the product domain.
