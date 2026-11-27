import { NextResponse } from 'next/server';
import { appUrl } from '@/lib/env';
import { microsoftAuthorizeUrl } from '@/lib/outreach/mailbox';
import { requireUser } from '@/lib/session';
import { resolveWorkspaceAccess } from '@/lib/workspace';

export const dynamic = 'force-dynamic';

/** `?workspace=<id>` → Microsoft sign-in for the client's Outlook mailbox. */
export async function GET(request: Request): Promise<NextResponse> {
  const user = await requireUser();
  const workspaceId = new URL(request.url).searchParams.get('workspace') ?? '';
  await resolveWorkspaceAccess({ id: user.id, role: user.role }, workspaceId);
  try {
    return NextResponse.redirect(await microsoftAuthorizeUrl(workspaceId));
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Could not start the sign-in.';
    return NextResponse.redirect(`${appUrl()}/app/${workspaceId}/connections/outlook?error=${encodeURIComponent(message)}`);
  }
}
