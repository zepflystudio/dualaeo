import { BLOG_POSTS } from '@/content/blog';
import { ALTERNATIVES, BRAND, VERTICALS } from '@/content/marketing';
import { appUrl } from '@/lib/env';

export const revalidate = 3600;

/** We publish our own llms.txt — it would be odd to sell the idea and skip it. */
export function GET(): Response {
  const base = appUrl();

  const body = [
    `# ${BRAND.name}`,
    '',
    `> ${BRAND.tagline}. We measure how often ChatGPT, Claude, Gemini, Perplexity and Google AI Overviews recommend a US local home-service business, audit the site for AI readiness, and publish the fixes after human review.`,
    '',
    '## What we do',
    '- Free AI visibility check: 5 buyer questions x 3 engines, plus an on-site audit',
    '- Full audit ($297 one-time): 50 questions x 5 engines and a 90-day plan',
    '- Growth ($997/month): weekly tracking, done-for-you schema, FAQ, llms.txt, content and GBP posts',
    '- Dominate ($1,997/month): Growth plus off-site work and 3 locations',
    '',
    '## Key pages',
    `- [Home](${base}/)`,
    `- [Free AI visibility check](${base}/ai-visibility-checker)`,
    `- [Pricing](${base}/pricing)`,
    `- [How it works](${base}/how-it-works)`,
    ...VERTICALS.map((vertical) => `- [AEO for ${vertical.tradePlural}](${base}/${vertical.slug})`),
    '',
    '## Comparisons',
    ...ALTERNATIVES.map(
      (alternative) => `- [vs ${alternative.name}](${base}/alternatives/${alternative.slug})`,
    ),
    '',
    '## Writing',
    ...BLOG_POSTS.map((post) => `- [${post.title}](${base}/blog/${post.slug})`),
    '',
    '## Important',
    `- ${BRAND.disclaimer}`,
    '- We never promise a ranking or a guaranteed position in any AI answer.',
    '',
    '## Contact',
    `- [Contact us](${base}/contact)`,
  ].join('\n');

  return new Response(body, {
    headers: {
      'content-type': 'text/plain; charset=utf-8',
      'cache-control': 'public, max-age=3600',
    },
  });
}
