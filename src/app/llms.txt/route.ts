import { llmsTxt } from '@/lib/seo/llms';

export const dynamic = 'force-dynamic';

/** Generated from published pages (spec 11.6). */
export async function GET(): Promise<Response> {
  return new Response(await llmsTxt(false), {
    headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'public, max-age=3600' },
  });
}
