import type { MetadataRoute } from 'next';
import { siteInfo } from '@/lib/seo/site';

export const dynamic = 'force-dynamic';

/** Every AI crawler is welcome on purpose: being readable is the product (spec 11.6). */
const AI_BOTS = [
  'GPTBot',
  'OAI-SearchBot',
  'ChatGPT-User',
  'ClaudeBot',
  'Claude-SearchBot',
  'Claude-User',
  'PerplexityBot',
  'Google-Extended',
  'Bingbot',
  'Applebot-Extended',
];

export default async function robots(): Promise<MetadataRoute.Robots> {
  const site = await siteInfo();
  // Private areas, per-lead reports, opt-in profiles and query-string duplicates stay out.
  const disallow = ['/app/', '/team/', '/admin/', '/api/', '/check/', '/checkout/', '/b/', '/*?'];
  return {
    rules: [{ userAgent: '*', allow: '/', disallow }, ...AI_BOTS.map((userAgent) => ({ userAgent, allow: '/', disallow }))],
    sitemap: `${site.origin}/sitemap.xml`,
    host: site.origin,
  };
}
