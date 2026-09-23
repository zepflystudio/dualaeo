# UI/UX pass — what changed

Seven tasks, in order. Every claim below was checked against a running build,
not read off the source.

## 1. Buy flow

`src/lib/payments/entry.ts` is new. A verified payment now signs the buyer in
instead of leaving them at the sign-in page.

- `prepareCheckoutEntry()` runs after the gateway signature is verified. It
  creates or finds the user and workspace **on the free plan** and mints a
  single-use, five-minute sign-in link.
- Entitlements are untouched by that path. The webhook's `provisionPurchase()`
  is still the only thing that moves the workspace onto the paid plan, so
  spec 13.3's "the webhook is the source of truth" still holds.
- `/api/checkout/verify` returns that link as `next`; the Razorpay handler and
  the mock gateway both follow it.
- `sendBackupSignInEmail()` sends a separate 60-minute link, because the one in
  the redirect is burned on use. The receipt email is unchanged.
- `/checkout/success` is now only the fallback: it shows "Activating your
  account…", refreshes itself, and offers "Continue to setup" once the webhook
  has landed. The "Sign in" button that used to sit there is gone.

Covered by `tests/e2e/buy-flow.spec.ts`.

## 2. Onboarding and the first scan

`/app/onboarding` is new: four steps, each a plain server action, no client JS.

1. Business name and website.
2. Industry and country; the city field only counts for a local industry.
3. Up to three competitors.
4. The tracked questions, rendered from the industry's own prompt templates.

Finishing queues the scan (`QUEUES.weeklyScan`, keyed so a double submit cannot
queue twice). The scan job owns the `ScanRun` row, so nothing writes a second
copy of it.

Step 4 also offers an optional password (`emailAndPassword` is now enabled in
Better Auth) so a buyer never has to wait for an email to get back in.

The dashboard no longer shows empty cards before the first scan: when there is
no finished scan and a queued or running one exists, it explains what is
happening in three lines.

## 3. Header, footer, brand

The header is built from `<details>` elements, so it still ships no client JS:
Free check · Tools (all five) · Solutions (six industries + All industries; four
markets + All locations) · Learn (Guides, Blog, Alternatives, AI visibility
index) · Pricing · Sign in · Free check button. The mobile drawer carries the
same groups; the sticky "Check my AI visibility, free" bar was already there.

The footer keeps its four columns and now prints the legal entity, registered
address and support email from `SiteSetting`.

**"AEO Platform" no longer appears anywhere in the UI**, including the sign-in
page. It was in nine places: the sign-in link, the OG image alt text, the Better
Auth app name, the email templates, the OpenRouter `X-Title`, the Resend
placeholder, two WordPress connection screens, and the WordPress plugin's own
menu (renamed in the PHP so the on-screen instructions stay true).

Every nav link was checked against the database. Two were dead —
`/ai-seo-for/lawyers` and `/ai-seo-for/saas` — and now point at the pages that
exist, `/ai-seo-for/law-firms` and `/ai-seo-for/saas-companies`.

## 4. Pricing

One wide "Start here" card for the $297 audit sits above two named tracks: "Do
it yourself" (Starter, Pro with its Most popular badge) and "We do it for you"
(Growth, Dominate). Grouping comes from `Plan.group` in the database; nothing is
hardcoded.

The duplicate plan cards are gone. The body places them once through
`[[pricing-table]]`; the route now adds only the comparison table, through a new
`afterBody` slot on `PageView`. Cards cap at three per row, stretch to equal
height, and the recommended plan comes first on mobile.

At 390px `/pricing` has no horizontal scroll (measured: 0px overflow).

## 5. Page layout

- `PageView` already rendered one checker per page; it now also skips its
  closing CTA when the body placed an explicit `[[cta]]`, and on
  `/ai-visibility-checker`, where a block pointing back at the page itself was
  the only duplicate left.
- Related links cap at four cards, stretch to equal height, and wrap instead of
  clipping words.
- Order is unchanged: breadcrumb, H1, answer paragraph, checker, body, FAQ,
  related, final CTA.

Verified by counting `[data-testid="free-check-form"]` on every screenshotted
page: exactly one each.

## 6. Free check

- Step 1 asks for the website and nothing else.
- Step 2 returns with industry and country prefilled from the page you were on;
  the city field is there for local trades. It carries no email field.
- Step 3 is the existing progress page.

The two steps are a cookie round-trip, so the form still works with JavaScript
off. Turnstile, the per-IP and per-domain rate limits and the server action are
unchanged. Anonymous leads are stored with an empty email, and the domain and IP
limits still apply to them; the per-email lifetime limit only counts real
addresses.

The email is now asked for at the unlock, where it buys the ranked fix plan and
the PDF — `requestUnlockAction` accepts an address and writes it to the lead.

## 7. Visual check

`scripts/uiux-shots.mjs` shoots six pages at 390px and 1440px and checks, in the
page, what a screenshot cannot prove: horizontal scroll, clipped text, duplicate
checker forms, `h1` count and tap targets under 44px.

Found and fixed:

- Tap targets between 17px and 38px across the nav, footer, breadcrumb, buttons,
  inputs, selects, the currency switcher and the consent banner.
- `/login` had no `h1`.

All twelve shots now pass, with zero horizontal overflow at both widths.

## Results

| Check | Result |
|---|---|
| `pnpm typecheck` | Pass |
| `pnpm lint` | Pass |
| `pnpm test` | Pass |
| `pnpm build` | Pass |
| `pnpm content:lint --strict` | Pass — 67 files, 0 failed |
| `pnpm e2e` | Pass — 22 tests |
| `pnpm perf` | Two budget misses, below |

### E2E fixes along the way

Seven of the existing tests asserted the old behaviour or picked up the new
markup. Four were straightforward updates (the buy flow lands on onboarding, the
checker's step one, the unlock email, the tools selector now scoped to `main`
because the header lists the tools by name). Three were real environment bugs
worth naming:

- `unstable_cache` writes to `.next/cache` and **survives a server restart**, so
  a suite could serve the previous run's prices. Tests that write SQL never call
  `revalidateTag`, so `global-setup` now clears the fetch cache.
- `signInAs` took the newest `Verification` row overall. Checkout now also issues
  a backup link, so it takes the newest row **for that address**.
- Better Auth rate-limits its own endpoints and a whole suite from one IP trips
  it. The limiter stays on; `settleOnUrl` waits it out and reloads.

### Budget misses (not fixed)

`pnpm perf` was run once, as instructed, so these are reported rather than
tuned-and-remeasured:

- `/` — JS 182KB against a 180KB budget (1% over). LCP 2068ms, CLS 0.
- `/guides/geo-vs-aeo-vs-seo` — LCP 2536ms against 2500ms (1.4% over). JS 174KB,
  CLS 0.
- `/ai-seo-for/dentists` passes on all three.

Both are marginal and measured on a cold server under CDP throttling. Worth one
re-measure before treating either as real.

## Screenshots

In `.uiux/` (PNGs are gitignored; `report.json` is committed):

`home-mobile.png` · `home-desktop.png` · `pricing-mobile.png` ·
`pricing-desktop.png` · `ai-visibility-checker-mobile.png` ·
`ai-visibility-checker-desktop.png` · `ai-seo-for-dentists-mobile.png` ·
`ai-seo-for-dentists-desktop.png` · `app-onboarding-mobile.png` ·
`app-onboarding-desktop.png` · `login-mobile.png` · `login-desktop.png`

Regenerate with `node scripts/uiux-shots.mjs http://localhost:3000`.
