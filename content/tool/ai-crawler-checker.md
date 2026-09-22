---
type: TOOL
slug: ai-crawler-checker
path: /tools/ai-crawler-checker
status: PUBLISHED
metaTitle: "AI Crawler Checker: Is GPTBot Blocked on Your Site?"
metaDescription: "Free AI crawler checker. See whether your robots.txt blocks GPTBot, OAI-SearchBot, ClaudeBot, PerplexityBot, Google-Extended and other AI crawlers."
h1: AI crawler checker
primaryKeyword: ai crawler checker
secondaryKeywords: [check if gptbot is blocked, robots.txt ai crawlers]
intent: tool
schemaTypes: [SoftwareApplication, FAQPage]
humanReviewed: false
related: [/tools/llms-txt-generator, /tools/ai-readiness-checker, /guides/how-to-rank-in-chatgpt]
sources:
  - title: "OpenAI: Overview of OpenAI crawlers"
    url: https://platform.openai.com/docs/bots
  - title: "Google: Google's common crawlers (Google-Extended)"
    url: https://developers.google.com/search/docs/crawling-indexing/google-common-crawlers
  - title: "Perplexity: Perplexity crawlers"
    url: https://docs.perplexity.ai/guides/bots
faq:
  - q: Should I allow GPTBot?
    a: "GPTBot collects training data. Blocking it doesn't stop ChatGPT search from reading you, which uses OAI-SearchBot. Many businesses allow both; publishers with paid content often block GPTBot and allow OAI-SearchBot."
  - q: My robots.txt allows everything but AI tools still can't read my site. Why?
    a: "The block is often elsewhere: a CDN bot-protection setting, a firewall rule or a security plugin that challenges unfamiliar crawlers. robots.txt only covers what crawlers are asked to do, not what your server lets through."
  - q: Does blocking Google-Extended remove me from AI Overviews?
    a: "No. AI Overviews use Google's normal search crawler. Google-Extended controls whether your content is used for Gemini training and grounding."
  - q: How often should I run this check?
    a: "After any change to your CDN, hosting, security plugin or robots.txt, and every few months otherwise. Plugin updates sometimes add bot rules without telling you."
---
This AI crawler checker reads your `robots.txt` and tells you which AI crawlers it allows or blocks, including GPTBot, OAI-SearchBot, ClaudeBot, PerplexityBot and Google-Extended. Blocked crawlers are the most common silent reason a business never appears in AI answers.

[[tool:crawler]]

## How to use it

Enter your domain and run the check. We fetch your `robots.txt` the way a crawler would, apply its rules to each AI user agent we track, and show a table: the crawler, who runs it, what it's used for and whether your rules let it in.

If the tool says your file couldn't be fetched, that's a finding too. Some servers return an error page for `robots.txt`, and crawlers treat that inconsistently.

## The crawlers we check

Each company runs more than one crawler, and they do different jobs. That's why a single "block AI" rule can cost you more than you meant it to.

| Crawler | Company | What it's for |
|---|---|---|
| GPTBot | OpenAI | Collecting training data |
| OAI-SearchBot | OpenAI | ChatGPT search results |
| ChatGPT-User | OpenAI | Pages a user asks ChatGPT to open |
| ClaudeBot | Anthropic | Training and retrieval |
| Claude-User | Anthropic | Pages a user asks Claude to open |
| PerplexityBot | Perplexity | Perplexity's search index |
| Google-Extended | Google | Gemini training and grounding |
| Applebot-Extended | Apple | Apple Intelligence training |
| CCBot | Common Crawl | An open dataset many models train on |
| Amazonbot | Amazon | Alexa and Amazon answers |

The company documentation linked in our sources describes each one.

## What the result means

A green row means your `robots.txt` lets that crawler fetch your homepage. A red row means a rule blocks it, either by name or through a wildcard such as `User-agent: *` with `Disallow: /`.

The row that matters most for most businesses is OAI-SearchBot, since it decides whether ChatGPT search can read your pages. PerplexityBot comes next, because Perplexity shows its sources and sends visitors to them.

Blocking training crawlers like GPTBot or CCBot is a legitimate choice. It's a business decision about your content. Blocking search crawlers usually isn't what anyone intended.

## Why this goes wrong so often

Almost nobody blocks AI crawlers on purpose and then forgets. The usual story is a CDN or security product that added bot protection, a WordPress plugin that shipped a "block AI scrapers" default, or a developer who copied a `robots.txt` from a publisher's site.

Our strong opinion: if you only fix one thing this month, fix this. Every other AI visibility effort assumes the engines can read your site.

The trouble is that nothing tells you it happened. Your site loads fine for visitors, your Google rankings may look normal, and the only symptom is that AI answers describe you from old information or leave you out. We've seen businesses spend months on content while a single wildcard rule kept the engines from reading any of it.

## How to fix what it finds

1. Open your `robots.txt` and find the rule that blocks the crawler. Remove the crawler's name from any `Disallow: /` group, or add a group for it with `Allow: /`.
2. Check your CDN or firewall. Bot-protection settings can challenge crawlers even when `robots.txt` allows them. Look for a verified-bots allowlist.
3. Check security plugins on WordPress. Some block unknown user agents by default.
4. Run this check again, then run the [AI readiness checker](/tools/ai-readiness-checker) for the other things crawlers need, such as content that renders without JavaScript.

While you're in there, consider an `llms.txt` file. Our [llms.txt generator](/tools/llms-txt-generator) writes a draft from your sitemap. And if you want the full order of fixes for ChatGPT specifically, read [how to rank in ChatGPT](/guides/how-to-rank-in-chatgpt).

## Next step

Open doors are the start. To see whether AI tools actually name you once they can read your site, run the free check.

[[checker]]

[[faq]]

[[related]]
