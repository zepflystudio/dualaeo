/** The five free tools (spec 12.2). Each can be switched off in SiteSetting.flags.tools[key]. */
export const TOOLS = [
  {
    key: 'llms-txt',
    path: '/tools/llms-txt-generator',
    name: 'llms.txt generator',
    summary: 'Reads your sitemap and drafts an llms.txt file you can review and upload.',
    costsMoney: false,
    steps: [
      { title: 'Give us your domain', body: 'No account, no upload — just the address.' },
      { title: 'We read your sitemap', body: 'Your live pages, their titles and what each one is for.' },
      { title: 'Copy the file', body: 'A drafted llms.txt to review and upload at /llms.txt.' },
    ],
    checks: ['Your pages, grouped by what they do', 'A title and one line for each', 'Ready to upload as /llms.txt'],
  },
  {
    key: 'crawler',
    path: '/tools/ai-crawler-checker',
    name: 'AI crawler checker',
    summary: 'Shows which AI crawlers your robots.txt lets in, and the lines to change.',
    costsMoney: false,
    steps: [
      { title: 'Give us your domain', body: 'We fetch your robots.txt the way a crawler would.' },
      { title: 'We read every rule', body: 'Including the wildcards that block more than people think.' },
      { title: 'Fix what blocks you', body: 'The exact lines to add, in the order they must appear.' },
    ],
    checks: ['GPTBot (ChatGPT)', 'OAI-SearchBot', 'ClaudeBot', 'PerplexityBot', 'Google-Extended'],
  },
  {
    key: 'schema',
    path: '/tools/schema-generator',
    name: 'Schema generator',
    summary: 'Builds valid JSON-LD for your business type to paste into your site.',
    costsMoney: false,
    steps: [
      { title: 'Pick your business type', body: 'Dentist, law firm, roofer — the type assistants expect.' },
      { title: 'Fill in the basics', body: 'Name, address, phone, hours and the areas you serve.' },
      { title: 'Paste it into your site', body: 'Valid JSON-LD, checked before you copy it.' },
    ],
    checks: ['LocalBusiness and Organization types', 'Opening hours and service area', 'Validated before you copy'],
  },
  {
    key: 'readiness',
    path: '/tools/ai-readiness-checker',
    name: 'AI readiness checker',
    summary: 'Scores how easy your site is for AI assistants to read, with a fix list.',
    costsMoney: false,
    steps: [
      { title: 'Give us your domain', body: 'We fetch your homepage and the files assistants look for.' },
      { title: 'We run the checks', body: 'Crawler access, schema, llms.txt, sitemap, headings, contact details.' },
      { title: 'Work the gaps', body: 'A score out of 100 and the three things to fix first.' },
    ],
    checks: ['AI crawlers can read the site', 'Business schema on the homepage', 'An llms.txt file', 'A sitemap', 'Exactly one H1', 'Title and meta description', 'Phone and address on the page'],
  },
  {
    key: 'aio',
    path: '/tools/ai-overview-checker',
    name: 'AI Overview checker',
    summary: 'Checks whether Google shows an AI Overview for a search and which sites it cites.',
    costsMoney: true,
    steps: [
      { title: 'Type a search', body: 'The question a customer would actually type.' },
      { title: 'We ask Google', body: 'And read what comes back above the blue links.' },
      { title: 'See who gets cited', body: 'Whether an AI Overview shows, and which sites it names.' },
    ],
    checks: ['Whether an AI Overview appears', 'Which pages it cites', 'Whether one of them is yours'],
  },
] as const;

export type ToolKey = (typeof TOOLS)[number]['key'];
export type ToolStep = { title: string; body: string };

export function toolByKey(key: string) {
  return TOOLS.find((tool) => tool.key === key) ?? null;
}

export function isToolKey(value: string): value is ToolKey {
  return TOOLS.some((tool) => tool.key === value);
}
