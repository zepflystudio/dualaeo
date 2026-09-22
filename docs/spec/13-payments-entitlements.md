## 13. Markets, Razorpay payments, dynamic plans & entitlements, delivery checks

### 13.1 Markets
- **`Market`** fields: code (US, GB, CA, AU, NZ, IE, AE, SG, IN…), slug (united-states…), name, currency, enabled, phase (1 | 2 | OFF), sortOrder.
- Seed:
  - US, GB, CA and AU are enabled (phase 1).
  - NZ, IE, AE and SG are phase 2, disabled.
  - IN is OFF.
- **`MarketCity`** fields: marketCode, slug, name, region, enabled, priority.
  - US: the 20 largest metros.
  - GB: London, Manchester, Birmingham.
  - CA: Toronto, Vancouver, Calgary.
  - AU: Sydney, Melbourne, Brisbane.
- Visitor currency:
  - Take the country from `cf-ipcountry` or `x-vercel-ip-country` headers when present; otherwise use `Accept-Language`, then fall back to USD.
  - Currency switcher: USD, GBP, CAD, AUD, EUR, AED.
  - A visitor from a disabled market (including India) sees USD.

### 13.2 Payment provider layer
- `lib/payments/provider.ts` defines the interface `PaymentProvider`:
  - `createCustomer`, `syncPlanPrice`, `createSubscription`, `changePlan`, `cancel`
  - `createOrder`, `createPaymentLink`, `refund`
  - `verifyCheckout`, `verifyWebhook`, `parseWebhook → NormalizedEvent`
- Adapters:
  - `razorpay` is the default and required.
  - `stripe` is optional and disabled unless admin enables it for a currency.
  - `mock` is used when `AI_MOCK=1`.
- Business logic only consumes `NormalizedEvent`: `SUB_ACTIVATED | SUB_RENEWED | SUB_PAYMENT_FAILED | SUB_HALTED | SUB_CANCELLED | SUB_PLAN_CHANGED | ORDER_PAID | REFUNDED`.

### 13.3 Razorpay flows (International)
- **Plan sync:**
  - Saving a recurring `PlanPrice` in admin calls Razorpay `POST /v1/plans` (period monthly/yearly, amount in the smallest currency unit, currency) and stores `razorpayPlanId`.
  - Razorpay plans are immutable: a price change creates a new plan ID. Existing subscribers keep their old price (grandfathered) unless admin runs "Migrate subscribers".
- **Subscription checkout:**
  1. `/checkout/[planSlug]?currency=&interval=`.
  2. The user signs in or enters an email (the account is auto-created).
  3. The server creates a Razorpay subscription (`plan_id`, `total_count` 120 monthly or 10 yearly, `notes` with workspaceId/userId/utm) and opens Razorpay Checkout with `subscription_id`. Email is prefilled and the brand name/logo come from settings.
  4. The handler verifies `HMAC_SHA256(payment_id|subscription_id, key_secret)` and shows "Activating…".
  5. **The webhook is the source of truth.** `subscription.activated` / `subscription.charged` → `Subscription` ACTIVE → entitlements granted → welcome email + onboarding.
- **One-time Audit ($297):**
  - Razorpay Order → Checkout → verify `HMAC(order_id|payment_id)` → the `payment.captured` webhook marks it paid → `full-audit` job.
  - The audit fee is credited if the customer starts Growth within 30 days (coupon auto-issued).
- **Webhooks:**
  - `POST /api/webhooks/razorpay` verifies `X-Razorpay-Signature` (HMAC SHA256 of the raw body with the webhook secret).
  - It is idempotent on `X-Razorpay-Event-Id` via `WebhookEvent`.
  - Events handled:
    - `subscription.authenticated`, `activated`, `charged`, `pending`, `halted`, `cancelled`, `completed`, `updated`, `paused`, `resumed`
    - `payment.captured`, `payment.failed`
    - `refund.processed`
  - Unknown events are stored and ignored.
- **Plan change:**
  - `PATCH /v1/subscriptions/:id` with the new `plan_id`.
  - Upgrades apply `now`; downgrades apply at `cycle_end`.
  - Entitlements change when the `subscription.updated` webhook arrives.
- **Cancel:** `cancel_at_cycle_end=1` by default. Access runs until `periodEnd`, then the workspace becomes CANCELLED (read-only, data kept 90 days).
- **Dunning:**
  - `payment.failed` / `subscription.pending` → emails on day 0 / 3 / 7 plus an in-app banner.
  - `halted` → workspace PAUSED (read-only).
  - Any later successful charge restores access.
- **Fallback billing mode** (`PlanPrice.billingMode = SUBSCRIPTION | PAYMENT_LINK`, set per currency in admin): if Razorpay has not approved recurring payments on international cards for a currency, the admin switches that currency to PAYMENT_LINK. The system then:
  - creates a Razorpay Payment Link each period;
  - emails it 3 days before `periodEnd`;
  - extends the period when the `payment_link.paid` webhook arrives.
  Entitlements work the same way in both modes.
- **Invoices:**
  - Our own `Invoice` PDF for every payment: seller = legal entity from `SiteSetting`, buyer details, currency, "Export of services" note field (text from admin settings).
  - Invoice numbers are sequential per financial year.
- **Refunds:** from admin (Revenue → payment → Refund, full or partial, with reason). Written to `AuditLog`.

### 13.4 Dynamic plans & features (admin adds/removes, frontend follows)
- **`Feature`** fields: key unique, name, description, kind (BOOLEAN | LIMIT | TEXT), unit (e.g. "prompts", "per month"), group (Tracking | Fixes | Done-for-you | Reports | Team | Support), showOnPricing, sortOrder, deliveryMetric? (13.6).
- **`PlanFeature`** fields: planId, featureKey, enabled, limitValue (null = unlimited), textValue, highlight.
- **`WorkspaceOverride`** fields: workspaceId, featureKey, enabled, limitValue, reason, expiresAt. Used for custom deals and comps.
- **`Subscription.entitlementSnapshot`** (json): features at purchase or renewal. When admin edits a plan, a toggle decides the scope:
  - "Apply to existing subscribers now", or
  - "Apply at their next renewal" (the default).
- **`lib/entitlements.ts`:**
  - `getEntitlements(workspaceId)` merges snapshot/plan + overrides and caches the result per request.
  - `can(ws, key)`, `limit(ws, key)`, and `consume(ws, key, n)` (atomic `UsageCounter` upsert per period; throws `LimitReached`).
- **Where the check runs:** every gated server action, job and API route calls it. UI uses `<Gate feature>` to show an upgrade card, but **the server check is mandatory; UI-only gating is a bug**.
- **Pricing page and plan cards** (home, service pages, checker result, `/app/billing`):
  - Rendered from DB: public plans, prices for the chosen currency, and features with `showOnPricing`.
  - Cached with tag `pricing`, revalidated on every admin save.
- **Admin Plans & Features screen:**
  - Create/edit/archive plans.
  - Drag to reorder.
  - Per-currency prices with "Sync to Razorpay".
  - Feature matrix editor (checkbox / limit / text per plan), add new feature.
  - Preview of the pricing page before save.
  - Shows count of subscribers affected.

### 13.5 Seed plans & features (defaults — admin can change everything)
| Feature (key) | Starter $49 | Pro $149 | Audit $297 once | Growth $997 | Dominate $1,997 |
|---|---|---|---|---|---|
| tracked_prompts | 25 | 100 | 50 | 100 | 250 |
| engines | 3 | 5 | 5 | 5 | 5 |
| scan_frequency (text) | Weekly | Weekly | One-time | Weekly | Weekly |
| on_demand_rescans /mo | 0 | 2 | — | 4 | 8 |
| competitors_tracked | 3 | 10 | 10 | 10 | 25 |
| locations | 1 | 1 | 1 | 1 | 3 |
| site_audit | ✓ | ✓ | ✓ | ✓ | ✓ |
| fix_plan | ✓ | ✓ | ✓ (90-day) | ✓ | ✓ |
| ai_fix_drafts /mo (schema, FAQ, llms.txt the client copies) | 5 | 30 | — | unlimited | unlimited |
| wordpress_publish (self-publish) | — | ✓ | — | ✓ | ✓ |
| done_for_you (we implement) | — | — | — | ✓ | ✓ |
| content_pieces /mo | — | — | — | 4 | 8 |
| gbp_posts /mo (local only) | — | — | — | 4 | 12 |
| offsite_tasks /mo | — | — | — | — | 10 |
| weekly_brief_email | ✓ | ✓ | — | ✓ | ✓ |
| monthly_report_pdf | — | ✓ | — | ✓ | ✓ |
| audit_report_pdf | — | — | ✓ | — | — |
| team_seats | 1 | 3 | 1 | 5 | 10 |
| dedicated_manager | — | — | — | ✓ | ✓ |
| priority_support | — | ✓ | — | ✓ | ✓ |

**Seed prices:**

| Currency | Starter | Pro | Audit | Growth | Dominate |
|---|---|---|---|---|---|
| GBP | 39 | 119 | 239 | 799 | 1,599 |
| CAD | 69 | 199 | 399 | 1,349 | 2,699 |
| AUD | 75 | 229 | 449 | 1,499 | 2,999 |
| EUR | 45 | 139 | 279 | 929 | 1,849 |
| AED | 179 | 549 | 1,099 | 3,669 | 7,339 |

- Annual = 10 × monthly.
- Starter and Pro have "Start now" self-serve checkout.
- Growth and Dominate have both "Start now" and "Book a call".

### 13.6 Delivery Monitor: are paying customers getting what they paid for?
- Features that are promises get a `deliveryMetric`:

  | Feature | deliveryMetric |
  |---|---|
  | weekly scan | `scan_runs.completed` ≥ 1 per 7 days |
  | weekly_brief_email | `email_log.monday-brief.sent` ≥ 1 per 7 days |
  | content_pieces | `assets.PAGE.published` ≥ limit × elapsed fraction of period (minus 1 grace) |
  | gbp_posts | `assets.GBP_POST.published` pro-rated |
  | monthly_report_pdf | sent by day 3 of month |
  | offsite_tasks | `tasks.OFFSITE.done` pro-rated |
  | audit_report_pdf | delivered ≤ 48 h after payment |
  | onboarding | first scan ≤ 15 min after activation |

- Daily job `delivery-check`:
  - For every ACTIVE subscription, compute expected-to-date vs delivered for each promised feature. Status: ON_TRACK / AT_RISK / MISSED.
  - AT_RISK or MISSED creates a high-priority team `Task` and appears in admin **Today** and **Delivery Monitor** (spec 14).
- **Access check:** the same job verifies that each workspace's effective entitlements match its paid plan:
  - a paid plan but features locked → MISSED
  - features unlocked but no active payment → LEAK
  It lists any mismatch.

### 13.7 Cross-testing (must pass before the phase is done)
- **Unit:**
  - `tests/entitlements.matrix.test.ts` is auto-generated from the seed: for every plan × feature, assert `can`/`limit` values, and that `consume` throws at the limit.
  - Override and snapshot precedence tests.
- **Webhook tests** (fixtures of real Razorpay payload shapes):
  - bad signature → 401
  - duplicate event → ignored
  - activated → ACTIVE + entitlements
  - charged → period extended
  - pending → dunning email
  - halted → PAUSED
  - cancelled → access until period end
  - updated → new plan features
  - refund → Payment REFUNDED
- **Integration:** subscribe (mock provider) → onboarding → first scan job → client dashboard shows only that plan's features → gated server actions reject a lower plan → delivery-check shows ON_TRACK.
- **Admin change:** admin adds a feature to Pro → pricing page shows it → existing Pro subscriber gets it only when "apply now" is chosen.
- **E2E (Playwright, mock provider):** covered in spec 15.
