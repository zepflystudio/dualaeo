---
type: GUIDE
slug: why-chatgpt-recommends-your-competitor
path: /guides/why-chatgpt-recommends-your-competitor
status: PUBLISHED
metaTitle: "Why ChatGPT Recommends Your Competitor (and What to Do)"
metaDescription: "Why does ChatGPT recommend your competitor instead of you? The six usual reasons, how to diagnose which one applies, and what to change for each of them."
h1: Why does ChatGPT recommend my competitor?
primaryKeyword: why does chatgpt recommend my competitor
secondaryKeywords: [chatgpt recommends competitor, why isn't chatgpt recommending me]
intent: learn
schemaTypes: [Article, FAQPage]
humanReviewed: false
related: [/guides/how-to-get-recommended-by-chatgpt, /tools/ai-crawler-checker, /services/ai-seo-audit]
faq:
  - q: Is ChatGPT biased toward big companies?
    a: "It favors businesses it can find evidence for, and bigger companies usually have more. A smaller business with clear pages, consistent listings and detailed reviews can still be recommended over a larger one."
  - q: Can I ask ChatGPT why it recommended someone?
    a: "You can, and it will offer reasons, but those explanations aren't a reliable view of how the answer was produced. The sources it cites, when it shows them, are better evidence."
  - q: Will reporting my competitor help?
    a: "Only if they're doing something against a platform's rules, like fake reviews, and then report it to that platform. It won't change ChatGPT's answer directly."
  - q: How quickly can I overtake a competitor?
    a: "It depends on the cause. A blocked crawler can be fixed in an afternoon. Building reviews and third-party mentions takes months. Track the same questions weekly to see the trend."
  - q: Should I copy what my competitor does?
    a: "Learn from it, don't copy it. If they have a page for a question, write a better one with your own facts. If they're on a list, find out how businesses get onto it."
---
ChatGPT recommends your competitor because it found more evidence for them: pages that answer the question, consistent details, detailed reviews or mentions on sites it trusts. Sometimes it's simpler, and ChatGPT can't read your site at all. The six causes below cover almost every case we see, and each has a fix.

[[checker]]

## First, confirm what's happening

Before diagnosing, make sure the problem is real and consistent. AI answers vary between runs, so one bad answer doesn't mean much.

Ask ChatGPT the same question several times, on different days, worded the way a customer would. Try a few variations. Note who's named each time, whether you appear at all, and what reasons are given. If the competitor is named in most runs and you're in few or none, you have a pattern worth fixing.

Also check the other engines. If Perplexity and Google's AI Overviews name you but ChatGPT doesn't, the cause is probably specific to ChatGPT, such as crawler access. If none of them name you, the cause is broader.

What follows is an illustrative walk-through of the six causes, using examples from different fields. Your case may involve more than one.

## 1. ChatGPT can't read your site

This is the most common cause we find, and the easiest to fix. It often takes less than an hour once you know where to look.

ChatGPT's search uses a crawler called OAI-SearchBot. If your `robots.txt` blocks it, or a CDN or security plugin turns it away, ChatGPT has to rely on whatever other sites say about you. Your competitor, whose site is readable, gets the benefit of their own pages.

How to check: run our [AI crawler checker](/tools/ai-crawler-checker) on your domain. Then look at your CDN or firewall settings for bot protection that challenges unknown crawlers.

What to do: allow OAI-SearchBot and the other AI search crawlers. Make sure your main content appears in the page's HTML rather than appearing only after JavaScript runs.

## 2. They have a page for the question and you don't

Say the question is "best dentist for dental implants in Tampa". Your competitor has a page about dental implants: who's a candidate, what the process involves, roughly what it costs, who performs it. You have a services page listing implants among fifteen other treatments.

ChatGPT looks for sources that answer the question. Their page does. Yours mentions the word.

How to check: when ChatGPT shows sources for the answer, open them. If a competitor's dedicated page is cited, that's the gap.

What to do: write a page for each question you want to win, with the answer in the first paragraph. Use your own facts, experience and prices. Don't copy theirs.

## 3. Their details are consistent and yours aren't

ChatGPT combines information from many sites. If your business appears with two phone numbers, an old address on one directory and a slightly different name on another, the engine can't be sure it's all one business. Your competitor, whose details match everywhere, looks more reliable.

This is especially common for businesses that have moved, rebranded, changed phone systems or use call-tracking numbers.

How to check: search for your business name and old phone numbers. Look at your Google profile, the main directories for your field and your own site. Note every mismatch.

What to do: pick one version of your name, address and phone, and use it everywhere. Fix or remove outdated listings.

## 4. Their reviews say more

Reviews matter for recommendations, and it's not just the star rating. When ChatGPT recommends a business, it often gives a reason: "known for being gentle with anxious patients", "praised for clear pricing". Those reasons tend to come from what reviewers wrote.

If your competitor's reviews describe the service in detail and yours are mostly "Great service, five stars", they've given the engine more to work with.

How to check: read your competitor's recent reviews on Google and the main platform for your field. Compare what they mention with what yours mention.

What to do: when asking for reviews, ask customers to describe what you helped them with. Follow each platform's rules. Never write or buy reviews.

## 5. They're on the lists ChatGPT reads

"Best of" lists, local news features and industry roundups are exactly the kind of source ChatGPT uses for recommendation questions. If your competitor appears on "The best family lawyers in Columbus" from a local publication and you don't, that article is doing work for them in every answer that cites it.

How to check: look at the sources ChatGPT and Perplexity show for your questions. Note every list or article that names your competitor.

What to do: find out how businesses get onto each list. Some are editorial, some take nominations, some use review data, some are paid. Focus on the editorial and data-based ones, and be wary of paid lists that don't disclose it.

## 6. They're better documented

Sometimes there's no single gap. Your competitor has been around longer, has more reviews, appears in more directories, has been in the local news a few times and has a site with dozens of useful pages. The engine has a large pile of consistent evidence for them and a smaller one for you.

That's not a reason to give up. It's a reason to focus. Pick the specific questions where you have a genuine claim, such as a specialty, a location or a service they don't offer, and build the evidence for those first. A specialist can win narrow questions long before it wins broad ones.

## When the "competitor" isn't a business

Sometimes ChatGPT doesn't name a rival business at all. It names a directory, a marketplace or an aggregator: "you can find options on Angi" or "check Avvo for highly rated lawyers". That's a different problem.

It usually means the engine didn't find enough evidence to name specific businesses with confidence, so it pointed to a place that lists many. The fix is to be well represented on that platform, since it's now the gatekeeper for the question, and to build your own evidence so that future answers can name you directly. Businesses with detailed profiles on the platform, strong reviews there and consistent details elsewhere are the ones that start appearing by name.

## Tracking the gap over time

Once you've found the cause and started fixing it, track the same questions every week. Record who's named, whether you appear and which sources are cited. Expect some weeks to go backwards, because answers vary.

What you're looking for is a trend over a month or two: your name appearing in more answers, for more questions, on more engines. If nothing moves after a reasonable wait, go back to the six causes. There's often a second one hiding behind the first.

## How to diagnose quickly

For each question where a competitor beats you:

1. Check crawler access first. If it's blocked, fix it before anything else.
2. Open every source ChatGPT or Perplexity cites for the answer.
3. For each source, ask: is it their own page, a review platform, a directory or a list?
4. Compare with what exists for you in the same place.
5. The biggest difference is your first fix.

You can do this by hand for a few questions. Across twenty questions and several engines, it's slow. Our [AI SEO audit](/services/ai-seo-audit) does it for 50 questions across five engines and maps every source.

## What not to do

Some responses feel satisfying and make things worse. Avoid these, even when a competitor seems to be getting away with them for now.

Don't write fake reviews of your business or your competitor. Platforms detect them, and the penalty lasts longer than any gain.

Don't post in forums pretending to be a customer. Engines do read forum threads, and so do the moderators who remove fake posts.

Don't pay for undisclosed placements on lists. Disclosure rules apply in most markets, and exposure hurts more than absence.

Don't copy a competitor's pages. Beyond the ethics, a copy gives the engine no reason to prefer you. Write the better, more specific version.

## Where to start

Run the free check to see which businesses ChatGPT and two other engines name for your customers' questions, and whether you're among them. If a competitor keeps appearing, work through the six reasons above in order. Our guide on [how to get recommended by ChatGPT](/guides/how-to-get-recommended-by-chatgpt) covers the recommendation side in more depth.

[[faq]]

[[related]]
