# BrandStudio360 Shopify app

The platform talks to stores through the Admin GraphQL API (`src/lib/publishers/shopify.ts`).
This folder holds the parts Shopify hosts:

- `shopify.app.toml`: scopes, OAuth redirect, webhooks, and the app proxy that serves `/llms.txt`.
- `extensions/brandstudio360-seo`: a theme app embed that prints the JSON-LD stored in `brandstudio360.*` metafields.

Setup once: create a public app in the Shopify Partner dashboard, set the URLs above, run
`shopify app deploy`, then enter the API key and secret in `/admin/integrations` → Shopify app.
Merchants install from their dashboard (Connections → Shopify); the only click Shopify requires
from them is switching the app embed on, which the dashboard links to directly.
