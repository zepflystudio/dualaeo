/** The five free tools (spec 12.2). Each can be switched off in SiteSetting.flags.tools[key]. */
export const TOOLS = [
  {
    key: 'llms-txt',
    path: '/tools/llms-txt-generator',
    name: 'llms.txt generator',
    summary: 'Reads your sitemap and drafts an llms.txt file you can review and upload.',
    costsMoney: false,
  },
  {
    key: 'crawler',
    path: '/tools/ai-crawler-checker',
    name: 'AI crawler checker',
    summary: 'Shows which AI crawlers your robots.txt lets in, and the lines to change.',
    costsMoney: false,
  },
  {
    key: 'schema',
    path: '/tools/schema-generator',
    name: 'Schema generator',
    summary: 'Builds valid JSON-LD for your business type to paste into your site.',
    costsMoney: false,
  },
  {
    key: 'readiness',
    path: '/tools/ai-readiness-checker',
    name: 'AI readiness checker',
    summary: 'Scores how easy your site is for AI assistants to read, with a fix list.',
    costsMoney: false,
  },
  {
    key: 'aio',
    path: '/tools/ai-overview-checker',
    name: 'AI Overview checker',
    summary: 'Checks whether Google shows an AI Overview for a search and which sites it cites.',
    costsMoney: true,
  },
] as const;

export type ToolKey = (typeof TOOLS)[number]['key'];

export function toolByKey(key: string) {
  return TOOLS.find((tool) => tool.key === key) ?? null;
}

export function isToolKey(value: string): value is ToolKey {
  return TOOLS.some((tool) => tool.key === value);
}
