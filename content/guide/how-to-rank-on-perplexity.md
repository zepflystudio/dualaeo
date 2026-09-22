---
type: GUIDE
slug: how-to-rank-on-perplexity
path: /guides/how-to-rank-on-perplexity
status: PUBLISHED
metaTitle: "How to Rank on Perplexity: Getting Cited as a Source"
metaDescription: "How to rank on Perplexity: why it shows its sources, which kinds of pages it tends to cite, how PerplexityBot access works, and what to fix first."
h1: How to rank on Perplexity
primaryKeyword: how to rank on perplexity
secondaryKeywords: [perplexity seo, get cited by perplexity]
intent: learn
schemaTypes: [Article, FAQPage]
humanReviewed: false
related: [/tools/ai-crawler-checker, /guides/how-to-rank-in-chatgpt, /ai-seo-for/saas-companies]
sources:
  - title: "Perplexity: Perplexity crawlers"
    url: https://docs.perplexity.ai/guides/bots
faq:
  - q: How does Perplexity choose its sources?
    a: "It searches the web for each question, reads a set of pages and cites the ones it draws on. It tends to favor pages that answer the question directly and sources that look authoritative for the topic."
  - q: What is PerplexityBot?
    a: "It's the crawler Perplexity uses to build its search index. If your robots.txt or firewall blocks it, Perplexity has less of your content to work with."
  - q: Does Perplexity send traffic?
    a: "It can. Citations are shown as numbered links next to the answer, and people who want detail click them. That makes being cited more valuable than a passing mention."
  - q: Is Perplexity only for research questions?
    a: "No. People use it for recommendations and local questions too, but it's especially popular for research, comparisons and technical topics."
  - q: Do I need a separate strategy for Perplexity?
    a: "Mostly no. The same fundamentals apply. The differences are that citations are visible, so you can see exactly what it reads, and that crawler access for PerplexityBot needs checking separately."
---
To rank on Perplexity, let PerplexityBot crawl your site, publish pages that answer specific questions clearly near the top, and earn a place on the sources Perplexity already cites for your topic. Perplexity shows its sources as numbered links, which makes it the easiest AI engine to learn from. Read its citations and you'll see what it trusts.

[[checker]]

## Why Perplexity is different

Perplexity is built around search. For almost every question, it looks things up, reads a set of pages and writes an answer with numbered citations. Each citation links to the page it drew on.

That has two consequences. First, being cited can send real visitors, because people who want more detail click the sources. Second, you can see exactly what Perplexity relied on, which makes diagnosis far easier than with engines that hide their sources.

People use Perplexity for all kinds of questions, but it's especially popular for research, comparisons and anything technical. Buyers of software, professional services and considered purchases often start there.

## Let PerplexityBot in

Perplexity publishes its crawlers. PerplexityBot builds its search index. A second agent, Perplexity-User, fetches pages when a user's question needs them. If your `robots.txt`, CDN or firewall blocks PerplexityBot, Perplexity has less of your content to cite.

Check it. Our [AI crawler checker](/tools/ai-crawler-checker) reads your `robots.txt` and tells you whether PerplexityBot and the other major AI crawlers are allowed. Then check your CDN or security plugin, since bot protection can block crawlers even when `robots.txt` allows them.

## Understand what it cites

Before changing anything, ask Perplexity the questions your customers ask and read the citations. You'll usually find a mix like this:

- review and comparison sites for the category, such as G2 for software or Healthgrades for doctors
- articles from publications that cover the topic
- pages from businesses that answer the question directly
- community discussions, including Reddit threads
- official sources such as government or standards bodies, for regulated topics

Note which of these appear for your questions, and how often. That's your map. If the same three sites appear for most of your questions, being present and accurately described on those three is worth more than a dozen new blog posts.

## Write pages Perplexity can cite

Perplexity quotes passages. It does that most easily with pages that make a clear claim near a clear heading.

Answer first. Start each section with a direct answer to the question the heading asks. Explanations and caveats come after.

Be specific and checkable. Numbers with sources, named standards, concrete steps and dated information are all easier to cite than general statements. "Our onboarding takes two weeks for teams under fifty" is citable. "Fast onboarding" isn't.

Cover the question someone would actually ask. Perplexity's users often ask long, specific questions. A page titled "How to migrate from X to Y without losing history" matches a real question in a way a generic features page doesn't.

Keep it current. Perplexity favors fresh information for anything that changes, such as prices, versions, regulations and rankings. Date your pages and update them.

## Become a source on the sources

Many Perplexity answers cite third-party pages rather than businesses directly. For a recommendation question, it may cite a review site's ranking or a publication's comparison. Your name appears in the answer because it appears on those pages.

So the work often happens off your site:

- make sure your profiles on the review sites it cites are complete and current
- give writers covering your category what they need, such as screenshots, trial access and clear pricing
- contribute useful expertise or data that publications can reference
- make sure official listings, such as professional registers, are correct

On community sites: read the threads Perplexity cites for your topic. They show what real buyers think and worry about. Don't post in them pretending to be a customer. It breaks the platforms' rules, and a thread exposing it is exactly the kind of source you don't want cited.

## Technical basics

Perplexity reads HTML. If your page's main content only appears after scripts run, it may see almost nothing. Check that your key pages render their text on the server.

Structured data helps engines understand your business and pages, though nobody outside Perplexity knows exactly how much weight it gives it. Add schema that describes your business accurately and matches the visible content.

Make pages fast and stable. Timeouts and errors during a crawl mean a page may not be read at all.

## How Perplexity differs from ChatGPT

Both tools search the web, but they present answers differently, and that changes what's worth doing.

Perplexity cites nearly everything, prominently. ChatGPT often answers without visible sources, especially for questions it can answer from what it already knows. So a page that's quietly shaping ChatGPT's answers may be invisible to you, while on Perplexity you'll see it listed.

Perplexity also tends to cite more sources per answer. That gives more businesses a chance to appear, but it also means a citation carries less weight on its own. Being cited first, or being the source for the key claim in the answer, matters more than being the seventh link.

And Perplexity's users skew toward research. They ask longer questions and follow citations more often. A detailed, well-structured page that answers a complex question fully does especially well there.

## Writing for long questions

Perplexity questions are often long and specific: "what's the best way to migrate a small accounting firm from on-premise servers to Microsoft 365 without losing email history". Few pages match that exactly, so Perplexity pieces an answer together from several.

You can be one of those pieces by writing pages that handle a specific situation end to end. Name the situation in the heading. List the steps. Mention the common problems and how to avoid them. Include the details people forget to ask about, such as time needed, cost drivers and who needs to be involved. A page like that gets cited for dozens of variations of the question.

## Common reasons you're not cited

When we look at why a business isn't cited for a question it should win, the reasons repeat:

- PerplexityBot is blocked, often by a CDN rule nobody remembers adding
- the relevant answer sits deep in a long page with no heading that matches the question
- the page is outdated, and a competitor's page is newer
- the business has no presence on the review or comparison sites that Perplexity cites for the topic
- the page's text loads through scripts and the crawler sees little

Most of these take hours to fix, not months.

## A note on freshness

Perplexity tends to prefer recent pages for questions where the answer changes. A comparison from two years ago loses to one from last month, even if the older one is better written. Review your most important pages every few months, update what's changed and show the date.

## Local businesses on Perplexity

Local questions work too, though Perplexity is less dominant for them than Google. When someone asks for "a pediatric dentist in Plano that takes Cigna", Perplexity will search and cite a mix of directories, review sites and practice pages.

The same local fundamentals apply: consistent name, address and phone across listings, pages that name the areas you serve, and reviews that describe the service. The advantage with Perplexity is that you can see which directories it cites for your area and concentrate on those.

## Measuring Perplexity visibility

Track the same questions regularly, since answers vary. For each, record whether you were cited, whether you were named in the answer text, which competitors appeared and which sources were used.

Watch the sources as closely as the names. If a new site starts appearing in citations for your questions, it's worth finding out why and whether you belong on it.

Perplexity is one of five engines we track on paid plans, and one of three in the free check. Its visible citations make it the best teacher of the five. You can also compare how ChatGPT treats the same questions using our guide on [how to rank in ChatGPT](/guides/how-to-rank-in-chatgpt). Software companies, who tend to get the most from Perplexity, should also read [AI SEO for SaaS companies](/ai-seo-for/saas-companies).

## What we'd do first

If you do one thing this week, ask Perplexity your five most important customer questions and open every citation. You'll learn more about what it trusts in your field from that hour than from any general advice, including this page. Then check PerplexityBot access, and work on being present and accurate on the sources you found.

[[faq]]

[[related]]
