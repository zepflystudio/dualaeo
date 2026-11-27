## 14. Super Admin: navigation + growth tabs (so nothing gets missed)

### 14.1 Navigation (left sidebar, grouped)

**Today** is always the first item.

| Group | Tabs |
|---|---|
| Grow | **Launch**, **SEO**, **Content**, **Marketing**, **Leads & Pipeline**, **Goals** |
| Sell & bill | Overview, Revenue, Subscriptions, **Plans & Features**, Coupons |
| Deliver | Clients, **Delivery Monitor**, Team, Jobs |
| Cost control | Usage & Cost, Spend caps, Model prices, Engines |
| System | Integrations, **Settings**, Emails, Webhooks, Audit log, **Security** |

Every tab has:
- a short "What to do here" line at the top;
- a link to the matching playbook section.

### 14.2 Today (the daily command page)
One page that lists everything that needs action today. Each row links to the place where the action is done.
- **Checklists:** SEO and Marketing daily checklist items not yet done, plus weekly items due today.
- **Content calendar:**
  - Items due in the next 5 days, flagged by what they need (research/brief, draft, review, publish).
  - A "Research today" block: the item due in 5 days that has no brief yet.
- **Delivery:** Delivery Monitor AT_RISK / MISSED / LEAK rows.
- **Leads and deals:**
  - Hot leads, for example: score < 40 + opened report + viewed pricing, or checkout started but not paid in 24 h.
  - Deals with a next step due.
- **Problems:**
  - Failed payments and dunning.
  - Integration errors.
  - Spend-cap alerts.
  - Critical SEO issues.
  - Failed jobs.
- **KPI strip:**
  - Yesterday: free checks, emails captured, checkouts, new MRR.
  - Month to date vs goal.

A daily digest email of this page goes to super admins at 08:00 in the `SiteSetting.timezone` (default Asia/Kolkata).

### 14.3 Launch (go-live readiness)
- A checklist with automatic checks where possible, a green/red status per item, and a readiness %.
- Items:
  - **Domain and SSL:** primary domain set, and `APP_URL` matches it; HTTPS responds.
  - **Integrations:** every *required* integration is Connected and its last test is < 7 days old. Required: OpenRouter, Perplexity, DataForSEO, Razorpay, Resend, Turnstile.
  - **Razorpay live:**
    - Live keys are set.
    - A webhook has been received in the last 7 days.
    - One live payment has been made and refunded.
    - The billing mode is chosen per currency.
  - **Legal pages published:** privacy, terms, refund, delivery, cookie, disclaimer, and the contact page with address.
  - **Analytics and search consoles:**
    - GA4 ID set.
    - GSC property verified (API lists the site) and sitemap submitted (GSC sitemaps API).
    - Bing verified.
    - IndexNow key reachable.
  - **Email:** Resend domain verified.
  - **App config:**
    - `AI_MOCK=0`.
    - Spend caps reviewed.
    - Super-admin 2FA is on.
  - **Manual items:**
    - Backups (manual tick).
    - 10 real scans run and the average cost is shown vs estimate.
    - CA confirmation on GST/LUT for export invoices (manual tick).

### 14.4 SEO tab (sub-tabs)
1. **Score and to-do:** SEO score 0–100 with its breakdown, plus an auto-generated "Do this today to raise the score" list, built from the weakest components.

   | Component | Weight | How it is measured |
   |---|---|---|
   | Technical health | 30 | open `SeoIssue` weighted by severity |
   | Content velocity | 20 | published vs calendar plan, last 30 days |
   | Indexation | 15 | indexed / published, from GSC |
   | Performance | 15 | PSI mobile/desktop on key templates |
   | Content quality | 10 | average lint score, % human-reviewed |
   | Internal linking | 10 | orphans, pages with < 3 inbound links |

   Example to-do items:
   - "Publish 2 guides this week (0/2)"
   - "Fix 3 pages with missing meta description"
   - "4 new pages not indexed: request indexing"
   - "Add internal links to 2 orphan pages"
2. **Daily checklist:** `ChecklistTemplate` (tab SEO | MARKETING, frequency DAILY | WEEKLY | MONTHLY | LAUNCH (one-time), title, detail, autoCheckKey?) → `ChecklistRun` (date, done, doneBy, note).
   - Items with an `autoCheckKey` tick themselves, for example: `seo.audit_ran_today`, `gsc.no_new_errors`, `content.published_this_week>=2`, `indexnow.pinged_today`.
   - Shows a streak counter and history.
   - Seeded from `docs/playbooks/checklists.csv`.
3. **Pages:** inventory of `ContentPage` with these columns:
   - type, path, status, primary keyword, indexable, words
   - lint score, human reviewed
   - inbound/outbound internal links
   - GSC clicks, impressions and average position (28 days), last updated
   - Actions: bulk publish, noindex, archive.
4. **Keywords:** `Keyword` (term, cluster, intent, marketCode, estVolume, priority, targetPageId?, status, gscPosition, gscClicks, gscImpressions).
   - CSV import/export.
   - Seeded from `docs/playbooks/keywords.csv`.
   - Keywords with no page are highlighted.
5. **Content calendar:** `ContentCalendarItem` (dueDate, type, slug, title, primaryKeyword, angle, briefMd, status IDEA | BRIEFED | DRAFTING | REVIEW | SCHEDULED | PUBLISHED, assigneeId, pageId?).
   - Seeded from `docs/playbooks/content-calendar.csv`; `dayOffset` is counted from `SiteSetting.launchDate`.
   - Views: list and week board.
   - A "Next up in 5 days" widget.
6. **Research & briefs:**
   - **"Research & brief"** on any calendar item runs job `seo-brief` (cost-metered through `lib/ai/call.ts`):
     1. It gathers:
        - GSC queries around the keyword, if connected.
        - DataForSEO SERP top-10 titles plus "People also ask", if enabled. About $0.002 per keyword, and the estimate is shown first.
        - Our own scan stats.
        - Existing pages for internal links.
     2. A cheap model then writes the brief:
        - search intent
        - angle vs the current top results
        - H2 outline
        - questions to answer
        - data to include
        - internal links
        - CTA
        - schema
   - **"Draft with AI"** writes a draft:
     - It loads `docs/content/WRITING_RULES.md` (stored in DB as the `writing_rules` setting, editable) as the system prompt.
     - It runs `content-lint` and rewrites flagged paragraphs up to 2 times.
     - The draft is saved as REVIEW.
   - **Publish rules:** GUIDE, BLOG and ALTERNATIVE pages cannot be published until `humanReviewed = true` **and** the lint passes. The UI shows the lint report inline.
   - **Opportunities (weekly job `seo-opportunities`)** adds IDEA items with the reason shown. Sources:
     - GSC queries with impressions but position 8–30 and no dedicated page.
     - High-priority keywords with no page.
     - Industry × city pairs whose data gate is now met.
     - Phase-2 markets.
7. **Technical audit:** daily job `seo-audit` crawls our own sitemap and records `SeoIssue` (severity, type, url, hint, firstSeen, resolvedAt). It checks:
   - status codes, redirects chains
   - title/meta length and duplicates
   - H1 count, canonical, noindex conflicts
   - broken internal links, missing alt text
   - JSON-LD parse/validity
   - orphan pages, page weight
   - robots/llms.txt/sitemap validity

   PSI runs weekly on 5 key templates.
8. **Search Console:**
   - Clicks, impressions, CTR and position trend.
   - Top queries and pages.
   - Pages that are dropping.
   - URL Inspection status for pages published in the last 14 days, with a "Request indexing" note (the API cannot request it, so link to GSC).
   - Sitemap submission status.
9. **Redirects and IndexNow:** redirect manager and ping log.
10. **Playbook:** renders `docs/playbooks/SEO_PLAYBOOK.md` (stored in DB, editable).

### 14.5 Content tab
- CMS for every `ContentPage`:
  - Markdown editor with preview, SEO fields and FAQ editor.
  - Schema types, with a JSON-LD preview.
  - Author selection.
  - Schedule publish.
  - Revisions with diff and restore.
  - Lint report.
  - Shortcode picker.
- New page wizard by type: industry, city, guide, blog, alternative, comparison. The chosen type fills in the template sections from `PAGE_BRIEFS.md`.
- Media library: uploads go to the DB or an S3-compatible bucket if configured in integrations, with auto WebP/AVIF.
- Authors: team profiles for E-E-A-T.

### 14.6 Marketing tab (sub-tabs)
1. **Checklist:** `ChecklistTemplate` tab MARKETING.
   - One-time launch items plus weekly and monthly items.
   - Seeded from `checklists.csv`.
2. **Tasks:** `MarketingTask` (title, channel, tags[], status TODO | DOING | DONE | SKIPPED, dueDate, ownerId, link, notes).
   - Kanban and list views.
   - Seeded from `MARKETING_PLAYBOOK.md` (launch plan, 90 days).
3. **Directories:** `Directory` (name, url, category, pricing, status NOT_STARTED | SUBMITTED | LIVE | REJECTED, listingUrl, dofollow?, uniqueDescription, submittedAt, notes).
   - Seeded from `docs/playbooks/directories.csv`.
   - Progress: "12 / 30 live".
   - A "Generate unique description" button (cheap model, uses the writing rules).
4. **Backlinks:** `Backlink` (sourceUrl, targetPath, anchor, type, status LIVE | LOST | PENDING).
   - Weekly job `backlink-verify` fetches each source via safeFetch and checks the link still exists.
5. **UTM builder and links:** generate and save campaign links.
6. **Funnel:** built from first-party data. Filterable by source/medium/campaign, landing page, country and date.
   - Free checks and tool uses → emails → checkouts started → paid → MRR.
   - Also shows the conversion % at each step.
7. **Prospects (outbound, compliant):**
   - Import a CSV (business, website, industry, city, country, email, source).
   - Optional **light scan** per prospect: 1 prompt × 1 engine + site audit, about $0.01, capped. It creates a private report link.
   - Export a CSV with a personalised first line and the report link, for the owner's cold-email tool.
   - **We never send cold email from the product's transactional domain.**
   - Legal rules:
     - Per-market toggle with legal notes: US allowed under CAN-SPAM; UK/CA/AU need a compliance check and are off by default.
     - Suppression list.
     - Unsubscribe handling for any reply-based opt-out that the admin marks.
8. **Playbook:** renders `MARKETING_PLAYBOOK.md`.

### 14.7 Leads & Pipeline
- **Leads:** existing list plus lead score and a timeline (checks, tool uses, report opens, pages viewed, emails).
- **Deals:** `Deal` (leadId?, workspaceId?, stage NEW | CONTACTED | CALL_BOOKED | PROPOSAL | WON | LOST, planSlug, value, currency, nextStepAt, ownerId, lostReason, notes) on a kanban.
- **Nurture:** automatic sequence job `lead-nurture`, with templates editable in Emails.
  - Day 0: report.
  - Day 2: the single biggest gap found.
  - Day 5: how the fix works (illustrative sample).
  - Day 9: offer (Starter trial / audit credit).
  - Day 16: last check-in.
  - Every email has an unsubscribe link. The sequence stops on purchase or reply.
- **Abandoned checkout:** one email after 2 h and one after 24 h.

### 14.8 Goals
- `Goal` (metric, target, periodStart, periodEnd). Metrics:
  - MRR, active subs by plan
  - free checks/week
  - pages published
  - directories live
  - backlinks live
  - GSC clicks
- Progress bars and a trend.
- Seeded with editable 6-month defaults from `MARKETING_PLAYBOOK.md`.

### 14.9 Plans & Features, Delivery Monitor
- **Plans & Features:** spec 13.4.
- **Delivery Monitor:** spec 13.6. Table per subscription: plan, each promised feature (expected / delivered / status), owner, "create task" action. The top of the page shows the LEAK list (access without payment) and the MISSED list (paid but locked).

### 14.10 Settings and Security
- **Settings:**
  - Brand: brand name (default "BrandStudio360"), logo, primary domain (default `brandstudio360.com`).
  - Company: legal entity, address, tax ID, invoice export note, support email.
  - Sales: booking URL (Calendly or Cal.com).
  - Time and markets: timezone, launchDate, markets and cities.
  - Feature flags: free check, each tool, Stripe.
  - Defaults: default author.
  - Editable docs: writing rules, playbooks.
- **Security:**
  - Enforce TOTP 2FA for SUPER_ADMIN and TEAM.
  - Active sessions with "revoke".
  - Login history.
  - Optional admin IP allow-list.
  - "Rotate encryption key" wizard, which re-encrypts `ProviderCredential` rows with a new key supplied at runtime.
