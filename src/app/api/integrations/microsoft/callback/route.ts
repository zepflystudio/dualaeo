import { NextResponse } from 'next/server';
import { writeAuditLog } from '@/lib/audit';
import { appUrl } from '@/lib/env';
import { verifyInstallToken } from '@/lib/integrations/install-token';
import { completeMicrosoftConnect } from '@/lib/outreach/mailbox';
import { requireUser } from '@/lib/session';
import { resolveWorkspaceAccess } from '@/lib/workspace';

export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<NextResponse> {
  const user = await requireUser();
  const params = new URL(request.url).searchParams;
  const claim = verifyInstallToken(params.get('state') ?? '', 'oauth-state');
  if (!claim) return NextResponse.redirect(`${appUrl()}/app?error=microsoft_state`);
  await resolveWorkspaceAccess({ id: user.id, role: user.role }, claim.workspaceId);
  const back = `${appUrl()}/app/${claim.workspaceId}/connections/outlook`;

  try {
    const { email } = await completeMicrosoftConnect(params);
    await writeAuditLog({ actorId: user.id, action: 'integration.connect', entity: 'Integration', entityId: `${claim.workspaceId}:OUTLOOK`, diff: { email } });
    return NextResponse.redirect(`${back}?connected=1`);
  } catch (error) {
    return NextResponse.redirect(`${back}?error=${encodeURIComponent(error instanceof Error ? error.message : 'connect_failed')}`);
  }
}
