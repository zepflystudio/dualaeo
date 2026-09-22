---
type: GUIDE
slug: how-to-rank-in-chatgpt
path: /guides/how-to-rank-in-chatgpt
status: PUBLISHED
metaTitle: "How to Rank in ChatGPT: What Actually Moves the Answer"
metaDescription: "How to rank in ChatGPT: how ChatGPT search finds pages, what gets a business named, the order to fix things in, and how to measure whether it's working."
h1: How to rank in ChatGPT
primaryKeyword: how to rank in chatgpt
secondaryKeywords: [show up in chatgpt, chatgpt seo, get recommended by chatgpt]
intent: learn
schemaTypes: [Article, FAQPage]
humanReviewed: false
related: [/guides/how-to-get-recommended-by-chatgpt, /tools/ai-crawler-checker, /ai-visibility-checker]
sources:
  - title: "OpenAI: Overview of OpenAI crawlers"
    url: https://platform.openai.com/docs/bots
  - title: "OpenAI: Introducing ChatGPT search"
    url: https://openai.com/index/introducing-chatgpt-search/
faq:
  - q: How long does it take to show up in ChatGPT?
    a: "Changes to your own site can be picked up within weeks once crawlers can reach it. Answers also depend on what other sites say about you, and that takes longer to change."
  - q: Can I pay to rank in ChatGPT?
    a: "Not in the answers themselves. Anyone selling a promised placement is selling something they don't control. What you can do is improve the sources ChatGPT reads."
  - q: Does ranking in Google help with ChatGPT?
    a: "It helps, because pages that rank well tend to be the pages search tools find and cite. It isn't enough on its own, since ChatGPT also weighs reviews, listings and third-party mentions."
  - q: Does ChatGPT use my Google Business Profile?
    a: "Not directly as far as anyone can tell, but the information in it often appears on other sites ChatGPT reads. Keep it accurate and matched to your website and listings."
  - q: Is llms.txt required to appear in ChatGPT?
    a: "No. OpenAI hasn't said it uses llms.txt. Crawler access, clear pages and third-party mentions matter far more. An llms.txt file is cheap to add but won't fix the basics."
  - q: How do I know if ChatGPT mentions my business?
    a: "Ask it the questions your customers ask, in their words, several times and over several weeks. Our free check does this for you across three engines and shows the trend on paid plans."
---
To rank in ChatGPT, make sure its search crawler can read your site, publish pages that answer your customers' questions in plain words, and get your business mentioned on the sites ChatGPT already trusts for your field. There's no single switch. The businesses ChatGPT names are the ones it can find, read and cross-check.

[[checker]]

## What "ranking" means in ChatGPT

ChatGPT doesn't have a results page with ten positions. When someone asks "who's the best family lawyer in Tampa", it writes an answer. That answer might name three firms, explain why each is a reasonable choice and link to a few sources. Ask again tomorrow and the names might shift.

So "ranking" here means two things. Being named at all, for the questions your customers ask. And being named often, across many phrasings and many days. Tracking one question once tells you little. Tracking twenty questions weekly tells you a lot.

It also helps to separate a mention from a recommendation. A mention is your name in a list. A recommendation is ChatGPT telling the reader to go to you, usually with a reason. Recommendations bring the calls. Our guide on [getting recommended by ChatGPT](/guides/how-to-get-recommended-by-chatgpt) covers that difference in depth.

## How ChatGPT search finds pages

When ChatGPT answers a question that needs current or local information, it searches. OpenAI runs its own crawler for this, called OAI-SearchBot, and it also draws on third-party search providers. OpenAI's announcement of ChatGPT search named Microsoft's Bing among its partners. In practice, that means two things for you.

First, OAI-SearchBot has to be allowed to read your site. OpenAI publishes its crawlers and what each does. GPTBot collects training data. OAI-SearchBot fetches pages for search answers. ChatGPT-User visits a page when a user asks ChatGPT to open it. Blocking GPTBot is a reasonable choice for some publishers. Blocking OAI-SearchBot usually isn't what anyone intended.

Second, being findable in Bing matters more than most businesses assume. Plenty of sites are well indexed in Google and barely present in Bing. Check Bing Webmaster Tools, submit your sitemap there, and fix any crawl errors it reports.

Once ChatGPT has pages to work with, it reads them, compares them and writes an answer. It tends to favor pages that answer the question directly and sources that agree with each other.

## What gets a business named

Across the answers we scan, the businesses ChatGPT names tend to share a few traits. None of them are secret.

They're easy to confirm. The same name, address and phone number appear on the business's site, its Google profile and the directories for its field. When those disagree, ChatGPT seems less willing to name the business at all.

They're described by others. Reviews on the platforms that matter for the field, mentions in local news, a place on "best of" lists and directory profiles. ChatGPT treats these as independent evidence. A business that only talks about itself on its own site gives the engine little to go on.

Their pages answer the question. If someone asks "which dentist in Austin does Invisalign for adults", a practice with a page about Invisalign for adults has an obvious claim. A practice with a single services page listing twenty treatments doesn't.

They're specific. ChatGPT often repeats a reason when it recommends a business: same-day appointments, a specialty, a language spoken, a neighborhood. Those reasons come from somewhere. Usually it's the business's own pages and its reviews.

## The order of fixes

Do these in order. The early steps make the later ones work.

1. Check crawler access. Open your `robots.txt` and your CDN or firewall settings and make sure OAI-SearchBot isn't blocked. Our [AI crawler checker](/tools/ai-crawler-checker) reads your `robots.txt` for every major AI crawler in a few seconds.
2. Check that your pages render without JavaScript. Many crawlers read the raw HTML. If your text only appears after scripts run, they see an empty page.
3. Get indexed in Bing. Verify your site in Bing Webmaster Tools and submit your sitemap.
4. Fix your business details. Make your name, address, phone and hours identical on your site, Google, and the main directories for your field.
5. Write pages for the questions you want to win. One question per page where it makes sense, with the answer in the first paragraph.
6. Add schema markup that describes your business type and matches what's visible on each page.
7. Collect honest reviews on the platforms your customers and ChatGPT both use, and ask customers to describe the service they got.
8. Earn mentions on the sites ChatGPT already cites for your questions. Look at the sources in its answers and work out how to appear there legitimately.
9. Add an `llms.txt` file. It's cheap and harmless, but don't expect it to move answers on its own.
10. Measure, then repeat. Track the same questions weekly and adjust.

If you only do one thing this month, do the first. A blocked crawler makes every other step pointless, and we find it more often than you'd expect.

## Writing pages ChatGPT can use

ChatGPT quotes and paraphrases. It does that more easily with pages that are clear about what they answer.

Put the answer first. The opening paragraph under your main heading should answer the question in plain words, in two to four sentences. Background and detail come after.

Use headings that match questions. "How much a root canal costs in Denver" is a heading an engine can match to a question. "Our pricing philosophy" isn't.

Be concrete. Name the insurance plans you accept, the areas you serve, the hours you're open and the people who do the work. Those are the details ChatGPT repeats when it recommends someone.

Keep it current. Date your pages and update them when prices, rules or staff change. Out-of-date information is a reason not to cite you.

Don't write for the engine. A page stuffed with the question repeated five times reads badly to people, and nothing suggests it helps with ChatGPT either. Write the page you'd want a customer to read.

## Off-site signals you can influence

Most of what ChatGPT says about a business comes from other sites. You can't write those pages, but you can influence which ones exist and what they say.

Look at the citations. When ChatGPT answers a question in your field and shows sources, note them. They're often the same few directories, review sites and articles. That list is your off-site to-do list.

Get listed where it matters. For a lawyer that's Avvo, Justia and the state bar directory. For a roofer it's Angi, the BBB and the manufacturer's certified contractor directory. For software it's G2 and Capterra. The [industry guides](/ai-seo-for) list the sources for each field.

Ask for reviews the right way. No incentives where the platform forbids them, no scripts, and never fake reviews. Ask customers to describe what you did for them, because those details give ChatGPT something specific to repeat.

Earn coverage. Local news, trade publications and community organizations all publish pages that engines read. Sponsor something real, share expertise with a journalist, or contribute useful data. Don't pay for undisclosed placements.

## How to measure progress

Pick the questions first. Choose around ten to twenty that your customers ask before they buy, worded the way they'd say them. Your front desk or sales team knows these better than any keyword tool.

Ask each question regularly, not once. Answers vary between runs, so a single result is noise. Weekly checks over a month show a trend.

Record more than yes or no. Note whether you were named, whether you were recommended, how early in the answer you appeared, who else was named, and which sources were cited. The competitors and sources tell you what to do next.

Compare engines. ChatGPT, Perplexity and Google's AI Overviews read different sources and often disagree. Progress in one doesn't guarantee progress in another, which is why we track them separately.

You can do all of this by hand. It gets tedious fast. The [free AI visibility check](/ai-visibility-checker) runs a sample of your buyers' questions across three engines in about 40 seconds, and our paid plans repeat it weekly.

## Common mistakes

Tracking your brand name. "Is Smith Dental good" tells you how ChatGPT describes you to people who already know you. The customers you're losing never type your name.

Chasing one answer. Getting named for a single question once isn't a win. Look for steady improvement across your whole set.

Buying shortcuts. Fake reviews, paid placements that pretend to be editorial and forum posts pretending to be customers can all backfire. Engines and platforms keep getting better at spotting them, and professional rules often prohibit them.

Ignoring the basics. We regularly see businesses investing in content while their site blocks AI crawlers or their phone number differs across listings. Fix those first.

## Where to start today

Run the [AI crawler checker](/tools/ai-crawler-checker) on your site. It takes a minute and tells you whether ChatGPT's search crawler can read you. Then run the free check below to see what ChatGPT and two other engines say when your customers ask, and who they name instead.

[[faq]]

[[related]]
