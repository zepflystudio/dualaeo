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
| Razorpay International | **Primary gateway** — international cards in USD/GBP/CAD/AUD/EUR/AED; subscriptions + one-time orders | key id, key secret, webhook secret, mode (test/live) | fetch plans |
| Stripe (optional, off by default) | Second gateway if Razorpay is not approved for a currency | secret key, publishable key, webhook secret | retrieve account |
| Resend | Transactional + Monday brief | API key, from name, from email, reply-to | domains list |
| Gmail SMTP | Email fallback | SMTP user, app password | SMTP verify |
| Google OAuth | Login + Search Console + Business Profile | client id, client secret, enabled scopes | token endpoint check |
| Shopify app | Publish to Shopify stores (feature-flagged) | API key, secret | — |
| WordPress plugin | Publish to WP sites | shared signing secret (auto-generated) | — |
| Cloudflare Turnstile | Bot protection on free check + signup | site key, secret key | siteverify with test token |
| Sentry | Errors | DSN | — |
| PostHog | Product analytics | project key, host | — |
| Google Analytics 4 | Site analytics (loaded after consent) | measurement ID, Measurement Protocol API secret | send debug event |
| Google Search Console | SEO tab data (queries, pages, index status) | uses Google OAuth row + property URL | list sites |
| Bing Webmaster Tools | Verification + URL submission | site verification code, API key | quota endpoint |
| IndexNow | Instant indexing ping (Bing, Yandex, etc.) | key (auto-generated, served at /{key}.txt) | ping own homepage |
| Search engine verification | Meta tags for Google, Bing, Yandex, Pinterest | verification strings | — |
| PageSpeed Insights API | Speed checks in SEO tab + free tools | API key | run on homepage |

**Payment routing:** Razorpay International is the default for every currency. Stripe is an optional adapter (`PaymentProvider` interface, spec 13) that the admin can enable per currency. Both write to the same `Subscription`, `Payment`, `Invoice` models. Webhooks are verified by signature and **idempotent** (store provider event id, ignore duplicates). Full Razorpay flow, fallback billing mode and entitlements: **spec 13**.

**Rule for every provider:** keys are entered only in the Super Admin UI, stored encrypted, never sent to the browser (except public keys: Razorpay key id, Turnstile site key, GA measurement ID), never logged, masked in UI. Every provider row also shows: which features depend on it, last used, calls + spend this month, and an "In use / Not needed yet" hint.
