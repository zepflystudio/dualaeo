## 6. Scan engine

- Adapter interface in `engines/types.ts`:
  `query({ prompt, locale: { country, language, city? }, maxTokens })` — pass location to every provider that supports it (DataForSEO location_code + language_code, Perplexity/OpenRouter via system hint) → { text, citations: {url,title}[], usage, raw }`
- Adapters: `openrouter` (model per Engine row: e.g. GPT, Claude, Gemini), `perplexity-sonar`, `dataforseo-ai-overview` (live mode for free check, standard/async mode for weekly jobs with polling).
- Run prompts in parallel with a concurrency limit per provider (p-limit), retries with exponential backoff (max 3), timeout 30s.
- Parsing: exact/fuzzy match of `brandNames` + domain first (no LLM); only ambiguous responses go to a cheap model to extract `{ mentioned, position, competitors[], sentiment }` as strict JSON (Zod-validated).
- Score 0–100: weighted by `Engine.weight`; per result: first mention 1.0, top-3 0.7, mentioned 0.4, described-not-recommended 0.2, absent 0.
- Prompt generation: from `industry + country + language` (+ `city` if `isLocalBusiness`), using the industry's templates in the workspace language (e.g. "best dental clinic in Dubai", "top SaaS CRM for small business", "best CA firm in Jaipur"), then one cheap LLM call to fill up to 50 realistic buyer questions plus one cheap LLM call to produce 50 realistic buyer questions; store as `Prompt` rows.
- Site audit (no AI, near-zero cost): fetch homepage + robots.txt + /llms.txt + sitemap; detect GPTBot / ClaudeBot / PerplexityBot / Google-Extended blocks, JSON-LD types (Organization, LocalBusiness, MedicalOrganization/Physician, LegalService, SoftwareApplication, Product, FAQPage, Service), H1/H2 structure, NAP presence.
- Fix generator (Claude Sonnet via OpenRouter): action plan ranked by impact, then assets: JSON-LD schema (validated), FAQ blocks from lost prompts, llms.txt, page drafts (answer-first, 40–60 word lead answer), GBP posts. Each asset starts as `DRAFT` and creates a `REVIEW` task.

---
