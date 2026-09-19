## 8. Jobs (pg-boss on PostgreSQL)

| Job | Trigger | Notes |
|---|---|---|
| `free-check` | form submit | live DataForSEO mode, 3 engines × 5 prompts |
| `full-audit` | $297 payment | 50 prompts × 5 engines + site audit + plan + PDF |
| `weekly-scan` | Monday 06:00 UTC per workspace (staggered) | standard DataForSEO mode, shared cache |
| `generate-assets` | after scan | creates DRAFT assets + REVIEW tasks within content credits |
| `publish-asset` | CLIENT_APPROVED | via integration; verify live URL; on failure → ISSUE task |
| `monday-brief` | after weekly scan | React Email, what moved + what we shipped |
| `monthly-report` | 1st of month | PDF |
| `integration-health` | daily | detect disconnects → ISSUE task + email |
| `cost-rollup` | hourly | aggregates for admin charts, checks caps |
| `dunning` | payment failed | emails day 0 / 3 / 7, then pause |

All processors are idempotent and log to `CostLog` through `lib/ai/call.ts`.

---

## 9. Emails (React Email, sent via Resend, fallback Gmail SMTP)
magic-link, free-check-report, audit-ready, welcome, monday-brief, approval-needed, changes-requested (team), asset-published, integration-disconnected, payment-receipt, payment-failed (3 steps), monthly-report, admin-alert (spend cap, webhook failures). Log every send to `EmailLog`. Include unsubscribe on non-transactional mail.

---
