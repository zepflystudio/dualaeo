---
type: GUIDE
slug: schema-markup-for-ai-search
path: /guides/schema-markup-for-ai-search
status: PUBLISHED
metaTitle: "Schema Markup for AI Search: Which Types Matter"
metaDescription: "Schema markup for AI search: which structured data types matter for each kind of business, why only visible content should be marked up, and JSON-LD examples."
h1: Schema markup for AI search
primaryKeyword: schema markup for ai
secondaryKeywords: [structured data ai search, json-ld for ai]
intent: learn
schemaTypes: [Article, FAQPage]
humanReviewed: false
related: [/tools/schema-generator, /tools/ai-readiness-checker, /guides/how-to-appear-in-google-ai-overviews]
sources:
  - title: "Google: General structured data guidelines"
    url: https://developers.google.com/search/docs/appearance/structured-data/sd-policies
  - title: "Schema.org: LocalBusiness"
    url: https://schema.org/LocalBusiness
faq:
  - q: Does schema markup help ChatGPT recommend me?
    a: "It helps any tool that reads your page understand what kind of business you are and where you work. Nobody outside the AI companies knows how much weight it gets, so treat it as removing doubt rather than a ranking lever."
  - q: Is JSON-LD better than microdata?
    a: "Google recommends JSON-LD, and it's easier to maintain because it sits in one block rather than being woven through your HTML. Use JSON-LD unless your platform forces something else."
  - q: Do I need schema on every page?
    a: "Your homepage should describe the business. Service, product and article pages benefit from their own markup. Pages like privacy policies don't need anything special."
  - q: Can I add review stars with schema?
    a: "Only for reviews shown on the page and collected in line with the platform's rules. Google restricts self-serving review markup for local businesses on their own sites, so check its guidelines first."
  - q: How do I test my markup?
    a: "Use Google's Rich Results Test or the Schema Markup Validator. Both show syntax errors and missing fields."
  - q: Will schema get me into AI Overviews?
    a: "Google says no special markup is needed for AI features. Schema still helps Google understand your content, but it won't force a citation."
---
Schema markup for AI search is structured data, usually JSON-LD, that tells engines exactly what kind of business you are, where you operate and what each page is about. Use the most specific type that fits, mark up only what's visible on the page, and keep it consistent with your listings. It removes doubt; it doesn't force a recommendation.

[[checker]]

## What schema does for AI tools

When an AI tool reads your homepage, it has to work out a lot from prose and layout. It has to tell a dentist from a dental supplier, an office address from a head office, and opening hours from phone support hours.

Schema answers those questions directly. A block of JSON-LD saying this is a `Dentist` at this address, open these hours, serving these areas, leaves little to guess. Search engines have used it for years to build rich results. AI tools that read pages can use it the same way.

It's worth being clear about the limits. No AI company has published how much weight schema gets in its answers. Google says no special markup is needed for AI Overviews. So don't expect schema to win recommendations on its own. Expect it to make sure the engine understands you correctly, which is the foundation for everything else.

## The visible-content rule

Google's structured data guidelines say markup should describe content that's visible to users on the page. That's the most important rule in this guide.

If your hours aren't on the page, don't put them in the schema. If you don't display reviews, don't mark up a rating. If you only serve three towns, don't list twenty in `areaServed`.

We'd go further than the rules. Markup that says more than the page is a small misrepresentation, and AI tools that compare sources are exactly the readers likely to notice when your schema, your page and your Google profile disagree. Keep all three telling the same story.

## Which types matter for which businesses

Pick the most specific type that fits. Schema.org has a deep hierarchy under `LocalBusiness`, and specific types tell engines more.

| Business | Recommended type |
|---|---|
| Dental practice | Dentist |
| Doctor's practice or clinic | MedicalClinic or Physician |
| Law firm | LegalService, plus Attorney on lawyer pages |
| Accountant | AccountingService |
| Financial adviser | FinancialService |
| Real estate agent | RealEstateAgent |
| Roofer | RoofingContractor |
| HVAC company | HVACBusiness |
| Plumber | Plumber |
| Electrician | Electrician |
| Restaurant | Restaurant |
| Software product | SoftwareApplication |
| IT, consulting or agency | ProfessionalService |
| Online-only business | Organization |

If nothing specific fits, `LocalBusiness` is fine for a business with a public location, and `Organization` for one without.

## What to include

For a local business homepage, the core fields are:

- `name`, exactly as it appears elsewhere
- `address` as a `PostalAddress`, in the same format as your listings
- `telephone`, the same number as your Google profile
- `openingHoursSpecification` or `openingHours`, if shown on the page
- `url` and `logo`
- `areaServed`, listing real places you serve
- `sameAs`, linking to your official profiles on other sites

`sameAs` is underused and worth adding. It connects your site to your Google profile, directory listings and social profiles, which helps engines confirm they're all the same business.

## An example

Here is an illustrative sample for a made-up practice:

```json
{
  "@context": "https://schema.org",
  "@type": "Dentist",
  "name": "Riverside Family Dental",
  "url": "https://example.com",
  "telephone": "+1-555-010-0142",
  "address": {
    "@type": "PostalAddress",
    "streetAddress": "400 River Rd, Suite 2",
    "addressLocality": "Round Rock",
    "addressRegion": "TX",
    "postalCode": "78664",
    "addressCountry": "US"
  },
  "openingHours": ["Mo-Th 08:00-17:00", "Sa 09:00-13:00"],
  "areaServed": ["Round Rock", "Georgetown", "Pflugerville"],
  "sameAs": [
    "https://www.example-directory.com/riverside-family-dental",
    "https://www.example-reviews.com/biz/riverside-family-dental"
  ]
}
```

Every value here should appear on the page itself: the name, the address, the hours and the areas served.

## How AI tools use markup differently from rich results

For years, schema's main visible payoff was rich results: stars, prices, FAQs and event dates shown in Google's listings. Many businesses judge markup by whether it produces those. Google has narrowed several rich result types over time, and some people concluded schema no longer matters.

That misses the other job markup does. Search engines and AI tools use structured data to understand entities: which business this is, what it does, where it is and how it relates to other pages and profiles. That understanding feeds into everything from knowledge panels to how confidently an engine can describe you. None of it shows up as a visible feature, so it's easy to undervalue.

So judge your markup by accuracy and completeness, not by whether it produces stars. A correct, complete block that never shows a visible feature is still doing its job.

## Choosing between similar types

Sometimes two types look right. A cosmetic dentist could be `Dentist` or `MedicalBusiness`. A clinic offering physiotherapy and massage could be `Physiotherapy` or `HealthAndBeautyBusiness`. Pick the one that matches what most customers come to you for, and describe the rest through `Service` markup on the relevant pages.

Don't list several types in one block just to cover every possibility. It blurs the signal. One clear primary type, plus service pages that describe the full range, gives engines a cleaner picture of what you are.

When in doubt, check what the directories for your field call you. If Healthgrades lists you as a dentist and your Google profile's primary category is dentist, your schema should say `Dentist` too. Consistency across sources matters more than finding the perfect type.

## Multi-location businesses

If you have several locations, give each its own page and its own markup. Each location's block should have its own address, phone, hours and `areaServed`, and a `parentOrganization` pointing to the brand. The homepage can describe the organization as a whole.

Don't put every location's address into a single homepage block. An engine trying to answer "dentist in Georgetown" needs to connect that question with one specific location page, and separate blocks make that connection clear.

## People and authors

For professional services, the people matter. A law firm's attorney pages can use `Attorney` or `Person` markup with `jobTitle`, `alumniOf` and `memberOf` for bar associations. A medical practice can describe each clinician with `Physician` and their specialty. Articles can name an `author` who has a profile page of their own.

Keep this factual and matched to what's on the page. Credentials in markup that don't appear in the visible biography are exactly the kind of mismatch to avoid.

## A maintenance checklist

Markup goes stale quietly. Every few months, and whenever something changes:

- check that hours, phone and address still match your Google profile
- remove services you no longer offer and add new ones
- update `sameAs` links if you've joined or left directories
- run the Rich Results Test on your homepage and one service page
- make sure no new plugin has added a second, conflicting block

## Service and page-level markup

Beyond the homepage, give key pages their own markup.

Service pages can use `Service`, with `serviceType`, `provider` pointing to your business, and `areaServed`. This helps an engine connect "dental implants" with your practice specifically.

Articles and guides can use `Article` with `author`, `datePublished` and `dateModified`. Dates matter because engines favor current information for many questions.

FAQ sections can use `FAQPage` when the questions and answers are visible on the page. Google has limited where FAQ rich results appear, but the markup still describes the content clearly.

Software products can use `SoftwareApplication` with `applicationCategory`, `operatingSystem` and `offers` for pricing.

## Common mistakes

Duplicate markup. Several plugins each adding their own business block, with slightly different details, creates conflicting signals. Pick one source.

Generic types. Using `LocalBusiness` when `Plumber` exists throws away useful information.

Stale details. Hours, phone numbers and addresses change. When they do, update the page, the schema and your listings on the same day.

Marking up hidden content. Adding reviews, prices or areas that aren't on the page breaks the guidelines and undermines trust.

Treating it as a hack. Schema describes what's there. It can't make a thin page useful.

## How to add it

The simplest route is to generate a JSON-LD block and paste it into the page inside a `script` tag of type `application/ld+json`. On WordPress, most SEO plugins have a schema section, or you can use a plugin that inserts code into the page head.

Our [schema markup generator](/tools/schema-generator) writes the block for common business types. Paste it in, then test the page with Google's Rich Results Test or the Schema Markup Validator. The [AI readiness checker](/tools/ai-readiness-checker) will show whether markup is detected on your homepage alongside other checks.

## Where schema fits in the bigger picture

Schema is one part of being readable. The others are crawler access, pages that answer questions clearly and consistent details across the web. For Google's AI Overviews specifically, ranking for the search matters far more than markup; our guide on [how to appear in Google AI Overviews](/guides/how-to-appear-in-google-ai-overviews) explains why.

Add accurate schema, keep it current and move on. It's a foundation, not a strategy.

[[faq]]

[[related]]
