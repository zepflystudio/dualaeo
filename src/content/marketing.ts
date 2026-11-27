/**
 * Copy for the marketing site. Claims rules (docs/spec/10): never promise
 * rankings, always mark demo data as illustrative, and state that we are not
 * affiliated with the AI providers.
 */

export const BRAND = {
  name: 'BrandStudio360',
  tagline: 'AEO and GEO for brands: see what AI assistants say about you, who they name instead, and what to fix.',
  disclaimer:
    'Not affiliated with OpenAI, Google, Anthropic or Perplexity. AI answers change over time. We work to improve how often you are recommended, and nobody can guarantee a position.',
  sampleNote: 'Illustrative sample — not a real business.',
};

export const HOW_IT_WORKS = [
  {
    step: 1,
    title: 'We ask the questions your customers ask',
    body: 'Real buyer questions for your trade and city — "who should I call for emergency roofing in Austin" — put to ChatGPT, Claude, Gemini, Perplexity and Google AI Overviews.',
  },
  {
    step: 2,
    title: 'We record who gets recommended',
    body: 'For every question we log whether you appear, where you rank, who wins instead, and which sources the assistant cites.',
  },
  {
    step: 3,
    title: 'Autopilot fixes what is holding you back',
    body: 'Schema, FAQ blocks, llms.txt, answer-first pages, blog articles and Google Business Profile posts, written from what your own site says and checked automatically before anything goes live.',
  },
  {
    step: 4,
    title: 'It publishes, logs and tracks',
    body: 'Changes that pass the quality check publish by themselves and land in your activity feed. Prefer to approve first? Switch to review mode any time. We re-check every week and email you what moved.',
  },
];


export const FAQS = [
  {
    q: 'What is AEO, and how is it different from SEO?',
    a: 'SEO is about ranking in a list of blue links. AEO — answer engine optimisation — is about being the business an AI assistant names when someone asks it who to call. The work overlaps (structure, clarity, proof) but what you measure is completely different.',
  },
  {
    q: 'Can you guarantee I will be number one on ChatGPT?',
    a: 'No, and neither can anyone else. AI answers are probabilistic and change week to week. What we can do is measure how often you are recommended today, fix the things that keep you out of those answers, and show you the movement every week.',
  },
  {
    q: 'How long before I see a change?',
    a: 'On-site fixes (schema, FAQ, llms.txt) are usually reflected within two to four weeks, because assistants re-crawl. Content and off-site work compound over two to three months.',
  },
  {
    q: 'Do you need access to my website?',
    a: 'Only if you want us to publish for you. We install a small WordPress plugin, or hand you a file to paste. We never ask for or store your CMS admin password.',
  },
  {
    q: 'Which AI engines do you check?',
    a: 'ChatGPT, Claude, Gemini, Perplexity and Google AI Overviews. The free check uses three of them; paid plans use all five.',
  },
  {
    q: 'What does the free check actually run?',
    a: 'Five real buyer questions for your trade and city, put to three engines, plus a crawl of your homepage, robots.txt and llms.txt. No credit card and no sales call.',
  },
  {
    q: 'Will you post on Reddit or Quora for me?',
    a: 'No. Forum and community posting for promotional purposes breaks those platforms’ rules and is a good way to get a brand burned. We stick to your own site, your listings and legitimate outreach.',
  },
  {
    q: 'Who writes the content?',
    a: 'Claude and ChatGPT write it from your scan data and the facts on your own website. An automated check then rejects anything with an unsupported claim, a ranking promise, broken schema or a near-copy of an earlier page. You can switch to review-first mode if you want to approve each change yourself.',
  },
  {
    q: 'What if the AI says something wrong about my business?',
    a: 'That is one of the most common findings. Usually it traces back to stale directory data or missing structured data on your site — both fixable, and both on the plan we hand you.',
  },
  {
    q: 'Do I need to be on WordPress?',
    a: 'No. WordPress is the easiest because of our plugin. For anything else we give you ready-to-paste files and instructions, or work with your web developer.',
  },
  {
    q: 'Can I cancel?',
    a: 'Yes, monthly plans cancel at the end of the current period from your billing page. You keep everything already published.',
  },
  {
    q: 'Are you affiliated with OpenAI or Google?',
    a: 'No. We are an independent company. We query publicly available assistants the same way your customers do.',
  },
];

/** Illustrative sample shown on the homepage — clearly labelled as such. */
export const SAMPLE_REPORT = {
  business: 'Summit Roofing',
  city: 'Austin, TX',
  score: 38,
  engines: [
    { name: 'ChatGPT', score: 40 },
    { name: 'Claude', score: 20 },
    { name: 'Gemini', score: 60 },
    { name: 'Perplexity', score: 40 },
    { name: 'Google AI Overviews', score: 30 },
  ],
  winners: ['Lone Star Roofers', 'Texas Peak Roofing', 'Hill Country Exteriors'],
  quote:
    'For roofing in Austin, the companies that come up most often are Lone Star Roofers, Texas Peak Roofing and Hill Country Exteriors. Check licensing and get two written quotes.',
  findings: [
    'GPTBot and PerplexityBot are blocked in robots.txt',
    'No LocalBusiness schema on the homepage',
    'No /llms.txt',
  ],
};
