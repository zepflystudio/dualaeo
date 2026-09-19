# Progress (Claude updates this at the end of every phase — max 30 lines)

Brand: AEO Platform (placeholder) · Domain: example.com (placeholder)

## Done
- P0 scaffold: Next.js 15.5 App Router + TS strict + Tailwind v4 + shadcn/ui (style `base-nova`, `@base-ui/react`), ESLint(+prettier), Prettier, Vitest, Playwright, pnpm scripts, `.env`/`.env.example`, route groups.

## Key files & interfaces
- `src/app/(marketing)|(app)/app|(team)/team|(admin)/admin` — route groups, placeholder pages.
- `src/worker.ts` → `src/jobs/runtime.ts::startWorker()` — pg-boss worker entrypoint (filled in P3).
- `src/components/ui/*` — shadcn: button input card table dialog badge tabs dropdown-menu sonner label textarea select separator skeleton switch avatar progress alert checkbox sheet tooltip.
- `src/lib/utils.ts::cn()`. Toaster mounted in `src/app/layout.tsx`.
- Configs: `vitest.config.mts` (node env, `tests/setup.ts`), `playwright.config.ts` (tests/e2e, webServer build+start), `eslint.config.mjs`, `.prettierrc.json`, `pnpm-workspace.yaml` (allowBuilds).
- Scripts: dev build start worker lint format typecheck test test:watch e2e db:migrate db:deploy db:seed db:studio.
- Secrets generated into `.env` + `docs/KEEP_SAFE.txt` (both gitignored). `DATABASE_URL` still empty — asked from owner at P1.

## Deviations from spec
- shadcn CLI v4 installs `@base-ui/react` (not Radix) and a `shadcn` runtime package for `@import "shadcn/tailwind.css"`; both are expected, not a substitution of the stack.
- `next.config.ts` sets `eslint.ignoreDuringBuilds` because `pnpm lint` runs as its own gate step (no gate weakened).
- Playwright npm package installed in P0; browser binaries downloaded in P9 when E2E runs.
