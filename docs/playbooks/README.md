# Playbooks and seed files (read this before seeding in P15)

| File | Seeds | Format notes |
|---|---|---|
| `SEO_PLAYBOOK.md` | `SiteSetting.seo_playbook` (markdown, editable in admin) | render as-is |
| `MARKETING_PLAYBOOK.md` | `SiteSetting.marketing_playbook`; the "90-day plan" table → `MarketingTask` (dueDate = launchDate + week×7); the "Goals seed" table → `Goal` rows (one per metric per month) | parse the markdown tables |
| `checklists.csv` | `ChecklistTemplate` | columns: tab (SEO/MARKETING), frequency (DAILY/WEEKLY/MONTHLY/LAUNCH), title, detail, auto_check_key (optional; implement each key as a function in `lib/checklists/auto.ts`, unknown keys = manual) |
| `content-calendar.csv` | `ContentCalendarItem` | dueDate = launchDate + day_offset; status IDEA |
| `keywords.csv` | `Keyword` | target_path links to `ContentPage` by path when it exists |
| `directories.csv` | `Directory` | status NOT_STARTED |
| `../content/banned-phrases.txt` | `SiteSetting.banned_phrases` | used by the in-app draft linter (port the same rules as `scripts/content-lint.mjs` into `lib/content/lint.ts`, or run the script) |
| `../content/WRITING_RULES.md` | `SiteSetting.writing_rules` | system prompt for AI drafts |

Seeding must be idempotent: upsert on natural keys (title+tab, path, keyword, name).
