import { prisma } from '@/lib/db';
import { applyVariables, toPlainMarkdown, variablesOf } from '@/lib/content/markdown';
import { TOOLS } from '@/lib/tools/registry';
import type { ContentType } from '@/generated/prisma/enums';
import { absoluteUrl, siteInfo } from './site';

const GROUPS: { title: string; types: ContentType[] }[] = [
  { title: 'Product', types: ['HOME', 'CORE', 'SERVICE'] },
  { title: 'Free tools', types: ['TOOL'] },
  { title: 'Guides', types: ['GUIDE'] },
  { title: 'By industry', types: ['INDUSTRY', 'INDUSTRY_CITY'] },
  { title: 'By location', types: ['COUNTRY', 'CITY'] },
  { title: 'Research', types: ['REPORT'] },
  { title: 'Comparisons', types: ['ALTERNATIVE'] },
  { title: 'Blog', types: ['BLOG'] },
  { title: 'Policies', types: ['LEGAL'] },
];

/**
 * /llms.txt (titles, one-line summaries, URLs, grouped by type) and
 * /llms-full.txt (the same pages with their text), from published pages only.
 */
export async function llmsTxt(full: boolean): Promise<string> {
  const site = await siteInfo();
  const pages = await prisma.contentPage.findMany({
    where: { status: 'PUBLISHED', indexable: true },
    orderBy: [{ type: 'asc' }, { title: 'asc' }],
    select: { type: true, path: true, title: true, summary: true, metaDescription: true, bodyMd: true, updatedAt: true },
  });
  // Titles and summaries carry {{brand}} and friends too, not just the body.
  const vars = variablesOf(site);
  const fill = (value: string | null | undefined) => (value ? applyVariables(value, vars) : value ?? '');
  const home = pages.find((page) => page.type === 'HOME');
  const lines = [
    `# ${site.brandName}`,
    '',
    `> ${fill(home?.summary) || fill(home?.metaDescription) || `${site.brandName} checks whether ChatGPT, Perplexity, Gemini and Google AI Overviews recommend a business, shows who they name instead, and fixes what is missing.`}`,
    '',
  ];

  for (const group of GROUPS) {
    const rows = pages.filter((page) => group.types.includes(page.type));
    const extras = group.title === 'Free tools' && rows.length === 0 ? TOOLS : [];
    if (rows.length === 0 && extras.length === 0) continue;
    lines.push(`## ${group.title}`, '');
    for (const page of rows) {
      const summary = fill(page.summary) || fill(page.metaDescription);
      lines.push(`- [${fill(page.title)}](${absoluteUrl(site, page.path)})${summary ? `: ${summary}` : ''}`);
      if (full) {
        lines.push('', toPlainMarkdown(page.bodyMd, vars), '', `Updated ${page.updatedAt.toISOString().slice(0, 10)}`, '');
      }
    }
    for (const tool of extras) lines.push(`- [${tool.name}](${absoluteUrl(site, tool.path)}): ${tool.summary}`);
    lines.push('');
  }
  lines.push('## Notes', '', '- Not affiliated with OpenAI, Google, Anthropic or Perplexity.', '- AI answers change over time; we measure them every week.', '');
  return lines.join('\n');
}
