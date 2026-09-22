# Change request: make the platform global and multi-industry

The spec in docs/spec/ has been updated. If some phases are already built, apply these changes now before continuing:
1. Data model: add `Industry` and `PlanPrice`; add country, region, city (optional), language, currency, timezone, industryId, isLocalBusiness to `Workspace`; industryId, country, language to `Lead`; move plan prices into `PlanPrice`. Write a migration.
2. Seed ~40 industries (see docs/spec/03-data-model.md).
3. Scan engine: prompts from industry + country + language (+ city only for local businesses); pass locale to every provider.
4. Free-check form: industry + country (city only when the industry is local).
5. Replace /aeo-for-roofers|hvac|plumbers pages with /ai-seo-for/[industry] and /ai-seo/[country].
6. Payments: superseded by docs/UPGRADE_V2.md (Razorpay primary, no INR at launch).
7. Add i18n layer (next-intl), English only at launch.
Run the gates, update docs/PROGRESS.md, then continue with the remaining phases.
