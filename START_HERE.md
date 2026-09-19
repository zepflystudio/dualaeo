# START HERE

GitHub Copilot (VS Code chat):
1. Open this folder in VS Code. Open the Chat panel, choose Agent mode (Claude Sonnet model if listed, otherwise Auto).
2. Paste the prompt below and press Enter.
3. Allow pnpm / npx / git commands. If it stops with "Continue?", click Continue.

Claude Code (terminal) — alternative:
1. Run:  claude
2. Type:  /model sonnet
3. Paste the prompt below and press Enter.

Rules are loaded automatically from CLAUDE.md, AGENTS.md and .github/copilot-instructions.md (same content).

-----------------------------------------------------------------
Build this project end to end, autonomously, following CLAUDE.md and docs/PHASES.md, phases P0 to P9 in order, without stopping between phases.

Setup first:
- This folder already contains CLAUDE.md, AGENTS.md, START_HERE.md, .github/ and docs/. Read CLAUDE.md first and follow it. Scaffold the Next.js app in this same folder around them; never delete or overwrite them (create-next-app needs an empty folder, so scaffold in a temp folder and move the files in).
- Run `git init` if there is no repo yet.
- Create `.env` if missing: set APP_URL=http://localhost:3000 and AI_MOCK=1, and generate AUTH_SECRET and ENCRYPTION_KEY yourself (32 random bytes, base64). Also write ENCRYPTION_KEY into `docs/KEEP_SAFE.txt` and add that file and .env to .gitignore.
- The only thing to ask me for is DATABASE_URL (PostgreSQL). Ask once, right before Phase P1 needs it. Everything else runs in mock mode.

Then build P0 → P9 and finish with the final report.
-----------------------------------------------------------------
