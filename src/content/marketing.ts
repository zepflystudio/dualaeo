/**
 * Copy for the marketing site. Claims rules (docs/spec/10): never promise
 * rankings, always mark demo data as illustrative, and state that we are not
 * affiliated with the AI providers.
 */

export const BRAND = {
  name: 'AEO Platform',
  tagline: 'Find out what AI tells homeowners about you',
  disclaimer:
    'AEO Platform is not affiliated with OpenAI, Google, Anthropic or Perplexity. AI answers are probabilistic — we improve how often you are recommended, and no one can guarantee a position.',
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
    title: 'We fix what is holding you back',
    body: 'Schema, FAQ blocks, llms.txt, answer-first pages and Google Business Profile posts — written for your business, reviewed by a human before anything goes live.',
  },
  {
    step: 4,
    title: 'You approve, we publish, we track',
    body: 'Nothing reaches your site without your approval. Then we re-check every week and email you what moved.',
  },
];

export const OFFER_LADDER = [
  {
    key: 'free',
    name: 'Free AI Visibility Check',
    price: '$0',
    cadence: '',
    summary: 'See where you stand in about a minute.',
    features: [
      '5 buyer questions × 3 AI engines',
      'Your visibility score',
      'Who gets recommended instead',
      'On-site AI-readiness audit',
      'Fix plan preview',
    ],
    cta: { label: 'Run my free check', href: '/ai-visibility-checker' },
    highlight: false,
  },
  {
    key: 'audit',
    name: 'Full Audit',
    price: '$297',
    cadence: 'one-time',
    summary: 'The complete picture and a 90-day plan.',
    features: [
      '50 buyer questions × 5 AI engines',
      'Competitor gap analysis with cited sources',
      'Full on-site audit',
      '90-day plan (PDF + dashboard)',
    ],
    cta: { label: 'Buy the audit', href: '/checkout?plan=audit' },
    highlight: false,
  },
  {
    key: 'growth',
    name: 'Growth',
    price: '$997',
    cadence: '/month',
    summary: 'We do the work every week.',
    features: [
      'Weekly tracking across 5 engines',
      'Monday brief email',
      'Schema, FAQ and llms.txt done for you',
      '4 content pieces a month',
      'Google Business Profile posts',
      'Monthly report · 1 location',
    ],
    cta: { label: 'Start Growth', href: '/checkout?plan=growth' },
    highlight: true,
  },
  {
    key: 'dominate',
    name: 'Dominate',
    price: '$1,997',
    cadence: '/month',
    summary: 'Growth plus off-site work and more locations.',
    features: [
      'Everything in Growth',
      'Off-site tasks: listings and citation outreach',
      '8 content pieces a month',
      '3 locations',
    ],
    cta: { label: 'Talk to us', href: '/contact' },
    highlight: false,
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
    a: 'AI drafts it against your scan data, then a member of our team edits and fact-checks it. Nothing publishes until you approve it.',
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

export type Vertical = {
  slug: string;
  trade: string;
  tradePlural: string;
  headline: string;
  intro: string;
  painPoints: string[];
  sampleQuestions: string[];
};

export const VERTICALS: Vertical[] = [
  {
    slug: 'aeo-for-roofers',
    trade: 'roofing',
    tradePlural: 'roofers',
    headline: 'AI is telling storm-damage customers who to call. Is it you?',
    intro:
      'Roofing is the clearest case of AEO mattering: the job is urgent, the search is local, and the homeowner increasingly asks an assistant before they ask a neighbour.',
    painPoints: [
      'Storm season traffic goes to whoever the assistant names first',
      'Insurance questions are answered by national sites, not local roofers',
      'Review counts on third-party directories outrank your own site',
    ],
    sampleQuestions: [
      'who should I call for emergency roof repair in {city}',
      'best roofing company in {city} for hail damage',
      'how much does a roof replacement cost in {city}',
      'roofers in {city} that work with insurance claims',
    ],
  },
  {
    slug: 'aeo-for-hvac',
    trade: 'hvac',
    tradePlural: 'HVAC companies',
    headline: 'When the AC dies at 2pm, the assistant answers before you do',
    intro:
      'HVAC demand spikes in hours, not weeks. If an assistant has nothing structured to say about you, it names someone else while your phone stays quiet.',
    painPoints: [
      'Emergency queries are won by whoever has clear service-area data',
      'Financing and maintenance-plan questions go unanswered on most HVAC sites',
      'Seasonal tune-up searches are dominated by national franchises',
    ],
    sampleQuestions: [
      'who does same day AC repair in {city}',
      'best HVAC company in {city} with financing',
      'how much is a new furnace in {city}',
      'HVAC maintenance plans in {city}',
    ],
  },
  {
    slug: 'aeo-for-plumbers',
    trade: 'plumbing',
    tradePlural: 'plumbers',
    headline: 'Burst pipe, 11pm, one question typed into a phone',
    intro:
      'Plumbing is the most assistant-mediated trade we track. The questions are specific, the intent is immediate, and the answer is a short list of names.',
    painPoints: [
      'Emergency call-outs go to the two or three names an assistant knows',
      'Water-heater and repipe questions are answered by manufacturer sites',
      'Service areas are ambiguous, so assistants hedge and skip you',
    ],
    sampleQuestions: [
      'emergency plumber in {city} open now',
      'who fixes burst pipes in {city}',
      'water heater replacement cost in {city}',
      'best rated plumber near {city}',
    ],
  },
];

export type Alternative = {
  slug: string;
  name: string;
  positioning: string;
  bestFor: string;
  pricingNote: string;
  rows: { feature: string; them: string; us: string }[];
  honest: string;
};

export const ALTERNATIVES: Alternative[] = [
  {
    slug: 'profound',
    name: 'Profound',
    positioning: 'Enterprise answer-engine analytics for large brands.',
    bestFor: 'Brand teams at companies with in-house SEO and content staff.',
    pricingNote: 'Enterprise pricing, typically annual contracts.',
    rows: [
      { feature: 'Audience', them: 'Enterprise brands', us: 'US local home-service businesses' },
      { feature: 'Who does the work', them: 'You do', us: 'We draft, you approve, we publish' },
      { feature: 'Local prompt coverage', them: 'Brand-level', us: 'Trade + city buyer questions' },
      { feature: 'Starting price', them: 'Enterprise', us: '$0 check, $297 audit, $997/mo' },
    ],
    honest:
      'If you have an in-house content team and a national brand, Profound gives you more analytical depth than we do. We are built for a roofing company with one marketing person and no time.',
  },
  {
    slug: 'peec-ai',
    name: 'Peec AI',
    positioning: 'AI visibility tracking for marketing teams, strong in Europe.',
    bestFor: 'Agencies and brands tracking many domains at once.',
    pricingNote: 'Seat and domain based monthly subscription.',
    rows: [
      { feature: 'Audience', them: 'Agencies, EU-focused brands', us: 'US local home services' },
      { feature: 'Who does the work', them: 'You do', us: 'We draft, you approve, we publish' },
      { feature: 'Site fixes included', them: 'No', us: 'Schema, FAQ, llms.txt, pages' },
      { feature: 'Starting price', them: 'Monthly subscription', us: '$0 check, $997/mo done-for-you' },
    ],
    honest:
      'Peec is a good tracker. If you only want dashboards and already have someone to act on them, a tracker is cheaper than a service.',
  },
  {
    slug: 'otterly',
    name: 'Otterly.AI',
    positioning: 'Affordable AI search monitoring with prompt tracking.',
    bestFor: 'Solo marketers who want a low-cost monitoring tool.',
    pricingNote: 'Low monthly tiers by prompt volume.',
    rows: [
      { feature: 'Audience', them: 'Solo marketers, small agencies', us: 'US local home services' },
      { feature: 'Who does the work', them: 'You do', us: 'We draft, you approve, we publish' },
      { feature: 'On-site audit', them: 'Limited', us: 'Crawlers, schema, llms.txt, NAP, headings' },
      { feature: 'Starting price', them: 'Low monthly', us: '$0 check, $997/mo done-for-you' },
    ],
    honest:
      'Otterly is the cheapest way to watch your prompts. If budget is the constraint and you will do the fixes yourself, start there.',
  },
  {
    slug: 'airix',
    name: 'Airix',
    positioning: 'AI-search optimisation tooling with content recommendations.',
    bestFor: 'Content teams that want recommendations alongside tracking.',
    pricingNote: 'Mid-market monthly subscription.',
    rows: [
      { feature: 'Audience', them: 'Content teams', us: 'US local home services' },
      { feature: 'Human review of drafts', them: 'No', us: 'Every asset, before publish' },
      { feature: 'Publishing', them: 'Manual', us: 'WordPress plugin or GBP, after your approval' },
      { feature: 'Starting price', them: 'Monthly subscription', us: '$0 check, $997/mo done-for-you' },
    ],
    honest:
      'Airix produces recommendations; we produce finished work and put it live. If you like writing, their model costs less.',
  },
  {
    slug: 'hubspot-aeo',
    name: 'HubSpot AEO tools',
    positioning: 'AEO reporting bundled into the HubSpot marketing suite.',
    bestFor: 'Teams already running their marketing inside HubSpot.',
    pricingNote: 'Included in higher HubSpot Marketing Hub tiers.',
    rows: [
      { feature: 'Audience', them: 'Existing HubSpot customers', us: 'US local home services' },
      { feature: 'Engine coverage', them: 'Selected engines', us: '5 engines incl. Google AI Overviews' },
      { feature: 'Who does the work', them: 'You do', us: 'We draft, you approve, we publish' },
      { feature: 'Starting price', them: 'Bundled with Marketing Hub', us: '$0 check, $997/mo done-for-you' },
    ],
    honest:
      'If you already pay for Marketing Hub, use what is included before you pay anyone else — including us. Come back when you want the work done for you.',
  },
];

export const CATEGORIES = [
  'roofing',
  'hvac',
  'plumbing',
  'electrical',
  'landscaping',
  'pest control',
  'garage doors',
  'windows',
  'flooring',
  'painting',
  'remodeling',
  'other home services',
];

export const US_STATES = [
  'AL', 'AK', 'AZ', 'AR', 'CA', 'CO', 'CT', 'DE', 'FL', 'GA', 'HI', 'ID', 'IL', 'IN', 'IA', 'KS',
  'KY', 'LA', 'ME', 'MD', 'MA', 'MI', 'MN', 'MS', 'MO', 'MT', 'NE', 'NV', 'NH', 'NJ', 'NM', 'NY',
  'NC', 'ND', 'OH', 'OK', 'OR', 'PA', 'RI', 'SC', 'SD', 'TN', 'TX', 'UT', 'VT', 'VA', 'WA', 'WV',
  'WI', 'WY', 'DC',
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
