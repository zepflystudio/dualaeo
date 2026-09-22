---
type: GUIDE
slug: llms-txt-guide
path: /guides/llms-txt-guide
status: PUBLISHED
metaTitle: "What Is llms.txt? A Plain Guide With an Example"
metaDescription: "What llms.txt is, where the proposal came from, which tools support it and which don't, how to write one for a business site, and what it can't do for you."
h1: llms.txt explained
primaryKeyword: llms.txt
secondaryKeywords: [llms.txt example, what is llms.txt]
intent: learn
schemaTypes: [Article, FAQPage]
humanReviewed: false
related: [/tools/llms-txt-generator, /tools/ai-crawler-checker, /guides/how-to-rank-in-chatgpt]
sources:
  - title: "The /llms.txt file proposal"
    url: https://llmstxt.org/
faq:
  - q: What is llms.txt?
    a: "A plain text file at the root of a website, written in Markdown, that tells AI tools what the site is about and links to its most useful pages with a short note on each."
  - q: Does ChatGPT use llms.txt?
    a: "OpenAI hasn't said it does. Some AI products and developer tools read the file, but none of the major answer engines has confirmed using it to decide what to say."
  - q: Is llms.txt the same as robots.txt?
    a: "No. robots.txt tells crawlers what they may fetch. llms.txt suggests what's worth reading and describes it. You still need robots.txt to allow AI crawlers for llms.txt to matter."
  - q: What is llms-full.txt?
    a: "A companion file some sites publish that contains the full text of key pages in Markdown, so a tool can read everything in one request. It's optional."
  - q: Can llms.txt hurt my site?
    a: "Not if it's accurate. The only risk is publishing out-of-date or wrong information, so update it when your main pages change."
  - q: How long should it be?
    a: "Short. For most businesses, ten to thirty links with one-line notes is plenty. The point is to highlight the best pages, not list every URL."
---
llms.txt is a plain text file at the root of your website that tells AI tools what your site is about and points them to your most useful pages, each with a short description. It's a proposed standard, not an agreed one. Adding one is cheap and harmless, but on its own it won't make ChatGPT recommend you.

[[checker]]

## Where the idea came from

The proposal was published at llmstxt.org by Jeremy Howard of Answer.AI in 2024. The reasoning was practical. Websites are built for people, with navigation, scripts, ads and layout that make them awkward for language models to read. A short, structured file could give a model the essentials in one go.

The proposal describes a Markdown file at `/llms.txt` with a specific shape: a title, a short summary, optional notes, then sections of links with descriptions. It also suggests publishing clean Markdown versions of key pages, and some sites add a companion `llms-full.txt` with the full text of those pages.

That's it. There's no registry, no validation service and no guarantee that anyone reads the file.

## Who actually uses it

This is where a lot of advice gets ahead of the evidence, so we'll be plain about it.

Some AI products and developer tools do read `llms.txt`. It's popular with software documentation, where coding assistants benefit from a clean map of the docs. Several documentation platforms can generate one automatically.

The major answer engines are a different story. As of our last review, OpenAI, Google, Anthropic and Perplexity hadn't said they use `llms.txt` when deciding what to include in answers. Their crawlers read your normal pages. Their published guidance is about crawler access and page quality, not this file.

So treat claims that `llms.txt` will "get you into ChatGPT" with caution. Nobody can show that.

## Why we still recommend it

Given all that, why bother? Three reasons.

It's cheap. A useful file takes half an hour to write and a minute to upload. There's no ongoing cost beyond updating it when your main pages change.

It's harmless. An accurate file can't hurt you. It doesn't block anything, override anything or replace anything.

It forces useful thinking. Writing a one-line description of each important page, in the words a customer would use, shows you quickly which pages are vague, missing or out of date. That exercise often leads to fixes that matter far more than the file.

Our position: add one, keep it accurate, and spend the real effort elsewhere.

## The format

A basic `llms.txt` looks like this. The example is an illustrative sample for a made-up accounting firm.

    # Northgate Accounting

    > Accounting and tax firm in Leeds for contractors, freelancers and small limited companies. Fixed monthly fees.

    Northgate is a small practice. We don't do audit work or large company accounts.

    ## Services
    - [Accounting for contractors](https://example.com/contractors): IR35, limited company setup, monthly fixed fee
    - [Self-assessment tax returns](https://example.com/self-assessment): who needs one, deadlines, what we need from you
    - [Bookkeeping](https://example.com/bookkeeping): monthly bookkeeping for small limited companies

    ## About
    - [Fees](https://example.com/fees): what each service costs and what's included
    - [Our team](https://example.com/team): qualifications and who does what
    - [Contact](https://example.com/contact): address, hours, how to book a call

    ## Optional
    - [Guides](https://example.com/guides): articles on tax deadlines and allowances

The parts, in order:

1. A single H1 with the name of the site or business.
2. A blockquote with a one-sentence summary.
3. Optional plain paragraphs with anything important that doesn't fit elsewhere, such as what you don't do.
4. H2 sections containing lists of links, each with a short note after a colon.
5. An optional section, conventionally called "Optional", for links a tool can skip if it's short on space.

## How to write a good one

Start with the pages you'd send a new customer to. For a local business that's usually the homepage, each main service, each location, pricing, the team page and contact. For a software product, add documentation, integrations, pricing and your main comparison pages.

Write each note as an answer. "Invisalign for adults: cost, number of visits, who it suits" tells a reader what the page answers. "Our Invisalign page" tells them nothing.

Use your customers' words. If patients say "teeth straightening" rather than "orthodontic treatment", use theirs.

Say what you don't do. A line like "we don't handle audits" saves everyone time and helps any tool give accurate answers about you.

Keep it short. The file is a highlight reel. If you find yourself listing every blog post, stop and pick the few that matter.

Keep it true. Every claim in the file should match your site. An out-of-date price or a service you've stopped offering is worse than no file.

## Publishing and checking it

Save the file as `llms.txt`, plain text, UTF-8. Upload it so it loads at `https://yourdomain.com/llms.txt`. On most hosting you can upload it to the site's root folder. On WordPress, a file manager plugin or your host's file manager works, and some SEO plugins can serve it for you.

Open the address in a browser to confirm it loads as text. Then check that your `robots.txt` doesn't block AI crawlers, or the file is moot. Our [AI crawler checker](/tools/ai-crawler-checker) tests that.

If you'd rather not write it by hand, our [llms.txt generator](/tools/llms-txt-generator) reads your sitemap and drafts a file you can edit.

## llms.txt for different kinds of sites

The right file looks different depending on what you run.

A local service business needs a short file. List the homepage, each main service, each location, pricing if you publish it, and contact details. The notes should say what each page answers for a customer. Ten to fifteen links is typical.

A software company benefits most. Coding assistants and developer tools are the heaviest readers of `llms.txt` today. List your documentation sections, API reference, quick-start guide, integrations and pricing, and consider publishing clean Markdown versions of the docs so tools can read them without the site's layout. This is where the format earns its keep.

A publisher or content site has a different problem: too many pages. Pick your cornerstone articles and category pages, not every post. The file should describe what the site covers and where the best material is.

## Should you publish llms-full.txt?

Some sites publish a second file, `llms-full.txt`, containing the full text of their key pages in one Markdown document. The idea is that a tool can read everything important in a single request.

For documentation, it can be useful. For a small business site, it's usually unnecessary. Your pages are few and short enough that a tool can read them directly. If you do publish one, generate it automatically from your pages so it never drifts out of date. A hand-maintained copy of your whole site is a chore that nobody keeps up.

## A quick test of your draft

Before publishing, read the file as if you'd never heard of the business. You should be able to answer three questions from it alone: what the business does, who it's for, and where to go for the most common questions. If any of those are unclear, the notes need work.

Then click every link. Broken links and redirects are easy to miss when you write the file from memory, and a file full of dead links tells a reader the site isn't looked after.

## Common mistakes

Listing everything. A file with hundreds of links is just a worse sitemap.

Vague notes. "Services", "Learn more" and "Click here" give a reader nothing.

Marketing copy. "The best accountants in Yorkshire" is a claim, not a description. Say what the page covers.

Forgetting to update it. Services change, prices change, pages move. Put a reminder in your calendar to check the file whenever you change your main pages.

Treating it as the main event. If your crawler access is broken or your pages don't answer customers' questions, `llms.txt` won't help. Fix those first.

## What matters more

If you have limited time, these do more for AI visibility than `llms.txt`:

- allowing AI crawlers like OAI-SearchBot and PerplexityBot in `robots.txt` and at your CDN
- making sure your pages render their main text without JavaScript
- writing pages that answer customers' questions in the first paragraph
- keeping your name, address and phone consistent across listings
- earning honest reviews and mentions on the sites AI tools cite for your field

Our guide on [how to rank in ChatGPT](/guides/how-to-rank-in-chatgpt) puts all of these in order. Do those, add a tidy `llms.txt` as a finishing touch, and you've covered what's in your control.

[[faq]]

[[related]]
