# SEO playbook

This playbook appears in Super Admin → SEO → Playbook. The daily, weekly and monthly checklist items come from `checklists.csv`, and the page schedule comes from `content-calendar.csv`.

## Principles
These were proven by DissectMac and adapted to us.
1. **The website does the selling.** Every page answers one search and ends at the free check. Treat each page as a sales rep that works all night.
2. **One page for one search.** Don't write one page and hope it ranks for 20 keywords. The keyword → page map is in SEO → Keywords.
3. **Answer first.** Put a 25–70 word direct answer at the top of every page. Google AI Overviews, ChatGPT and Perplexity lift this part, and we sell exactly this idea, so our own site has to show it working.
4. **Do the boring technical work first:** speed, schema, sitemap, robots, llms.txt, and Search Console + Bing on day one. ChatGPT search leans on Bing, so Bing is not optional.
5. **Directories in one weekend.** It's a one-time effort and the backlinks stay. Write a unique description for each one.
6. **SEO is slow at first.** Expect weeks of near-zero traffic, then it compounds. Keep publishing on schedule, and judge the channel at month 3, not week 3.
7. **Our advantage is data.** Every city or industry page shows real numbers from our scans. That makes it hard to copy and keeps it clear of Google's doorway and scaled-content rules.

## Weekly rhythm (about 6–8 hours a week)
| Day | Work |
|---|---|
| Mon | Check the SEO score. Review the Opportunities list and accept 2 ideas into the calendar. Run seed scans for the next data-gated pages. |
| Tue | Research & brief the next 2 items. Write draft 1. |
| Wed | Edit draft 1 by hand, making it sound like us. Lint, publish, and add internal links. |
| Thu | Write draft 2. Refresh 1 older page. |
| Fri | Edit draft 2 and publish. Check indexing for last week's pages in Search Console. |
| Daily | 10 minutes on the Today page: SEO checklist items. |

## Which page type to create when
- **Industry page:** a new vertical where we have ≥ 10 free checks, or a keyword with clear demand.
- **City page / industry-city page:** only after its data gate passes. Run seed scans first (SEO → Research).
- **Guide:** a question people ask (from Keywords, GSC queries or sales calls) that needs 1,400+ words to answer properly.
- **Blog post:** timely topics, data findings, opinions. Shorter.
- **Alternative page:** when people search "<competitor> alternative". Facts must be verified before publishing.
- **Tool:** when a repeated question can be answered by software in under 30 seconds. Tools earn links on their own.

## Writing quality gate (non-negotiable)
- Every page is written or drafted under `WRITING_RULES.md`.
- It must pass the linter and be edited by a human before publishing. For GUIDE, BLOG and ALTERNATIVE pages the system blocks publishing otherwise.
- If a draft sounds like a chatbot, rewrite it. Don't publish it and plan to fix it later.

## Refreshing
- Refresh 1 page every week, oldest traffic-earning pages first:
  - update facts;
  - add new scan data;
  - add a section that answers a new GSC query;
  - fix links.
- Only change the "updated" date when the content really changed.
- Pages with falling clicks (SEO → Search Console → Dropping) get refreshed first.

## Internal linking rules
- Every new page gets ≥ 3 links from existing related pages on the day it goes live.
- Industry ↔ city ↔ guide ↔ tool pages link to each other. The `[[related]]` block does part of this, and you should add in-text links by hand.
- No orphans. The audit flags them.

## Using Search Console (weekly)
- **Queries with impressions but position 8–30:** write a section on the existing page, or a new page if the intent is different.
- **Pages with a high impressions / low CTR ratio:** rewrite the title and meta description.
- **New pages not indexed after 14 days:** check internal links and request indexing.

## Dogfooding: our own AI visibility
- Once a month, scan our own brand for our top 20 prompts, for example "best AI visibility tool for dentists" or "who can help my business show up in ChatGPT".
- Log the result in Goals.
- If we can't get ourselves recommended, fix that before selling harder.

## Never do this
- Mass-generate pages without data or editing.
- Buy links, use PBNs or link exchanges.
- Publish fake reviews, testimonials or ratings, or use AggregateRating without real reviews.
- Create doorway pages: a city list with a swapped city name.
- Keyword-stuff.
- Hide text.
- Post spam on Reddit, Quora or forums.
- Promise rankings.

## Six-month shape (targets live in Goals and are editable)
| Month | Focus | Pages live (cumulative) |
|---|---|---|
| 1 | Launch pages, directories, Search Console + Bing, seed scans for 10 cities | ~55 indexable |
| 2 | 8 new pages; first industry-city pages; Product Hunt / Show HN | ~65 |
| 3 | 9 new pages; first monthly index report; refresh cycle starts | ~75 |
| 4 | Phase-2 markets (NZ, IE); more industries | ~85 |
| 5 | UAE, Singapore; more industry-city pages that passed the data gate | ~95 |
| 6 | Double down on whatever converts best (Marketing → Funnel) | ~105+ |
