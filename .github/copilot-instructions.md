# CLAUDE.md — read every session, keep it short

Product: AEO / AI-visibility platform for US local home-service businesses. Full spec is split in `docs/spec/`. **Read only the spec files listed for the current phase in `docs/PHASES.md`.** Never read all spec files at once.

## Workflow (autonomous — build all phases P0 → P9 without stopping)
1. At the start of each phase, read `docs/PROGRESS.md` and that phase's row in `docs/PHASES.md`, then only the spec files listed for it.
2. Build the phase. Run `pnpm typecheck` while working; run the full gate once at the end.
3. Update `docs/PROGRESS.md` (max 30 lines: phases done, key files, public interfaces, deviations). This file is your memory — context may be compacted between phases, so keep it accurate.
4. Commit `feat(pN): …`, print a ≤ 5-line summary, and **continue straight to the next phase**. Do not wait for the user.
5. Stop only if: a gate fails after 2 fix attempts, or `DATABASE_URL` is missing. When everything is done, print the final report described in `docs/PHASES.md`.

## Token rules
- Never read node_modules, lockfiles, .next, dist, generated Prisma client, migration SQL.
- Read only the lines you need. Don't re-read files you just wrote. Edit, don't rewrite.
- Use generators (create-next-app, shadcn CLI, prisma) instead of writing boilerplate.
- No explanations, no new docs files, no README changes until P9.
- Don't use subagents. Don't use plan mode — the phases are already planned.
- `AI_MOCK=1` in dev and tests — never call real AI providers.
- If the same error survives 2 fixes, stop and report it in ≤ 5 lines.

## Gates (end of every phase)
`pnpm typecheck && pnpm lint && pnpm test && pnpm build` — Playwright E2E only in P9.

## Stack (fixed)
Next.js 15 App Router · TypeScript strict · pnpm · Tailwind + shadcn/ui · PostgreSQL + Prisma · pg-boss (jobs on same Postgres, no Redis) · Better Auth · Zod · Vitest · Resend (+ Gmail SMTP fallback) · Stripe + Razorpay International · Railway.

## Code rules
- No `any` / `@ts-ignore` without a reason. Zod on every server action + API route.
- Tenant data only via `withWorkspace()`.
- Every AI/provider call only through `lib/ai/call.ts` (spend caps + CostLog).
- Prices, plan limits, engines, provider keys come from DB — never hardcoded.
- Env holds only DATABASE_URL, APP_URL, AUTH_SECRET, ENCRYPTION_KEY, AI_MOCK. All other keys encrypted in DB (`lib/crypto.ts`), managed in /admin/integrations.
- Webhooks: verify signature, idempotent via WebhookEvent.
- Asset status changes only in `lib/assets/transition.ts`.
- Server Components by default. shadcn components, Tailwind tokens, no inline hex.

## Never
Post to Reddit/Quora/forums · store client CMS admin passwords · promise "#1 on ChatGPT" · commit secrets · weaken a gate to pass it.
