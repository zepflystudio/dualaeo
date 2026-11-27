import { z } from 'zod';
import { writeAuditLog } from '@/lib/audit';
import { verifyInstallToken } from '@/lib/integrations/install-token';
import { saveWordPressCredentials } from '@/lib/integrations/wordpress';
import { consumeRateLimit } from '@/lib/rate-limit';

export const dynamic = 'force-dynamic';

const bodySchema = z.object({
  token: z.string().min(20).max(500),
  siteUrl: z.string().url().max(300),
  connectionKey: z.string().min(16).max(200),
  name: z.string().max(200).optional(),
  version: z.string().max(40).optional(),
});

/**
 * Called by the WordPress plugin on activation (class-aeo-connect.php). The
 * install token proves which workspace the download came from; we then ping
 * the site with the key it sent, so a forged handshake cannot connect a site
 * the sender does not control.
 */
export async function POST(request: Request): Promise<Response> {
  const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'unknown';
  const limited = await consumeRateLimit({ bucket: 'plugin-handshake', key: ip, limit: 20, windowSeconds: 60 * 60 }).catch(() => null);
  if (limited && !limited.allowed) return Response.json({ ok: false, error: 'Too many attempts.' }, { status: 429 });

  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ ok: false, error: 'Invalid handshake.' }, { status: 400 });

  const claim = verifyInstallToken(parsed.data.token, 'wp-install');
  if (!claim) return Response.json({ ok: false, error: 'This download has expired. Download the plugin again.' }, { status: 401 });

  // The URL comes from outside: refuse private and internal addresses before we call it.
  const { safeFetchText } = await import('@/lib/fetch/safeFetch');
  const reachable = await safeFetchText(parsed.data.siteUrl, { method: 'HEAD', timeoutMs: 8000 }).catch(() => null);
  if (!reachable) return Response.json({ ok: false, error: 'That site address cannot be reached.' }, { status: 400 });

  const ping = await saveWordPressCredentials({
    workspaceId: claim.workspaceId,
    siteUrl: parsed.data.siteUrl,
    connectionKey: parsed.data.connectionKey,
  });

  await writeAuditLog({
    actorId: null,
    action: ping.ok ? 'integration.connect.auto' : 'integration.connect.auto_failed',
    entity: 'Integration',
    entityId: `${claim.workspaceId}:WORDPRESS`,
    diff: { siteUrl: parsed.data.siteUrl, version: parsed.data.version ?? null },
  });

  if (ping.ok) {
    const { logAutopilotEvent } = await import('@/lib/autopilot/events');
    await logAutopilotEvent({ workspaceId: claim.workspaceId, kind: 'platform.connected', title: `WordPress connected: ${parsed.data.siteUrl}` });
    const { kickoffAutopilot } = await import('@/lib/autopilot/kickoff');
    await kickoffAutopilot(claim.workspaceId).catch(() => undefined);
  }

  return Response.json({ ok: ping.ok, message: ping.message }, { status: ping.ok ? 200 : 502 });
}
