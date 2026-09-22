---
type: GUIDE
slug: ai-overviews-traffic-drop
path: /guides/ai-overviews-traffic-drop
status: PUBLISHED
metaTitle: "AI Overviews Traffic Drop: How to Confirm and Respond"
metaDescription: "Lost traffic since AI Overviews appeared? How to confirm the cause in Search Console, which pages are usually hit, and what to change to win back attention."
h1: The AI Overviews traffic drop
primaryKeyword: ai overviews traffic drop
secondaryKeywords: [zero click search, traffic drop ai overviews]
intent: learn
schemaTypes: [Article, FAQPage]
humanReviewed: false
related: [/tools/ai-overview-checker, /guides/how-to-appear-in-google-ai-overviews, /services/ai-seo-audit]
sources:
  - title: "Google Search Console Help: Performance report"
    url: https://support.google.com/webmasters/answer/7576553
faq:
  - q: How do I know if AI Overviews caused my traffic drop?
    a: "Look for pages where impressions held steady or rose while clicks fell, on searches that now show an AI Overview. That pattern points to people getting their answer without clicking."
  - q: Does Search Console show AI Overview data?
    a: "Not as a separate report. Clicks and impressions from AI Overviews are counted with regular web results, so you have to infer the effect by comparing periods and checking the searches."
  - q: Which pages lose the most traffic?
    a: "Informational pages that answer simple questions tend to lose most, because the Overview answers them directly. Pages that help people take action, compare options or buy tend to hold up better."
  - q: Should I block Google from using my content in Overviews?
    a: "You can limit snippets with nosnippet controls, but that also affects your regular search listings. For most businesses, being cited is better than being absent."
  - q: Is the lost traffic gone for good?
    a: "Some of it, for simple questions. But being cited in the Overview keeps your name in front of searchers, and pages built for decisions rather than definitions can still earn clicks."
---
If your traffic dropped after Google started showing AI Overviews for your searches, confirm it first: in Search Console, look for pages whose impressions held while clicks fell, on searches that now show an Overview. Then respond by getting cited in the Overview, building pages for decisions rather than definitions, and capturing the brand searches that follow.

[[checker]]

## Is it AI Overviews at all?

Traffic drops have many causes, and AI Overviews get blamed for some they didn't cause. Before changing anything, rule out the usual suspects:

- a Google core update around the same time
- technical problems such as pages dropping out of the index, redirects breaking or robots rules changing
- seasonal demand, which shows up clearly if you compare with the same period last year
- a competitor that started outranking you
- tracking changes, such as a new analytics setup or consent banner that counts visits differently

Each of these leaves a different pattern. AI Overviews have a distinctive one.

## The AI Overviews pattern

When an Overview answers a question, some people who would have clicked through no longer need to. The search still happens and your page may still rank, so it still gets an impression. What changes is the click.

So the signature is this: impressions steady or rising, average position roughly steady, clicks falling, click-through rate falling. And it happens mainly on queries that now show an AI Overview.

If your position fell too, the cause is more likely a ranking change. If impressions fell, demand or indexing changed. If only clicks and click-through rate fell, on Overview queries, you're probably looking at the Overview effect.

## How to confirm it in Search Console

Search Console doesn't report AI Overviews separately. Clicks and impressions from links in Overviews are counted with regular results. So you have to piece it together.

1. Open the Performance report and compare two periods: a few weeks before the drop and a few weeks after. Compare the same length of time.
2. Switch to the Queries tab. Sort by the change in clicks to find the queries that lost most.
3. For those queries, look at impressions, position and click-through rate. Note the ones where impressions and position held but clicks dropped.
4. Search those queries yourself, or use our [AI Overview checker](/tools/ai-overview-checker), to see whether they now show an Overview in your country.
5. Switch to the Pages tab and repeat, to see which pages carry the loss.

You'll end up with a list of pages and queries affected by Overviews. That list is your action plan.

## Which pages get hit

In our experience, the pages that lose most share a profile. They answer a simple, factual question that an Overview can summarize in a few sentences. "What is a root canal", "how long does a roof last", "what does a CPA do". The searcher gets what they need from the summary.

Pages that hold up better help people act or decide. Comparing options, choosing a provider, understanding a cost for their situation, following a process step by step. Those needs aren't met by a short summary, so people still click.

Local pages often hold up too, because many local searches show the map pack rather than an Overview.

## What to change

You can't stop Google showing Overviews. You can change how your business fares when it does.

### Be the cited source

If an Overview answers the question, the next best thing to a click is being one of the linked sources. Cited pages keep your name in front of the searcher and still earn some clicks from people who want detail.

To get cited, rank on the first page, answer the question in the first sentences of a clearly headed section and keep the page current. Our guide on [how to appear in Google AI Overviews](/guides/how-to-appear-in-google-ai-overviews) covers this in depth.

### Build pages for decisions, not definitions

If a page exists mainly to define a term, its traffic may not come back. Consider whether it should become something more useful: a page that helps a reader decide, compare or act.

A dentist's page on "what is a dental implant" might become "dental implants: cost, candidacy and what to expect at our practice". It still answers the basic question in the opening lines, but it goes on to help a patient decide, which a summary can't.

### Capture the brand search

People who see your name in an Overview may search for you later. Make sure that search goes well: your Google Business Profile complete and accurate, your homepage clear about what you do, and your name consistent across listings. Watch branded queries in Search Console. If they grow while generic clicks fall, the Overview may be building awareness even as it takes clicks.

### Look beyond Google

The same shift is happening in ChatGPT and Perplexity, which answer questions without a list of links at all. Tracking whether those engines mention you tells you whether the attention you're losing on Google is going to competitors elsewhere.

## A worked example

Here's an illustrative sample. A home services company publishes a popular guide called "How long does a water heater last". Over two months its clicks from that page fall sharply. Its position for the main query hasn't moved, and impressions are slightly up.

The company searches the query and finds an AI Overview that answers it in two sentences, citing a manufacturer's page and a competitor. The pattern fits the Overview effect.

It responds in three ways. It rewrites the opening of its guide so the lifespan answer comes first, clearly, with the factors that shorten or extend it, which gives it a better chance of being cited. It adds a section on signs a water heater needs replacing and what a replacement involves locally, with a link to book an assessment. And it builds a separate page on water heater replacement costs in its area, a decision-stage question the Overview doesn't fully satisfy.

Over the following months, the guide is cited in the Overview for some variants of the query. Total clicks to the guide stay lower than before. Clicks to the replacement cost page grow, and so do bookings from it. The traffic changed shape. The business came out ahead.

## Explaining the change to your team

A traffic drop worries people, especially if a manager watches sessions. It helps to explain what's happening in plain terms.

Show the pattern: impressions steady, clicks down, on queries that now show AI Overviews. Separate the pages that lost traffic from the pages that bring leads, because they're often not the same. And agree on better measures, such as leads, bookings, branded searches and mentions in AI answers, so the conversation isn't only about visits.

## What not to do

Don't block snippets in a panic. Controls like `nosnippet` limit how your pages appear in AI features, but they also limit your regular listings. For most businesses that trades a smaller loss for a bigger one.

Don't pad pages to win the summary. Adding filler to push the answer down, hoping people click to find it, frustrates readers and doesn't match what Google says it rewards.

Don't abandon informational content entirely. Pages that answer questions still build authority, earn citations and support the pages that convert. Keep the useful ones and rethink the thin ones.

## Check again in a month

Overviews change. A query that showed one in March may not in April, and the sources cited shift. Repeat the Search Console comparison monthly for your most important pages. It shows whether your changes are working, and it catches new queries starting to lose clicks before the loss grows.

## A realistic view

Some traffic from simple questions is gone and won't return. That's uncomfortable, but it's worth being clear-eyed about. The visits that remain tend to come from people further along in deciding, and those are often the ones that become customers.

The businesses doing best adapt their measurement as well as their pages. They watch leads and bookings as closely as sessions. They track whether their name appears in AI answers. And they judge content by whether it helps someone choose them, not by how many people read it.

If you want to see how your business shows up across AI answers, the free check below covers three engines. For a full picture, including the searches where Overviews appear and who they cite, the [AI SEO audit](/services/ai-seo-audit) tests 50 buyer questions across five engines.

[[faq]]

[[related]]
