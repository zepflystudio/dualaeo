# 20 — Autopilot: the hands-off delivery engine (BrandStudio360)

Goal: a client signs up, connects their site once, and the platform runs their AEO, GEO and SEO with no manual
step: research, writing, on-page fixes, publishing, refreshing, off-page outreach and reporting.

Owner decisions (2026-11-27), not to be re-asked:
- Publishing is **fully automatic** once the automated quality gate passes. No approval window.
- Outreach email goes out from the **client's own connected mailbox** (Gmail or Outlook), never our domain.
- Platforms in the first release: **WordPress, Shopify, any site (script tag + edge worker), Webflow, Wix**.
- Writing models: **Claude (long-form) and OpenAI (short tasks) on direct keys**, each the fallback of the other,
  OpenRouter as the last fallback. Every call still goes through `lib/ai/call.ts`.

Hard line: we never create links ourselves (no PBNs, comment/forum/profile spam, link exchanges, paid links). Off-page
automation finds opportunities, writes and sends one-to-one outreach from the client's mailbox, and tracks results.
Google's spam policies would put every client site at risk otherwise. The `Never` list in CLAUDE.md still applies.

## Autopilot modes (Workspace.autopilotMode)
- `AUTOPILOT` (default): DRAFT → quality gate → system approves (TEAM_APPROVED, CLIENT_APPROVED as actor
  `autopilot`) → publish job. Gate failure: one automatic rewrite with the gate's feedback, then FAILED + ISSUE task.
- `MANUAL`: the original V1 review flow (team review → client approval).
- Kill switch: `SiteSetting.flags.autopilot === false` pauses every automatic publish platform-wide.

## Quality gate (`lib/autopilot/quality.ts`)
Deterministic checks first, then one AI judge call:
1. No placeholders (`[Reviewer`, `[VERIFY`, `TODO`, `lorem`), no empty sections.
2. JSON-LD parses, has @context + @type, and its name/url match the workspace.
3. Banned phrases / ranking promises (`guarantee`, `#1 on`, list in `docs/content/banned-phrases.txt`).
4. Length bounds per asset type; one H1 at most; no links to domains on a block list.
5. Fact grounding: every factual claim must be supported by `Workspace.brandFacts` (extracted from the client's own
   site). The AI judge returns `{pass, issues[]}`; unsupported claims fail the gate.
6. Duplicate check: shingled similarity against the workspace's published assets (> 0.8 fails).

## Phases
| Phase | Scope |
|---|---|
| A1 | Autopilot core: provider routing (anthropic/openai/openrouter), `brandFacts` crawl + extraction, AI drafts without placeholders, quality gate, auto-approve + publish chain, kill switch, activity log. |
| A2 | Publisher interface (`lib/publishers/*`): capabilities per platform; WordPress plugin v2 (blog posts, per-page meta/schema, alt text, internal links, redirects, robots AI-crawler rules, IndexNow key, inventory endpoint). |
| A3 | Shopify app: OAuth install, Admin GraphQL (articles, product/collection SEO, metafield JSON-LD, redirects, image alt), theme app extension that prints JSON-LD/FAQ, app proxy for llms.txt. |
| A4 | Any-site script tag (`/s/<key>.js`) + Cloudflare Worker template (server-side injection), Webflow Data API v2, Wix REST (blog + SEO). Platform auto-detection from the homepage. |
| A5 | Content autopilot: per-workspace keyword/question research (lost prompts, GSC, DataForSEO), monthly calendar, blog posts with images alt + internal links, refresh of decaying posts, IndexNow/GSC sitemap submit. |
| A6 | Technical SEO autopilot: multi-page crawl, auto-fixes (titles, descriptions, alt, broken links → redirects, canonical hints, AI crawler access), Core Web Vitals report. |
| A7 | Off-page autopilot: backlink gap + unlinked mentions + broken-link prospects (DataForSEO), Gmail/Outlook OAuth, AI-personalised one-to-one sequences with daily caps, reply detection, link verification; GBP posts + review replies on schedule. |
| A8 | Onboarding wizard (domain → detect platform → one-click connect → autopilot starts), "Autopilot did this week" feed + email, marketing copy updated to describe automatic delivery truthfully. |

Every phase ends with the normal gate: `pnpm typecheck && pnpm lint && pnpm test && pnpm build`.

## Status (2026-11-27)
A1–A8 built. Key modules: `lib/autopilot/{facts,quality,writer,run,events,content,technical,reviews,research,detect,kickoff,dispatch,digest,settings}.ts`,
`lib/publishers/{index,ops,types,html,wordpress,shopify,webflow,wix,snippet,snippet-script}.ts`, `lib/outreach/{mailbox,prospects,sequence}.ts`,
`lib/integrations/{shopify,install-token,credentials}.ts`, WordPress plugin 2.0.0 (`class-aeo-ops.php`, `class-aeo-connect.php`), `shopify-app/`.
Client UI: `/app/[id]/autopilot` (setup, activity, calendar, settings) and `/app/[id]/connections/*` for all nine connections.

## One-time setup for the operator (before real clients)
1. **AI keys** in /admin/integrations: Anthropic (Claude, long-form) and OpenAI (short tasks). OpenRouter is the last fallback. DataForSEO for keyword ideas, SERP and backlink gaps.
2. **Google OAuth app**: add the Gmail scopes (`gmail.send`, `gmail.metadata`) next to Search Console and Business Profile. Both Gmail scopes are restricted: Google requires app verification and a security assessment before external users can connect.
3. **Shopify**: create a public app in the Partner dashboard, fill in `shopify-app/shopify.app.toml`, run `shopify app deploy`, then enter API key + secret in /admin/integrations → Shopify app.
4. **Microsoft (Outlook)**: register an app in Entra ID with redirect `<APP_URL>/api/integrations/microsoft/callback` and delegated `Mail.Send`, `Mail.ReadBasic`, `User.Read`, `offline_access`; enter client id + secret.
5. **Kill switch**: /admin/settings → "Autopilot publishing on for every client".
6. The worker process must run (`pnpm build:worker`, `railway.worker.json`): every autopilot step is a pg-boss job.

## Honest limits
- Wix and Squarespace cannot be changed fully by API: Wix gets blog posts by API, everything else through the tag the client pastes once; Squarespace is tag-only.
- The script tag edits pages in the browser. Google renders JavaScript, most AI crawlers do not; the Cloudflare edge worker closes that gap for sites behind Cloudflare.
- Shopify needs one merchant click to switch on the app embed (Shopify rule). robots.txt on Shopify is theme code and is not changed.
- Links are earned, not placed: autopilot finds prospects and sends one-to-one emails from the client's mailbox (daily cap, hard ceiling 30, opt-out line, stop on reply).
