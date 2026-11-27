import { NextResponse } from 'next/server';
import { writeAuditLog } from '@/lib/audit';
import { appUrl } from '@/lib/env';
import { decodeState, exchangeCode, saveGoogleConnection } from '@/lib/integrations/google';
import { requireUser } from '@/lib/session';
import { ForbiddenError, NotFoundError, resolveWorkspaceAccess } from '@/lib/workspace';

export const dynamic = 'force-dynamic';

/** Google redirects here after consent. State is signed, so it cannot be forged. */
export async function GET(request: Request): Promise<NextResponse> {
  const user = await requireUser();
  const params = new URL(request.url).searchParams;

  const state = decodeState(params.get('state'));
  if (!state) {
    return NextResponse.redirect(`${appUrl()}/app?error=google_state`);
  }

  const back = `${appUrl()}/app/${state.workspaceId}/connections/${state.kind.toLowerCase()}`;

  try {
    await resolveWorkspaceAccess({ id: user.id, role: user.role }, state.workspaceId);
  } catch (error) {
    if (error instanceof ForbiddenError || error instanceof NotFoundError) {
      return NextResponse.redirect(`${appUrl()}/app?error=forbidden`);
    }
    throw error;
  }

  const error = params.get('error');
  if (error) {
    return NextResponse.redirect(`${back}?error=${encodeURIComponent(error)}`);
  }

  const code = params.get('code');
  if (!code) return NextResponse.redirect(`${back}?error=missing_code`);

  try {
    const tokens = await exchangeCode({ code, kind: state.kind });
    await saveGoogleConnection({
      workspaceId: state.workspaceId,
      kind: state.kind,
      tokens,
      meta: { connectedBy: user.email },
    });

    if (state.kind === 'GMAIL') {
      const { rememberGmailAddress } = await import('@/lib/outreach/mailbox');
      await rememberGmailAddress(state.workspaceId).catch(() => undefined);
    }

    await writeAuditLog({
      actorId: user.id,
      action: 'integration.connect',
      entity: 'Integration',
      entityId: `${state.workspaceId}:${state.kind}`,
      diff: { scope: tokens.scope, hasRefreshToken: Boolean(tokens.refreshToken) },
    });

    return NextResponse.redirect(`${back}?connected=1`);
  } catch (exchangeError) {
    const message = exchangeError instanceof Error ? exchangeError.message : 'exchange_failed';
    return NextResponse.redirect(`${back}?error=${encodeURIComponent(message)}`);
  }
}
