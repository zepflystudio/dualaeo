import { createHmac, timingSafeEqual } from 'node:crypto';
import { prisma } from '@/lib/db';
import { getProviderConfig } from '@/lib/settings';

export const dynamic = 'force-dynamic';

/**
 * App lifecycle and the three privacy webhooks every public Shopify app must
 * answer. We hold no customer personal data from Shopify (only store content),
 * so the customer webhooks acknowledge; uninstall and shop/redact disconnect
 * the store and drop its token.
 */
export async function POST(request: Request): Promise<Response> {
  const raw = await request.text();
  const config = await getProviderConfig('shopify').catch(() => ({}) as Record<string, string>);
  const given = request.headers.get('x-shopify-hmac-sha256') ?? '';
  if (!config.apiSecret) return new Response('Not configured', { status: 503 });

  const expected = Buffer.from(createHmac('sha256', config.apiSecret).update(raw).digest('base64'));
  const actual = Buffer.from(given);
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) return new Response('Bad signature', { status: 401 });

  const topic = request.headers.get('x-shopify-topic') ?? '';
  const shop = request.headers.get('x-shopify-shop-domain') ?? '';

  if (topic === 'app/uninstalled' || topic === 'shop/redact') {
    const rows = await prisma.integration.findMany({ where: { kind: 'SHOPIFY' } });
    for (const row of rows.filter((integration) => (integration.meta as { shop?: string } | null)?.shop === shop)) {
      await prisma.integration.update({
        where: { id: row.id },
        data: { status: 'NOT_CONNECTED', encryptedCredentials: null, lastError: 'The app was uninstalled from the store.' },
      });
    }
  }
  return new Response('ok');
}
