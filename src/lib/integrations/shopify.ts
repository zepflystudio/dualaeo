import { createHmac, timingSafeEqual } from 'node:crypto';
import { withTimeout } from '@/lib/concurrency';
import { decryptJson, encryptJson } from '@/lib/crypto';
import { prisma } from '@/lib/db';
import { appUrl } from '@/lib/env';
import { getProviderConfig } from '@/lib/settings';
import { createInstallToken, verifyInstallToken } from './install-token';

/**
 * Shopify app (spec 20, A3): OAuth install, Admin GraphQL client. The app's
 * API key and secret live in /admin/integrations (provider `shopify`); each
 * store's offline access token is stored encrypted on its Integration row.
 */
export type ShopifyCredentials = { shop: string; accessToken: string; scope: string };

export const SHOPIFY_SCOPES = [
  'read_products',
  'write_products',
  'read_content',
  'write_content',
  'read_online_store_pages',
  'write_online_store_pages',
  'read_online_store_navigation',
  'write_online_store_navigation',
  'read_files',
  'write_files',
  'read_themes',
];

const DEFAULT_API_VERSION = '2025-10';

export function normalizeShop(raw: string): string | null {
  const host = raw.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '');
  const shop = host.endsWith('.myshopify.com') ? host : `${host}.myshopify.com`;
  return /^[a-z0-9][a-z0-9-]*\.myshopify\.com$/.test(shop) ? shop : null;
}

export function shopifyRedirectUri(): string {
  return `${appUrl()}/api/integrations/shopify/callback`;
}

async function appConfig(): Promise<{ apiKey: string; apiSecret: string; apiVersion: string; appHandle: string }> {
  const config = await getProviderConfig('shopify');
  if (!config.apiKey || !config.apiSecret) throw new Error('The Shopify app keys are not set in /admin/integrations.');
  return {
    apiKey: config.apiKey,
    apiSecret: config.apiSecret,
    apiVersion: config.apiVersion || DEFAULT_API_VERSION,
    appHandle: config.appHandle || 'brandstudio360',
  };
}

export async function shopifyAuthorizeUrl(workspaceId: string, shop: string): Promise<string> {
  const { apiKey } = await appConfig();
  const state = createInstallToken(workspaceId, 'oauth-state', 15 * 60 * 1000);
  const params = new URLSearchParams({
    client_id: apiKey,
    scope: SHOPIFY_SCOPES.join(','),
    redirect_uri: shopifyRedirectUri(),
    state,
  });
  return `https://${shop}/admin/oauth/authorize?${params.toString()}`;
}

/** Shopify signs the callback query with the app secret (hex HMAC over the sorted params minus `hmac`). */
export function verifyShopifyHmac(params: URLSearchParams, secret: string): boolean {
  const given = params.get('hmac');
  if (!given) return false;
  const message = [...params.entries()]
    .filter(([key]) => key !== 'hmac' && key !== 'signature')
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, value]) => `${key}=${value}`)
    .join('&');
  const expected = Buffer.from(createHmac('sha256', secret).update(message).digest('hex'));
  const actual = Buffer.from(given);
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

/** App proxy requests carry `signature`: hex HMAC over sorted `key=value` pairs joined with nothing. */
export function verifyProxySignature(params: URLSearchParams, secret: string): boolean {
  const given = params.get('signature');
  if (!given) return false;
  const message = [...params.entries()]
    .filter(([key]) => key !== 'signature')
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, value]) => `${key}=${value}`)
    .join('');
  const expected = Buffer.from(createHmac('sha256', secret).update(message).digest('hex'));
  const actual = Buffer.from(given);
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

export async function completeShopifyInstall(params: URLSearchParams): Promise<{ workspaceId: string; shop: string }> {
  const { apiKey, apiSecret } = await appConfig();
  if (!verifyShopifyHmac(params, apiSecret)) throw new Error('Shopify signature did not match.');
  const claim = verifyInstallToken(params.get('state') ?? '', 'oauth-state');
  if (!claim) throw new Error('This install link has expired. Start again from your dashboard.');
  const shop = normalizeShop(params.get('shop') ?? '');
  const code = params.get('code');
  if (!shop || !code) throw new Error('Shopify did not send the store and code.');

  const token = await withTimeout(20_000, async (signal) => {
    const response = await fetch(`https://${shop}/admin/oauth/access_token`, {
      method: 'POST',
      signal,
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ client_id: apiKey, client_secret: apiSecret, code }),
    });
    if (!response.ok) throw new Error(`Shopify returned ${response.status} for the token exchange.`);
    return (await response.json()) as { access_token: string; scope: string };
  });

  const credentials: ShopifyCredentials = { shop, accessToken: token.access_token, scope: token.scope };
  await prisma.integration.upsert({
    where: { workspaceId_kind: { workspaceId: claim.workspaceId, kind: 'SHOPIFY' } },
    create: {
      workspaceId: claim.workspaceId,
      kind: 'SHOPIFY',
      status: 'CONNECTED',
      encryptedCredentials: encryptJson(credentials),
      meta: { shop, scope: token.scope },
      lastCheckedAt: new Date(),
    },
    update: {
      status: 'CONNECTED',
      encryptedCredentials: encryptJson(credentials),
      meta: { shop, scope: token.scope },
      lastCheckedAt: new Date(),
      lastError: null,
    },
  });
  return { workspaceId: claim.workspaceId, shop };
}

export async function getShopifyCredentials(workspaceId: string): Promise<ShopifyCredentials | null> {
  const integration = await prisma.integration.findUnique({ where: { workspaceId_kind: { workspaceId, kind: 'SHOPIFY' } } });
  if (!integration?.encryptedCredentials || integration.status !== 'CONNECTED') return null;
  try {
    return decryptJson<ShopifyCredentials>(integration.encryptedCredentials);
  } catch {
    return null;
  }
}

/** Admin GraphQL. Throws on transport errors and on `userErrors` returned by mutations. */
export async function shopifyGraphql<T>(credentials: ShopifyCredentials, query: string, variables: Record<string, unknown> = {}): Promise<T> {
  const config = await getProviderConfig('shopify').catch(() => ({}) as Record<string, string>);
  const version = config.apiVersion || DEFAULT_API_VERSION;
  const body = await withTimeout(30_000, async (signal) => {
    const response = await fetch(`https://${credentials.shop}/admin/api/${version}/graphql.json`, {
      method: 'POST',
      signal,
      headers: { 'content-type': 'application/json', 'x-shopify-access-token': credentials.accessToken },
      body: JSON.stringify({ query, variables }),
    });
    if (!response.ok) throw new Error(`Shopify returned ${response.status}.`);
    return (await response.json()) as { data?: T; errors?: { message: string }[] };
  });
  if (body.errors?.length) throw new Error(`Shopify: ${body.errors[0].message}`);
  if (!body.data) throw new Error('Shopify returned no data.');

  for (const value of Object.values(body.data as Record<string, unknown>)) {
    const userErrors = (value as { userErrors?: { message: string }[] } | null)?.userErrors;
    if (userErrors?.length) throw new Error(`Shopify: ${userErrors[0].message}`);
  }
  return body.data;
}

/** Deep link that opens the theme editor with our app embed switched on (the one step Shopify requires a merchant to click). */
export async function appEmbedActivationUrl(shop: string): Promise<string> {
  const { apiKey, appHandle } = await appConfig();
  return `https://${shop}/admin/themes/current/editor?context=apps&activateAppId=${apiKey}/${appHandle}-seo`;
}
