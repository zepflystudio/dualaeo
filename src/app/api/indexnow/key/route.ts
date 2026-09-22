import { indexNowKey } from '@/lib/seo/indexnow';

export const dynamic = 'force-dynamic';

/** Serves /<key>.txt (rewritten here by middleware) only for our own key. */
export async function GET(request: Request): Promise<Response> {
  const requested = new URL(request.url).searchParams.get('key') ?? '';
  const key = await indexNowKey();
  if (requested !== key) return new Response('Not found', { status: 404 });
  return new Response(key, { headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'public, max-age=3600' } });
}
