import { sitemapFileXml } from '@/lib/seo/sitemap';

export const dynamic = 'force-dynamic';

/** /sitemaps/<segment>.xml and /sitemaps/<segment>-<n>.xml */
export async function GET(_request: Request, { params }: { params: Promise<{ file: string }> }): Promise<Response> {
  const { file } = await params;
  const xml = file.endsWith('.xml') ? await sitemapFileXml(file.slice(0, -4)) : null;
  if (!xml) return new Response('Not found', { status: 404 });
  return new Response(xml, {
    headers: { 'content-type': 'application/xml; charset=utf-8', 'cache-control': 'public, max-age=3600' },
  });
}
