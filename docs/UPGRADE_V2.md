# Upgrade V2: subscriptions-first, SEO-first, outside-India launch

This file tells the coding agent what changed. It works whether the project is empty, partly built or finished through P9.

## Decide where to start
1. Read `docs/PROGRESS.md` and look at the git log.
2. If any of P0–P9 is not done, build the missing phases first, using the **updated** spec files (they already include the V2 changes to markets and payments). Then continue with P10.
3. If P0–P9 are done, start at P10.
4. Never rebuild working code from scratch. Migrate it: edit models, write Prisma migrations, replace call sites.

## What changed and why
| Area | Before | Now | Spec |
|---|---|---|---|
| Launch markets | Global incl. India, INR | US first, then UK/CA/AU; NZ/IE/AE/SG phase 2; **no India, no INR** | 01, 13.1 |
| Payments | Stripe default, Razorpay for INR | **Razorpay International for everything**, Stripe optional/off, PAYMENT_LINK fallback | 02, 13.2–13.3 |
| Plans | 3 plans, limits as Plan columns | 6 plans (Free, Starter $49, Pro $149, Audit $297, Growth $997, Dominate $1,997); every limit/feature is a `PlanFeature` row that admin adds or removes; the frontend renders from the DB | 13.4–13.5 |
| Proof of delivery | none | Delivery Monitor + access-leak check + cross-test matrix | 13.6–13.7 |
| Free check | 5 prompts × 3 engines ≈ $0.13 | 3 template prompts × 3 cheap engines, shared 7-day cache, no LLM parsing, ≤ $0.04 fresh | 12 |
| Free tools | none | 5 tools (4 cost $0) | 12.2 |
| SEO | a few template pages | DB-backed CMS, ≈ 65 launch URLs, schema, sitemap index, llms.txt, IndexNow, data-gated city pages, GA4 + consent, performance budget | 11 |
| Content | agent-written, no rules | Human-writing rules + `scripts/content-lint.mjs` + self-review rubric + rewrite loop | docs/content |
| Super Admin | ops/cost tabs | + Today, Launch, SEO, Content, Marketing, Leads & Pipeline, Goals, Delivery Monitor, Plans & Features, Settings, Security | 14 |
| QA | 5 E2E | 10 E2E incl. subscription-delivery cross-tests, perf, a11y, readiness report | 15 |

## Files provided (do not delete or regenerate)
- `docs/content/WRITING_RULES.md`: read in full before writing any content.
- `docs/content/PAGE_BRIEFS.md`: one brief per launch page.
- `docs/content/banned-phrases.txt`: used by the linter.
- `scripts/content-lint.mjs`: a ready, dependency-free linter. Run: `node scripts/content-lint.mjs content --strict`. Add `"content:lint": "node scripts/content-lint.mjs content --strict"` to package.json.
- `docs/playbooks/`: the SEO and marketing playbooks, and the seed CSVs for keywords, content calendar, directories and checklists. See `docs/playbooks/README.md`.
