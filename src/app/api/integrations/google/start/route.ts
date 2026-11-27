import { NextResponse } from 'next/server';
import { z } from 'zod';
import { writeAuditLog } from '@/lib/audit';
import { appUrl } from '@/lib/env';
import { buildAuthorizeUrl, mockTokens, saveGoogleConnection } from '@/lib/integrations/google';
import { requireUser } from '@/lib/session';
import { ForbiddenError, NotFoundError, resolveWorkspaceAccess } from '@/lib/workspace';

export const dynamic = 'force-dynamic';

const querySchema = z.object({
  workspaceId: z.string().min(1).max(60),
  kind: z.enum(['GSC', 'GBP', 'GMAIL']),
});

/** Starts the Google consent flow, or connects a simulated account in mock mode. */
export async function GET(request: Request): Promise<NextResponse> {
  const user = await requireUser();
  const parsed = querySchema.safeParse(
    Object.fromEntries(new URL(request.url).searchParams.entries()),
  );
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid request.' }, { status: 400 });
  }

  try {
    await resolveWorkspaceAccess({ id: user.id, role: user.role }, parsed.data.workspaceId);
  } catch (error) {
    if (error instanceof ForbiddenError || error instanceof NotFoundError) {
      return NextResponse.json({ error: 'Not found.' }, { status: 404 });
    }
    throw error;
  }

  const result = await buildAuthorizeUrl(parsed.data);
  const back = `${appUrl()}/app/${parsed.data.workspaceId}/connections/${parsed.data.kind.toLowerCase()}`;

  if (result.mode === 'redirect') {
    return NextResponse.redirect(result.url);
  }

  await saveGoogleConnection({
    workspaceId: parsed.data.workspaceId,
    kind: parsed.data.kind,
    tokens: mockTokens(parsed.data.kind),
    meta: { connectedBy: user.email, simulated: true },
  });

  await writeAuditLog({
    actorId: user.id,
    action: 'integration.connect.mock',
    entity: 'Integration',
    entityId: `${parsed.data.workspaceId}:${parsed.data.kind}`,
    diff: { reason: result.reason },
  });

  return NextResponse.redirect(`${back}?connected=mock`);
}
