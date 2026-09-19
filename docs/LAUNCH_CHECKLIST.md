# Launch checklist

Work top to bottom. Nothing here is optional before you take real money or send real email.

## 1. Secrets and environment

- [ ] `ENCRYPTION_KEY` and `AUTH_SECRET` generated fresh for production (32 random bytes,
      base64) — **not** the values from local development.
- [ ] `ENCRYPTION_KEY` backed up somewhere you will still have in a year. Losing it makes every
      stored provider key unreadable and they all have to be re-entered.
- [ ] `DATABASE_URL` points at the production Postgres, `APP_URL` at the real domain.
- [ ] **`AI_MOCK=0`** on both the web and worker services. With it on, scans return fixtures and
      checkout simulates payments.
- [ ] `SEED_ADMIN_EMAIL` set, and `pnpm db:seed` run once so a SUPER_ADMIN exists.
- [ ] `docs/KEEP_SAFE.txt` and `.env` are not in git (`git ls-files | grep -E '^\.env$'` is empty).

## 2. Providers — all entered and tested in `/admin/integrations`

Every one has a **Test connection** button. Green means the credential actually works.

- [ ] **OpenRouter** — API key, scan model, content model.
- [ ] **Perplexity Sonar** — API key, model, search context.
- [ ] **DataForSEO** — login, password, mode (`live` for free checks, `standard` for weekly).
- [ ] **Resend** — API key, from name, from email, reply-to.
- [ ] **Gmail SMTP** — the fallback, so a Resend outage does not stop sign-in links.
- [ ] **Google OAuth** — client id and secret.
- [ ] **Cloudflare Turnstile** — site key and secret (the free check is unprotected without it).
- [ ] **Sentry** — DSN.
- [ ] **PostHog** — project key and host.

## 3. Payments

- [ ] Stripe in **live** mode: secret key, publishable key, webhook secret.
- [ ] Razorpay International: key id, key secret, webhook secret.
- [ ] Webhook endpoints registered with the production URL:
      `https://yourdomain.com/api/webhooks/stripe` and `.../api/webhooks/razorpay`.
- [ ] Stripe events subscribed: `checkout.session.completed`, `customer.subscription.created`,
      `customer.subscription.updated`, `customer.subscription.deleted`, `invoice.paid`,
      `invoice.payment_failed`, `charge.refunded`.
- [ ] Razorpay events subscribed: `payment.captured`, `payment_link.paid`, `payment.failed`,
      `subscription.activated`, `subscription.charged`, `subscription.cancelled`,
      `refund.processed`.
- [ ] `stripePriceId` / `razorpayPlanId` filled in on each plan in `/admin/plans` (Razorpay
      subscriptions **require** a plan id — one-time payment links do not).
- [ ] Gateway routing checked in `/admin` settings: USD → Stripe, INR → Razorpay by default.
- [ ] One real test-mode purchase of each type, confirming a workspace, a subscription and a
      receipt email.

## 4. Email deliverability

- [ ] Resend sending domain verified: **SPF, DKIM and DMARC** all passing.
- [ ] From address is on that domain, and reply-to reaches a person.
- [ ] Send yourself one of each template from `/admin/emails` and read them on a phone.
- [ ] Unsubscribe link works and suppresses the Monday brief (`/unsubscribe`), while sign-in
      links and receipts still arrive.

## 5. Google APIs

- [ ] OAuth consent screen **verified** for the scopes we ask for:
      `webmasters.readonly` (Search Console) and `business.manage` (Business Profile).
      Unverified apps are capped at 100 users and show a scary warning.
- [ ] Authorised redirect URI includes `https://yourdomain.com/api/integrations/google/callback`.
- [ ] One real client connected end to end, and a GBP post published to a real listing.

## 6. Cost control

- [ ] Spend caps reviewed in `/admin/caps`: platform daily, free-check daily, and a monthly cap
      per workspace (25% of plan price is the default starting point).
- [ ] `ModelPrice` rows exist for **every** model an enabled engine uses — `/admin/engines`
      flags any that do not. A missing price silently meters that model at $0.
- [ ] Run 10 real scans with `AI_MOCK=0`, then compare `/admin/usage` against the providers'
      own billing dashboards. If they disagree, the `ModelPrice` rates are wrong.
- [ ] Decide the team hourly rate in `/admin/usage` so the margin column means something.

## 7. Data, legal and safety

- [ ] **Automatic backups enabled** on the production Postgres, and a restore actually tested.
- [ ] Privacy policy and terms **reviewed by a lawyer**. The versions in `src/content/legal.ts`
      were written by engineers and are a starting point, not legal advice.
- [ ] Copy checked against the claims rules: no promised rankings, demo data labelled
      "illustrative sample", and the "not affiliated with OpenAI, Google, Anthropic or
      Perplexity" line present.
- [ ] Public profiles confirmed `noindex` unless the owner opted in (`/b/[slug]`).

## 8. Operations

- [ ] Worker service running and visible in `/admin/jobs` — without it nothing is ever scanned
      or published.
- [ ] Cron schedules present: weekly scan dispatch (Mon 06:00 UTC), integration health,
      hourly cost rollup, monthly reports, cache purge.
- [ ] Health check green at `/api/health`.
- [ ] Sentry receiving events from both web and worker.
- [ ] Someone is on the `/admin` alerts: spend caps, failed webhooks, failed payments.

## 9. First week

- [ ] Watch `/admin/usage` daily. Cost per scan should be stable; a jump means a cache miss or
      a model change.
- [ ] Check `/admin/webhooks` for anything with an error, and replay it once fixed.
- [ ] Confirm the first Monday brief actually went out, and read it as a client would.
