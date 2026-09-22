# Writing rules: every page must read like a person wrote it

Read this whole file before writing or rewriting any page, and again before every new batch. The same text is stored in the DB as the `writing_rules` setting and used as the system prompt for "Draft with AI" in the admin.

Why this matters: Google does not ban AI-assisted text. It does demote pages that add nothing and read like a template. Readers stop trusting a page as soon as it sounds like a chatbot, and they won't buy from it. Our buyers are dentists, lawyers, founders and agency owners, and they spot filler instantly.

## 1. Who is writing, and to whom
- **Voice:** a small team that runs AI visibility scans every day and has seen what makes ChatGPT, Perplexity and Google name one business over another. Plain, direct, a little opinionated. Explain things the way you would to a smart client across a table.
- **Reader:** a business owner or marketer in the US, UK, Canada or Australia. Busy and skeptical, not technical. They want to know three things: am I losing customers to AI answers, why, and what do I do.
- **Spelling:** US English, including on UK/CA/AU pages. On those pages you may use local terms: "solicitor", "GP", "postcode", "Checkatrade".
- Use "we" for our team and "you" for the reader. Use contractions (you're, it's, don't).

## 2. What every page must do
1. **Answer first.** The first paragraph under the H1 answers the page's main question in 25–70 words. Say the thing; don't set the scene.
2. **Be specific.** Use named platforms (Yelp, Avvo, Zocdoc, G2, Checkatrade, hipages), real query examples ("best Invisalign dentist in Austin"), concrete steps and actual file names (`llms.txt`, `robots.txt`). One real example beats three general claims.
3. **Show the mechanism.** Explain *why* AI tools pick who they pick: sources they read, reviews, consistent business details, pages that answer the question, being cited by others. Don't only list tips.
4. **Take a position.** Each page needs at least one clear opinion or trade-off, for example: "If you only do one thing this month, fix your robots.txt." or "Most AI SEO tools track prompts nobody asks. Start with the 10 questions your front desk hears."
5. **Push to one next step.** The next step is the free check (`[[checker]]`). Mention a paid plan only where it fits the reader's situation.

## 3. Sentences and structure
- **Mix sentence lengths.** Some 5 words. Some 25. Never run 4 sentences of similar length in a row.
- Paragraphs are 1–4 sentences, and never more than 90 words.
- **Headings (H2/H3):**
  - Use sentence case ("How ChatGPT picks a dentist", not "How ChatGPT Picks A Dentist").
  - They should describe the section, not tease it.
  - Use colons in headings sparingly.
- **Lists:** use them only for real steps, checklists or comparisons. Don't turn every section into bullets. Don't write every list with exactly three items.
- **Bold:** at most one bold phrase per section. No bold-label bullets like "**Speed:** …" on every line.
- **Punctuation:** em dashes (—) at most once per 250 words; use commas, periods or parentheses. No exclamation marks except in a direct quote. No emojis.
- **Questions:** don't open sections with a rhetorical question and then answer it. Questions belong in the FAQ.
- **Endings:** no summary paragraph at the end ("In conclusion…"). End with the practical next step.

## 4. Patterns that make text sound AI-written (never use)
- **Set-up then twist:** "It's not X, it's Y." / "This isn't just about X — it's about Y." / "X isn't a luxury; it's a necessity."
- **Grand openers:** "In today's fast-paced digital landscape…", "In the ever-evolving world of…", "As AI continues to reshape…"
- **Empty signposting:** "It's important to note that", "It's worth mentioning", "Let's dive in", "Here's the thing", "The best part?", "Spoiler:", "Let that sink in".
- **Stacked transitions at sentence start:** Moreover, Furthermore, Additionally, Ultimately, Notably, Importantly. At most one per page.
- **Reflex triplets:** "fast, reliable, and affordable" in every paragraph.
- **Inflated verbs and adjectives:** delve, leverage, harness, elevate, empower, unlock the power, seamless, robust, cutting-edge, game-changer, transformative, comprehensive, crucial, pivotal, vibrant, meticulous. The full list is in `banned-phrases.txt`; the linter fails on the error list.
- **Hedge stacks:** "may potentially help", "can often sometimes". Say what happens, or say you don't know.
- **Symmetric pairs for rhythm:** "Whether you're a solo dentist or a multi-location group…"
- **Fake intimacy or hype:** "Imagine a world where…", "Picture this:", "Ready to take your business to the next level?"
- **Vague praise of our own product:** instead, show what the report contains.

## 5. Honesty rules (hard rules; breaking them fails review)
- **No invented numbers**: no percentages, "X times more", study results, user counts or revenue figures unless there is a real source in `sources` or the number comes from our own scan data via `[[industry-stats]]`/`[[city-stats]]`. If you need a number and don't have one, rewrite the sentence without it.
- **No fake people or proof**: no testimonials, quotes from clients, case studies, logos, awards, ratings or "trusted by 1,000+ businesses". Example output must be labeled "Illustrative sample".
- **No promises of ranking**: never "guarantee", never "#1 on ChatGPT". Say "improve how often AI tools recommend you".
- **Local pages stay factual**: no invented facts about a city (population, market size, "Miami has 3,000 dentists"). Use the data block, and write about what a business in that city should check and why.
- **Competitor facts**: only what their public site says, with the date checked, written as `[VERIFY: claim — source URL]`. The page stays NEEDS_REVIEW until the admin confirms. Never disparage.
- **Regulated industries**: for medical, dental, legal and financial pages, add one sentence reminding readers that their profession's advertising rules apply, and that AI visibility work never includes fake reviews or unverifiable claims. Don't give legal or medical advice.

## 6. Page file format
Each page is `content/<type-lowercase>/<slug>.md`. Frontmatter uses a simple YAML subset:
- one-line values only;
- quote strings that contain a colon;
- arrays are either inline `[a, b]` or `- item` lines;
- FAQ and sources are lists of maps.

```yaml
---
type: GUIDE
slug: how-to-rank-in-chatgpt
path: /guides/how-to-rank-in-chatgpt
status: PUBLISHED
metaTitle: "How to Rank in ChatGPT: What Actually Moves the Needle"
metaDescription: "ChatGPT recommends businesses it can verify across many sources. Here is what it reads, what to fix first, and how to check where you stand today."
h1: How to rank in ChatGPT
primaryKeyword: how to rank in chatgpt
secondaryKeywords: [get recommended by chatgpt, chatgpt seo, show up in chatgpt]
intent: learn
schemaTypes: [Article, FAQPage, BreadcrumbList]
industry:
market:
city:
humanReviewed: false
related: [/guides/how-to-get-recommended-by-chatgpt, /tools/ai-crawler-checker, /ai-visibility-checker]
sources:
  - title: "OpenAI: Overview of OpenAI crawlers"
    url: https://platform.openai.com/docs/bots
faq:
  - q: How long does it take to show up in ChatGPT?
    a: "Changes to your site can be picked up within weeks once crawlers can reach it, but answers also depend on what other sites say about you, which takes longer."
---
First paragraph = the 25–70 word answer.

[[checker]]

## First H2 …
```

Body rules:
- Do not repeat the H1 in the body.
- Use at least 3 internal links as markdown links to our own paths.
- The FAQ lives in frontmatter; `[[faq]]` in the body shows where it renders.
- Shortcodes: `[[checker]]`, `[[pricing-table]]`, `[[faq]]`, `[[industry-stats]]`, `[[city-stats]]`, `[[cta:audit]]`, `[[cta:starter]]`, `[[related]]`.

**Minimum words (body text, excluding frontmatter):**

| Type | Min words |
|---|---|
| HOME | 700 |
| CORE | 400 |
| SERVICE | 900 |
| TOOL | 600 |
| INDUSTRY | 1100 |
| COUNTRY | 900 |
| CITY | 500 |
| INDUSTRY_CITY | 500 |
| GUIDE | 1400 |
| BLOG | 1000 |
| ALTERNATIVE | 900 |
| REPORT | 600 |
| HUB | 150 |
| LEGAL | 400 |

Write what the topic needs; don't pad to reach the number.

## 7. Write → check → rewrite loop (do this for every page)
1. **Plan.** Read the page brief. Note the one question the page answers, the reader, the opinion you'll take, and the 2–3 concrete examples you'll use.
2. **Draft** the whole page.
3. **Lint.** Run `node scripts/content-lint.mjs content/<type>/<slug>.md --strict`.
4. **Self-review.** Score the page against the rubric below. Be harsh; score what is on the page, not what you intended.
5. **Rewrite.** If the lint fails or any rubric line scores below 2, rewrite the flagged paragraphs. Don't tweak single words: rewrite the paragraph from the reader's point of view. Then go back to step 3.
6. **Stop condition.** After 3 rewrite rounds, if the page still fails, keep the best version, set `status: NEEDS_REVIEW` and list the problem in `docs/PROGRESS.md`. Don't weaken the linter or the rules.

**Self-review rubric** (0–2 each; the page needs ≥ 14/16 and no zeros):

| # | Question | 2 = yes |
|---|---|---|
| 1 | Does the first paragraph answer the main question without warm-up? | |
| 2 | Is there at least one specific, checkable example (named platform, real query, file, step)? | |
| 3 | Does the page explain *why*, not just *what*? | |
| 4 | Is there a clear opinion or trade-off a real expert would state? | |
| 5 | Read aloud: does the rhythm vary, and would a person actually say these sentences? | |
| 6 | Zero invented numbers, people, reviews or promises? | |
| 7 | Could this paragraph set appear unchanged on a competitor's site? (2 = no, it's clearly ours) | |
| 8 | Does the reader know exactly what to do next? | |

## 8. Quick before/after
- ❌ "In today's rapidly evolving digital landscape, it's crucial for dentists to leverage AI to stay ahead of the competition."
- ✅ "Ask ChatGPT for the best implant dentist in your town. If you're not in the answer, the patients who asked went to someone who was."

- ❌ "Our comprehensive platform seamlessly empowers businesses to unlock their full AI visibility potential."
- ✅ "The report shows which questions you win, which you lose, and the three businesses AI names instead of you."

- ❌ "It's not just about rankings — it's about being recommended."
- ✅ "Ranking on page one and being the name ChatGPT gives are now two separate jobs."
