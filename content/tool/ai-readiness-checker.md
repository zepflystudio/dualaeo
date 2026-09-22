---
type: TOOL
slug: ai-readiness-checker
path: /tools/ai-readiness-checker
status: PUBLISHED
metaTitle: "AI Readiness Checker: Is Your Website Ready for AI Search?"
metaDescription: "Free AI readiness checker. One score for crawler access, llms.txt, schema, headings, page text without JavaScript, landmarks, form labels and mobile speed."
h1: AI readiness checker
primaryKeyword: ai readiness checker
secondaryKeywords: [is my website ai ready, ai search readiness]
intent: tool
schemaTypes: [SoftwareApplication, FAQPage]
humanReviewed: false
related: [/tools/ai-crawler-checker, /tools/schema-generator, /guides/how-to-rank-in-chatgpt]
faq:
  - q: What is a good AI readiness score?
    a: "Aim to pass every check you control. The score is a checklist, not a competition, and a site that passes everything can still be left out of AI answers if other sites don't mention it."
  - q: Why does content visible without JavaScript matter?
    a: "Many AI crawlers fetch the page and read the HTML without running scripts. If your text only appears after JavaScript runs, those crawlers see an almost empty page."
  - q: Does the checker look at every page on my site?
    a: "No. It checks your homepage in depth, plus your robots.txt, sitemap and llms.txt. Run it on a service page too if you want to test that page's structure."
  - q: My site passes but I'm still not named by ChatGPT. Why?
    a: "Readiness means engines can read and understand you. Being recommended also depends on reviews, listings and mentions on other sites. The free AI visibility check shows what the engines actually say."
---
This AI readiness checker gives your website one score for how easily AI tools can read and understand it. It tests crawler access, `llms.txt`, schema, your sitemap, headings, page text without JavaScript, landmarks, form labels and mobile speed, then lists the fixes in order.

[[tool:readiness]]

## How to use it

Enter your homepage address. The checker fetches the page the way a simple crawler does, without running JavaScript, and reads your `robots.txt`, sitemap and `llms.txt` alongside it. In a few seconds you get a score out of 100 and a list of checks, each marked pass or fail with a one-line fix.

Run it again on your most important service page. Homepages are often well built while the pages that answer buyers' questions are not.

## What each check looks for

The checks carry different weights, because some problems matter far more than others.

| Check | Why it matters |
|---|---|
| AI crawlers can read the site | If `robots.txt` blocks them, nothing else counts |
| Structured data on the homepage | Tells engines what kind of business you are and where |
| An `llms.txt` file | A plain-language map of your key pages |
| A sitemap | Helps crawlers find every service page |
| One H1 that says what you do | The clearest single statement of the page's topic |
| Title and meta description | What engines and people see before they click |
| Text visible without JavaScript | Many AI crawlers don't run scripts |
| Semantic landmarks | Lets agents tell navigation from content |
| Form fields have labels | Lets AI agents fill in your contact or booking form |
| Mobile speed | Slow pages get fetched less and abandoned more |

## What the result means

The score is a checklist, not a ranking. Two sites with the same score can have completely different problems, so read the failed checks rather than the number. A site that fails only the speed check is in far better shape than one that fails only the crawler check, even though the first scores lower on paper in some cases.

Weighting follows impact. A blocked crawler costs you the most points because it makes the rest irrelevant. Text that only appears after JavaScript runs is next, since the crawler sees an empty page. Missing labels on a form cost less, but they matter more each month as AI agents start booking appointments and filling in quote requests on people's behalf.

A perfect score doesn't mean AI tools will recommend you. It means they can read you. Recommendation depends on what other sites say about your business, which this checker can't see.

## How to fix what it finds

Work through the failures in this order:

1. Crawler access. Open `robots.txt` and remove any rule blocking OAI-SearchBot, PerplexityBot or the other AI user agents. The [AI crawler checker](/tools/ai-crawler-checker) shows exactly which rule is the problem.
2. Page text without JavaScript. If your site builder renders everything in the browser, ask your developer about server-side rendering, or move key text into the HTML.
3. Structured data. Add JSON-LD for your business type. The [schema markup generator](/tools/schema-generator) writes it for you.
4. Headings, title and description. One H1 that names your service and your area, and a description that reads like an answer.
5. `llms.txt` and sitemap. Both take minutes. Our [llms.txt generator](/tools/llms-txt-generator) drafts the first.
6. Landmarks and form labels. Usually a small template change for your developer.

Speed is last on the list on purpose. It matters, but a fast page that crawlers can't read helps no one. For how these fixes fit into getting named by ChatGPT, see [how to rank in ChatGPT](/guides/how-to-rank-in-chatgpt).

## Next step

Readiness is the part you control on your own site. To see whether AI tools already recommend you, and who they name instead, run the free check.

[[checker]]

[[faq]]

[[related]]
