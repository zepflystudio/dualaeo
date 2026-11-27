import { NextResponse } from 'next/server';
import { appUrl } from '@/lib/env';
import { normalizeShop, shopifyAuthorizeUrl } from '@/lib/integrations/shopify';
import { requireUser } from '@/lib/session';
import { resolveWorkspaceAccess } from '@/lib/workspace';

export const dynamic = 'force-dynamic';

/** `?workspace=<id>&shop=<store>.myshopify.com` → Shopify's install consent screen. */
export async function GET(request: Request): Promise<NextResponse> {
  const user = await requireUser();
  const params = new URL(request.url).searchParams;
  const workspaceId = params.get('workspace') ?? '';
  await resolveWorkspaceAccess({ id: user.id, role: user.role }, workspaceId);

  const back = `${appUrl()}/app/${workspaceId}/connections/shopify`;
  const shop = normalizeShop(params.get('shop') ?? '');
  if (!shop) return NextResponse.redirect(`${back}?error=${encodeURIComponent('Enter your store address, like mystore.myshopify.com.')}`);

  try {
    return NextResponse.redirect(await shopifyAuthorizeUrl(workspaceId, shop));
  } catch (error) {
    return NextResponse.redirect(`${back}?error=${encodeURIComponent(error instanceof Error ? error.message : 'Could not start the install.')}`);
  }
}
