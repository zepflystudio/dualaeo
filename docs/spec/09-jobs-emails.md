## 8. Jobs (pg-boss on PostgreSQL)

| Job | Trigger | Notes |
|---|---|---|
| `free-check` | form submit | recipe + cost rules in spec 12 (3 template prompts × 3 cheap engines, shared cache) |
| `full-audit` | $297 payment | 50 prompts × 5 engines + site audit + plan + PDF |
| `weekly-scan` | Monday 06:00 UTC per workspace (staggered) | standard DataForSEO mode, shared cache |
| `generate-assets` | after scan | creates DRAFT assets + REVIEW tasks within content credits |
| `publish-asset` | CLIENT_APPROVED | via integration; verify live URL; on failure → ISSUE task |
| `monday-brief` | after weekly scan | React Email, what moved + what we shipped |
| `monthly-report` | 1st of month | PDF |
| `integration-health` | daily | detect disconnects → ISSUE task + email |
| `cost-rollup` | hourly | aggregates for admin charts, checks caps |
| `dunning` | payment failed | emails day 0 / 3 / 7, then pause |

V2 jobs (specs 11–14): `seed-scan`, `seo-data-gate`, `seo-audit`, `seo-opportunities`, `seo-brief`, `indexnow-ping`, `backlink-verify`, `lead-nurture`, `abandoned-checkout`, `delivery-check`, `payment-link-renewal`, `daily-digest`, `gsc-sync` (daily), `db-backup`.

All processors are idempotent and log to `CostLog` through `lib/ai/call.ts`.

---

## 9. Emails (React Email, sent via Resend, fallback Gmail SMTP)
magic-link, free-check-report, audit-ready, welcome, monday-brief, approval-needed, changes-requested (team), asset-published, integration-disconnected, payment-receipt, payment-failed (3 steps), monthly-report, admin-alert (spend cap, webhook failures), lead-nurture (5 steps), abandoned-checkout (2), payment-link-renewal, daily-digest (admin), onboarding-ready. Log every send to `EmailLog`. Include unsubscribe on non-transactional mail.

---
