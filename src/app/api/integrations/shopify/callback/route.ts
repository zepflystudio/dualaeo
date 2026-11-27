import { NextResponse } from 'next/server';
import { writeAuditLog } from '@/lib/audit';
import { appUrl } from '@/lib/env';
import { completeShopifyInstall } from '@/lib/integrations/shopify';
import { verifyInstallToken } from '@/lib/integrations/install-token';

export const dynamic = 'force-dynamic';

/**
 * Shopify redirects here after the merchant approves the install. The query is
 * HMAC-signed by Shopify and the state is our own signed token, so no session
 * is needed (the merchant may approve from the Shopify admin on another device).
 */
export async function GET(request: Request): Promise<NextResponse> {
  const params = new URL(request.url).searchParams;
  const claim = verifyInstallToken(params.get('state') ?? '', 'oauth-state');
  const back = claim ? `${appUrl()}/app/${claim.workspaceId}/connections/shopify` : `${appUrl()}/app`;

  try {
    const { workspaceId, shop } = await completeShopifyInstall(params);
    await writeAuditLog({
      actorId: null,
      action: 'integration.connect',
      entity: 'Integration',
      entityId: `${workspaceId}:SHOPIFY`,
      diff: { shop },
    });
    const { logAutopilotEvent } = await import('@/lib/autopilot/events');
    await logAutopilotEvent({ workspaceId, kind: 'platform.connected', title: `Shopify connected: ${shop}` });
    const { kickoffAutopilot } = await import('@/lib/autopilot/kickoff');
    await kickoffAutopilot(workspaceId).catch(() => undefined);
    return NextResponse.redirect(`${back}?connected=1`);
  } catch (error) {
    return NextResponse.redirect(`${back}?error=${encodeURIComponent(error instanceof Error ? error.message : 'install_failed')}`);
  }
}
