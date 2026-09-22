### 7e. Super Admin `/admin` — full control & money view

(Navigation groups and the growth tabs — Today, Launch, SEO, Content, Marketing, Leads & Pipeline, Goals, Delivery Monitor, Plans & Features — are in **spec 14**. The sections below stay as they are.)
- **Overview:** MRR, ARR, active subscriptions by plan, new/churned this month, funnel (free checks → emails → audits → retainers) with conversion %, today's AI spend vs cap, alerts.
- **Usage & Cost (core):**
  - Spend by day (chart), by provider, by model, by kind (scan / parse / content / free check)
  - **Per workspace table:** plan, revenue this month, AI cost, team time (hours × configurable hourly rate), gross margin %, cost trend, red flag if cost > 25% of revenue
  - **Per user table:** who triggered what (free checks, regenerations), cost attributed
  - Free-check spend and cost per converted customer
  - Drill-down to individual `CostLog` rows; CSV export
- **Revenue:** payments by gateway (Razorpay / Stripe), currency, failed payments, refunds, invoices; MRR chart.
- **Clients:** all workspaces with health (green/amber/red from score trend, approvals pending, payment status, logins), assign team member, change plan, pause, **impersonate** (audited).
- **Leads:** free-check leads, score, report opens, converted status; mark as hot; CSV export.
- **Team:** workload per member, tasks done, average time per task type, SLA breaches.
- **Integrations:** section 3 (all third-party connections, test buttons).
- **Plans & Features:** spec 13/14; **Engines:** enable/disable, weights, models; **Model prices:** edit `ModelPrice` with effective dates; **Spend caps:** edit caps.
- **Emails:** `EmailLog`, resend, template preview.
- **Webhooks:** recent events per provider, replay failed.
- **Jobs:** pg-boss queue health (waiting / active / failed), retry failed, pause queue.
- **Audit log:** filterable.

---
