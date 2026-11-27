import { decryptJson } from '@/lib/crypto';
import { prisma } from '@/lib/db';
import { getProviderConfig } from '@/lib/settings';
import { normalizeShop, shopifyGraphql, verifyProxySignature, type ShopifyCredentials } from '@/lib/integrations/shopify';

export const dynamic = 'force-dynamic';

/**
 * Shopify app proxy (storefront `/apps/brandstudio360/*` → here). Serves
 * `llms.txt` from the shop's `brandstudio360.llms_txt` metafield. Every request
 * is signed by Shopify with the app secret.
 */
export async function GET(request: Request, { params }: { params: Promise<{ path: string[] }> }): Promise<Response> {
  const { path } = await params;
  const search = new URL(request.url).searchParams;
  const config = await getProviderConfig('shopify').catch(() => ({}) as Record<string, string>);
  if (!config.apiSecret || !verifyProxySignature(search, config.apiSecret)) return new Response('Forbidden', { status: 403 });
  if (path.join('/') !== 'llms.txt') return new Response('Not found', { status: 404 });

  const shop = normalizeShop(search.get('shop') ?? '');
  if (!shop) return new Response('Not found', { status: 404 });

  const integrations = await prisma.integration.findMany({ where: { kind: 'SHOPIFY', status: 'CONNECTED' } });
  const match = integrations.find((row) => (row.meta as { shop?: string } | null)?.shop === shop);
  if (!match?.encryptedCredentials) return new Response('Not found', { status: 404 });

  const credentials = decryptJson<ShopifyCredentials>(match.encryptedCredentials);
  const data = await shopifyGraphql<{ shop: { metafield: { value: string } | null } }>(
    credentials,
    '{ shop { metafield(namespace: "brandstudio360", key: "llms_txt") { value } } }',
  ).catch(() => null);
  const text = data?.shop.metafield?.value;
  if (!text) return new Response('Not found', { status: 404 });

  return new Response(text, {
    headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'public, max-age=3600' },
  });
}
