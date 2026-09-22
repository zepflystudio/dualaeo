import { sitemapIndexXml } from '@/lib/seo/sitemap';

export const dynamic = 'force-dynamic';

/** Sitemap index of the segmented sitemaps (spec 11.6). */
export async function GET(): Promise<Response> {
  return new Response(await sitemapIndexXml(), {
    headers: { 'content-type': 'application/xml; charset=utf-8', 'cache-control': 'public, max-age=3600' },
  });
}
