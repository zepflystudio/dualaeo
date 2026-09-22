---
type: GUIDE
slug: how-to-appear-in-google-ai-overviews
path: /guides/how-to-appear-in-google-ai-overviews
status: PUBLISHED
metaTitle: "How to Appear in Google AI Overviews: A Practical Guide"
metaDescription: "How to appear in Google AI Overviews: why Google cites pages that already rank, how to write answer-first sections, and where schema and freshness fit."
h1: How to appear in Google AI Overviews
primaryKeyword: how to appear in google ai overviews
secondaryKeywords: [ai overview optimization, get cited in ai overviews]
intent: learn
schemaTypes: [Article, FAQPage]
humanReviewed: false
related: [/tools/ai-overview-checker, /guides/ai-overviews-traffic-drop, /guides/schema-markup-for-ai-search]
sources:
  - title: "Google Search Central: AI features and your website"
    url: https://developers.google.com/search/docs/appearance/ai-features
faq:
  - q: Can I opt in to AI Overviews?
    a: "There's no opt-in. Google chooses which pages to cite. Pages need to be indexed and eligible to show a snippet in Search, and Google says there's no special markup required."
  - q: Do AI Overviews only cite top-ranking pages?
    a: "Mostly they cite pages that already rank well for the search or closely related searches, but not always the top result. A clear, direct answer on a page that ranks on the first page has a good chance."
  - q: Does structured data get me into AI Overviews?
    a: "Google says no special schema is needed. Structured data still helps Google understand your pages and business, so it's worth having, but it won't force a citation."
  - q: Why does my keyword show an AI Overview sometimes and not others?
    a: "Google decides per search, and it varies by location, device and time. Commercial and local searches often show a map pack or ads instead."
  - q: Can I stop Google from using my content in AI Overviews?
    a: "Google's controls for snippets, such as nosnippet, also apply to AI features. Using them will limit how your pages appear in regular results too, so weigh that carefully."
---
To appear in Google AI Overviews, first rank on page one for the search, because Overviews mostly cite pages that already do. Then make the relevant section answer the question in its first two or three sentences, keep the page current and make sure Google can read it. There's no special markup that forces a citation.

[[checker]]

## How AI Overviews choose sources

AI Overviews are summaries Google writes at the top of some search results. Next to or below the summary, Google links to the pages it drew on. Those links are the citations, and being one of them is what "appearing" in an AI Overview means for a business.

Google's own documentation says the same rules apply as for regular Search. To be eligible, a page has to be indexed and able to show a snippet. There's no extra requirement and no special schema. That's worth taking at face value.

In practice, the pages cited overwhelmingly come from the results Google already ranks for that search or closely related ones. Overviews aren't a separate index. They're a new way of presenting what Google already considers relevant. So the first question for any keyword is simple: do you rank for it at all?

## Rank for the search first

If your page is on page three, work on classic SEO for that page before anything else. That means a clear title and heading that match the search, content that covers the topic properly, internal links from your other pages, and enough reputation that Google trusts the site.

For local businesses, remember that many commercial searches don't show an Overview at all. "Plumber near me" tends to show the map pack. For those searches, your Google Business Profile matters more than any page. Overviews appear more often on questions: how much, how long, what's the difference, should I.

Use our [AI Overview checker](/tools/ai-overview-checker) to see whether a search shows an Overview in your country, and which sites it cites. Try several phrasings. The results can differ a lot with small changes in wording.

## Put the answer in the first sentences

Once you rank, the next job is making your page easy to quote. Look at the cited pages for a search and you'll usually find a short, direct passage near a heading that mirrors the question. That passage is what Google summarizes.

Write each important section like this. A heading that matches the question, then two or three sentences that answer it plainly, then the detail. For example:

- Heading: "How much does a root canal cost in Denver?"
- First sentences: "Most root canals at our practice cost between X and Y before insurance, depending on the tooth. Molars cost more because they have more canals. Most PPO plans cover part of the cost."

Replace X and Y with your real figures, and date the page. If you can't publish prices, explain what drives the cost instead. The point is to answer rather than deflect.

Avoid long introductions. A section that opens with "Many patients wonder about dental care costs..." gives Google nothing to use in the first sentence, and it gives readers a reason to leave.

## Structure and markup

Structure helps Google see which part of the page answers which question.

Use real headings. H2s and H3s that describe their sections, in a sensible order, make it easy to match a passage to a question.

Use lists and tables where the content is a list or a comparison. Steps, requirements and side-by-side options are often summarized directly.

Add structured data that describes your business and your pages. Google says it isn't required for AI features, and it won't force a citation, but it helps Google understand who you are and what the page is about. Our guide to [schema markup for AI search](/guides/schema-markup-for-ai-search) covers which types matter for which businesses. Only mark up what's visible on the page.

## Keep it fresh

Overviews often deal with prices, rules, dates and recommendations, all of which go stale. Pages that look maintained seem to do better for those questions.

Put a visible "last updated" date on pages where timing matters, and mean it. Update prices, rules and staff details when they change. If a page is out of date and you can't fix it, it may be better to remove the old information than leave it.

Don't fake freshness by changing the date without changing the content. It doesn't help readers, and there's no reason to think it helps with Google either.

## Make sure Google can read you

This sounds obvious, but it catches many sites. Check that:

- the page is indexed, using the URL Inspection tool in Search Console
- the main text is in the HTML, not loaded only by scripts
- nothing in `robots.txt` or a meta tag blocks Googlebot or prevents snippets
- the page loads reasonably fast on mobile

The [AI readiness checker](/tools/ai-readiness-checker) tests several of these at once.

A note on Google-Extended: that's a separate control for whether Google can use your content for Gemini training and grounding. It doesn't affect AI Overviews, which use Google's normal search crawler. Blocking Google-Extended won't remove you from Overviews.

## Which searches show AI Overviews

Overviews don't appear everywhere. From what we see across our scans, they show up most for informational questions: how something works, how much it costs, how long it takes, what the difference is between two options. They show up less for searches with clear buying intent, like "emergency plumber near me", where Google prefers the map pack and ads.

That shapes where to spend effort. A dental practice probably won't get an Overview citation for "dentist near me". It has a real chance for "how long does Invisalign take for adults" or "does insurance cover dental implants". Those questions are asked by people who will need a dentist soon, and a practice cited as the source earns attention early.

Make a list of the informational questions your customers ask before they're ready to buy. Check which ones show Overviews. Those are your targets.

## Local businesses and AI Overviews

Local businesses sometimes assume Overviews don't matter to them. For the final "near me" search, that's often true. For the research before it, it isn't.

A homeowner deciding whether to repair or replace a furnace reads before they call. A patient comparing treatments reads before booking. If your page answers those questions well and ranks locally, it can be the source Google quotes for people in your area. Add your city or region to headings and examples where it fits naturally, since Google tailors many results by location.

## What to do when a competitor is cited

Open the cited page and find the passage that matches the Overview. Ask what it does that yours doesn't. Usually it's one of these:

- it answers in the first sentence while yours builds up to it
- its heading matches the search wording while yours is clever or vague
- it includes a specific number, list or step that yours leaves out
- it's more current
- it ranks higher, and the rest is secondary

Then fix the gap on your own page. Don't copy their text. Answer the question better than they do, with your own facts and your own experience.

## Measuring AI Overview visibility

Search Console doesn't report AI Overview citations separately. Clicks from links in Overviews are counted with regular web results. So you need to check the searches themselves.

Pick the questions that matter, check them regularly in the countries you serve, and note whether an Overview appears and whether you're cited. Over a few weeks you'll see which pages are gaining and which competitors keep appearing. Paid plans do this weekly for every question you track.

If your traffic has fallen since Overviews started appearing for your searches, our guide to the [AI Overviews traffic drop](/guides/ai-overviews-traffic-drop) explains how to confirm the cause in Search Console and what to change.

## The short version, in six steps

1. Check whether the search shows an Overview and who it cites.
2. Rank on the first page for that search.
3. Answer the question in the first sentences of a clearly headed section.
4. Keep the page current and readable without scripts.
5. Add accurate structured data.
6. Track the searches over time, not once.

Google is one engine among several. ChatGPT and Perplexity choose sources differently, and your customers use all of them. The free check shows where you stand across three.

[[faq]]

[[related]]
