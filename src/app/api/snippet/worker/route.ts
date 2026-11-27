import { appUrl } from '@/lib/env';
import { ensurePublicKey } from '@/lib/publishers/snippet';
import { edgeWorkerSource } from '@/lib/publishers/snippet-script';
import { requireUser } from '@/lib/session';
import { resolveWorkspaceAccess } from '@/lib/workspace';

export const dynamic = 'force-dynamic';

/** `?workspace=<id>`: the Cloudflare Worker for that workspace, ready to paste into Workers. */
export async function GET(request: Request): Promise<Response> {
  const user = await requireUser();
  const workspaceId = new URL(request.url).searchParams.get('workspace') ?? '';
  await resolveWorkspaceAccess({ id: user.id, role: user.role }, workspaceId);
  const key = await ensurePublicKey(workspaceId);
  return new Response(edgeWorkerSource(`${appUrl()}/s/${key}.json`), {
    headers: {
      'content-type': 'application/javascript; charset=utf-8',
      'content-disposition': 'attachment; filename="brandstudio360-worker.js"',
      'cache-control': 'no-store',
    },
  });
}
