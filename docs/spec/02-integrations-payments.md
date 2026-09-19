## 3. Secrets & third-party connections (all managed from Super Admin)

Only these live in environment variables (bootstrap):
```
DATABASE_URL, APP_URL, AUTH_SECRET, ENCRYPTION_KEY (32-byte base64), AI_MOCK
```

**Every other credential is stored in the database, encrypted with AES-256-GCM** (`lib/crypto.ts`, key = `ENCRYPTION_KEY`), and managed at **/admin/integrations**. For each provider show: status pill (Connected / Not set / Error), masked fields (last 4 chars only), Save, **Test connection** button (real lightweight call), last tested time + result, and link to the provider's dashboard. Every change writes an `AuditLog` row. Settings are read through `getProviderConfig(provider)` with a 60-second in-memory cache (per process; no Redis); if the DB has no value, fall back to an env var of the same name.

| Provider | Purpose | Fields | Test call |
|---|---|---|---|
| OpenRouter | ChatGPT / Claude / Gemini / Grok scans + content | API key, default models per task | list models |
| Perplexity Sonar | Perplexity answers + citations | API key, model (`sonar`), search context (`low`) | 1-token query |
| DataForSEO | Google AI Overviews / AI Mode | login, password, mode per job (live / standard) | user balance endpoint |
| Anthropic (optional) | Direct Claude if not via OpenRouter | API key | 1-token message |
| Stripe | USD subscriptions + one-time audit | secret key, publishable key, webhook secret, price IDs per plan | retrieve account |
| Razorpay International | Alternate gateway (INR + international cards) | key id, key secret, webhook secret, plan IDs per plan | fetch plans |
| Resend | Transactional + Monday brief | API key, from name, from email, reply-to | domains list |
| Gmail SMTP | Email fallback | SMTP user, app password | SMTP verify |
| Google OAuth | Login + Search Console + Business Profile | client id, client secret, enabled scopes | token endpoint check |
| Shopify app | Publish to Shopify stores (feature-flagged) | API key, secret | — |
| WordPress plugin | Publish to WP sites | shared signing secret (auto-generated) | — |
| Cloudflare Turnstile | Bot protection on free check + signup | site key, secret key | siteverify with test token |
| Sentry | Errors | DSN | — |
| PostHog | Analytics | project key, host | — |

**Payment routing:** Admin setting `defaultGateway` per currency/country (default: USD → Stripe, INR → Razorpay). Checkout page lets the user switch gateway if both are enabled. Both gateways write to the same `Subscription`, `Payment`, `Invoice` models. Webhooks are verified by signature and **idempotent** (store provider event id, ignore duplicates). Handle: checkout completed, subscription created/updated/cancelled, payment failed (dunning email + 7-day grace), refund.

---
