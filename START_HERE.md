# START HERE

## How to use (V2: works on an empty folder OR on a project that is already partly/fully built)
1. Copy every file from this kit into your project folder. Overwrite the old kit files (CLAUDE.md, AGENTS.md, .github/, docs/, START_HERE.md) and add the new ones (docs/content/, docs/playbooks/, scripts/). Your code and your existing `docs/PROGRESS.md` stay untouched (this kit does not include PROGRESS.md on purpose, so the agent's memory is kept).
2. Open the folder in VS Code → Chat → **Agent** mode (Claude Sonnet if listed, else Auto). Or use a terminal: `claude` → `/model sonnet`.
3. Paste the prompt below. Allow pnpm / npx / git / node commands. If it asks "Continue?", click Continue.
4. It's a long run (17 phases). If the chat stops or runs out of context, open a new chat and paste the **same prompt** again. It resumes from `docs/PROGRESS.md`.

-----------------------------------------------------------------
Build this project end to end, autonomously, following CLAUDE.md, docs/UPGRADE_V2.md and docs/PHASES.md (phases P0 → P16), without stopping between phases.

1. Read CLAUDE.md, then docs/UPGRADE_V2.md, then docs/PROGRESS.md and `git log --oneline -20`. Work out which phases are already done and resume from the first unfinished one. Never rebuild working code; migrate it.
2. If the project is empty:
   - Scaffold the Next.js app in this same folder around the existing kit files. create-next-app needs an empty folder, so scaffold in a temp folder and move the files in. Never delete or overwrite CLAUDE.md, AGENTS.md, START_HERE.md, .github/, docs/ or scripts/.
   - Run `git init`.
   - Create `.env` with APP_URL=http://localhost:3000 and AI_MOCK=1. Generate AUTH_SECRET and ENCRYPTION_KEY yourself (32 random bytes, base64). Write ENCRYPTION_KEY into docs/KEEP_SAFE.txt, and add that file and .env to .gitignore.
3. The only thing to ask me for is DATABASE_URL (PostgreSQL). Ask once, and only if it is missing. Everything else runs in mock mode. Every third-party key (Razorpay, OpenRouter, Perplexity, DataForSEO, Resend, GA4, Search Console, Bing, IndexNow, Turnstile, PageSpeed) is entered later by me in /admin/integrations. Never put them in .env.
4. Phase rules:
   - For each phase, read only the files listed in its row.
   - For P14 (content), read docs/content/WRITING_RULES.md completely before every batch of 6 pages. Run `node scripts/content-lint.mjs <files> --strict` and rewrite until every page passes. Also do the self-review rubric honestly.
   - Update docs/PROGRESS.md and commit after every phase, and after every content batch.
5. When P16 is done, write docs/READINESS.md and print the final report from docs/PHASES.md.
-----------------------------------------------------------------

## After the build (your go-live steps, also listed in Admin → Launch)
1. Deploy to Railway (web + worker + Postgres). Set the env vars: DATABASE_URL, APP_URL=https://brandstudio360.com, AUTH_SECRET, ENCRYPTION_KEY (the same one from docs/KEEP_SAFE.txt), AI_MOCK=0.
2. Connect the domain and check SSL.
3. Log in as super admin → turn on 2FA → Settings: brand, legal name, address, support email, timezone, launch date.
4. Integrations: add each key and press **Test** until every row is green.
5. Razorpay:
   - Enable International payments + subscriptions on international cards (confirm with Razorpay support).
   - Add the webhook URL `https://<domain>/api/webhooks/razorpay` and the secret.
   - Plans & Features → Sync to Razorpay.
   - Make a $1 live test payment, then refund it.
6. Add the GA4 measurement ID. Verify Search Console + Bing, submit the sitemap, and check the IndexNow key.
7. SEO → Research → Run seed scans for the launch cities, then publish the city pages that passed the data gate.
8. Launch tab shows 100% → go live. From then on, open the **Today** page every morning.
