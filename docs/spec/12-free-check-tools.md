## 12. Free check at minimum cost + free tools

The free check and free tools are the lead magnet. Each fresh free check must cost **≤ $0.04** in AI/API spend. The average should land at **≤ $0.015** once the shared cache warms up. The admin sees the real average in Usage & Cost.

### 12.1 Free check recipe (all numbers are admin settings in `AppSetting.freeCheck`, not code)
- **Prompts:**
  - 3 buyer questions built from **deterministic templates**: industry + country (+ city for local industries). No LLM generation for free checks.
  - Examples: "best {industry} in {city}", "who is the most trusted {industry} in {city}", "{industry} near {city} with good reviews". Non-local industries use "best {industry} for {buyer}" templates from `Industry.promptTemplates`.
- **Engines** (defaults; admin can change the list and order):

  | Engine | How it is called | Approx cost per query |
  |---|---|---|
  | Perplexity Sonar | base model, search context `low` | ≈ $0.006 |
  | ChatGPT-class model | cheapest model via OpenRouter, no web plugin | ≈ $0.001 |
  | Google AI Overview | DataForSEO live mode | ≈ $0.002 |

  That totals ≈ $0.027 for a fresh check.
- **Shared cache is the big saver:**
  - The questions are generic (no brand name), so the answer for "best dentist in Miami" is the same for every Miami dentist.
  - Cache key: `sha256(engine + normalizedPrompt + country + city + language)`.
  - TTL: 7 days (admin setting).
  - On a cache hit the engine is not called at all. We only run brand matching on the cached text.
  - Show cache hit rate in the admin.
- **Parsing:**
  - String and fuzzy matching of the business name and domain, plus competitor extraction by regex/NER-lite (capitalized entity lists, numbered lists, domains).
  - **No LLM parsing in the free check.** If a result is ambiguous, mark it "mentioned (unclear)" and do not spend.
- **Site audit:** our own fetcher, no AI cost (12.3).
- **Report text:** fixed templates filled with data. No LLM call.
- **Guards:**
  - Turnstile.
  - 1 check per domain per 30 days (returns the cached report), 3 per email lifetime, 5 per hour per IP.
  - Disposable-email block.
  - `FREE_CHECK_DAILY` spend cap (default $10/day). Over the cap: queue for the next day with the message "Your report will arrive by email".
  - The global kill switch in admin turns the free check off instantly.
- **Upsell inside the report:**
  - The locked "full fix plan" section.
  - Starter/Pro cards (self-serve) with a one-click trial/checkout.
  - An Audit/Growth card (done-for-you) with a "book a call" option (calendar URL from admin settings).

### 12.2 Free tools (search magnets, near-zero cost)
| Tool | Path | Cost | Output |
|---|---|---|---|
| llms.txt generator | `/tools/llms-txt-generator` | $0 | crawl sitemap (≤ 50 URLs) → llms.txt preview + download |
| AI crawler checker | `/tools/ai-crawler-checker` | $0 | parse robots.txt → table of 10 AI bots allowed/blocked + fix snippet |
| Schema generator | `/tools/schema-generator` | $0 | form (business type from `Industry.schemaTypes`) → valid JSON-LD + copy button |
| AI readiness checker | `/tools/ai-readiness-checker` | $0 (optional PSI) | robots + llms.txt + schema + headings + NAP + speed (PageSpeed API if key set) + agentic-readiness checks (labels, semantic HTML, content visible without JS) → score + fix list |
| AI Overview checker | `/tools/ai-overview-checker` | ≈ $0.002 | one keyword + country → does Google show an AI Overview, which sites it cites (DataForSEO); capped by `TOOLS_DAILY` spend cap |

Every tool:
- works without login;
- rate-limits by IP;
- offers "email me this result", which creates a `Lead` with `source=tool:<name>`;
- ends with the full free check CTA.

Tool pages carry SoftwareApplication schema and a how-to section written per the brief.

### 12.3 Safe fetcher (used by the free check, tools and site audit)
`lib/fetch/safeFetch.ts`: server-side fetching of user-supplied URLs must block SSRF.
- **Scheme:** http/https only, ports 80/443 only.
- **Private addresses:** resolve DNS and reject private, loopback, link-local, metadata (169.254.169.254) and IPv6 ULA ranges. Re-check the IP on **every redirect** (max 5 redirects).
- **Limits:** 10 s timeout, 2 MB body cap, gzip bomb guard.
- **Headers:** user agent `<Brand>Bot/1.0 (+https://<domain>/bot)`.
- **Content:** respect `robots.txt` for our own bot. Never execute fetched scripts. Parse HTML with a parser, not regex.
- **Caching:** results cached for 24 h per URL.
- **Tests:** unit tests for private-IP, redirect-to-private, oversized-body and timeout cases.
