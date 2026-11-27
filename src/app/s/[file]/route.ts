import { prisma } from '@/lib/db';
import { readSnippetConfig } from '@/lib/publishers/snippet';
import { snippetScript } from '@/lib/publishers/snippet-script';

export const dynamic = 'force-dynamic';

/**
 * Public endpoints of the any-site tag (spec 20, A4):
 *   /s/<publicKey>.js        the tag itself
 *   /s/<publicKey>.json      the config, for the Cloudflare edge worker
 *   /s/<publicKey>.llms.txt  the hosted llms.txt
 * The key is public by design: it only reads what is already shown on the client's site.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ file: string }> }): Promise<Response> {
  const { file } = await params;
  const match = /^([A-Za-z0-9_-]{8,40})\.(js|json|llms\.txt)$/.exec(file);
  if (!match) return new Response('Not found', { status: 404 });
  const [, publicKey, format] = match;

  const workspace = await prisma.workspace.findUnique({ where: { publicKey }, select: { id: true } });
  if (!workspace) return new Response('Not found', { status: 404 });

  const integration = await prisma.integration.findUnique({ where: { workspaceId_kind: { workspaceId: workspace.id, kind: 'SNIPPET' } } });
  const config = readSnippetConfig(integration?.meta);

  if (format === 'js') {
    // First load from the client's site proves the tag is installed; record it at most hourly.
    await prisma.integration
      .updateMany({
        where: {
          workspaceId: workspace.id,
          kind: 'SNIPPET',
          OR: [{ lastCheckedAt: null }, { lastCheckedAt: { lt: new Date(Date.now() - 60 * 60 * 1000) } }],
        },
        data: { status: 'CONNECTED', lastCheckedAt: new Date(), lastError: null },
      })
      .catch(() => undefined);
    return new Response(snippetScript(config), {
      headers: {
        'content-type': 'application/javascript; charset=utf-8',
        'cache-control': 'public, max-age=300, stale-while-revalidate=3600',
        'access-control-allow-origin': '*',
      },
    });
  }

  if (format === 'json') {
    return Response.json(config, { headers: { 'cache-control': 'public, max-age=300', 'access-control-allow-origin': '*' } });
  }

  if (!config.llmsTxt) return new Response('Not found', { status: 404 });
  return new Response(config.llmsTxt, { headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'public, max-age=3600' } });
}
