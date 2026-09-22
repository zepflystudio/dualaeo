import { llmsTxt } from '@/lib/seo/llms';

export const dynamic = 'force-dynamic';

/** The same pages as /llms.txt, with their text. */
export async function GET(): Promise<Response> {
  return new Response(await llmsTxt(true), {
    headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'public, max-age=3600' },
  });
}
