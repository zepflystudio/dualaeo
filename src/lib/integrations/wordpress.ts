import { createHmac, randomUUID } from 'node:crypto';
import { decryptJson, encryptJson } from '@/lib/crypto';
import { prisma } from '@/lib/db';
import { withTimeout } from '@/lib/concurrency';
import { sanitizeAiHtml, sanitizeJsonLd } from '@/lib/sanitize';
import type { AssetModel } from '@/generated/prisma/models';

export type WordPressCredentials = {
  siteUrl: string;
  connectionKey: string;
};

export type WordPressPingResult = {
  ok: boolean;
  message: string;
  site?: string;
  name?: string;
  version?: string;
};

const TIMEOUT_MS = 20_000;

export function normalizeSiteUrl(raw: string): string {
  const trimmed = raw.trim().replace(/\/+$/, '');
  const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  return new URL(withScheme).origin;
}

/**
 * Signs the body the same way the plugin verifies it: HMAC-SHA256 over
 * `timestamp.nonce.body`, with a five-minute window and a single-use nonce.
 */
export function signRequest(
  body: string,
  key: string,
  now: Date = new Date(),
): { signature: string; timestamp: string; nonce: string } {
  const timestamp = Math.floor(now.getTime() / 1000).toString();
  const nonce = randomUUID();
  const signature = createHmac('sha256', key)
    .update(`${timestamp}.${nonce}.${body}`)
    .digest('hex');
  return { signature, timestamp, nonce };
}

export async function callWordPress<T>(
  credentials: WordPressCredentials,
  path: string,
  payload: unknown,
): Promise<T> {
  const body = JSON.stringify(payload ?? {});
  const { signature, timestamp, nonce } = signRequest(body, credentials.connectionKey);

  return withTimeout(TIMEOUT_MS, async (signal) => {
    const response = await fetch(`${credentials.siteUrl}/wp-json/aeo/v1${path}`, {
      method: 'POST',
      signal,
      headers: {
        'content-type': 'application/json',
        'x-aeo-signature': signature,
        'x-aeo-timestamp': timestamp,
        'x-aeo-nonce': nonce,
      },
      body,
      cache: 'no-store',
    });

    const text = await response.text();
    if (!response.ok) {
      throw new Error(`WordPress returned ${response.status}: ${text.slice(0, 300)}`);
    }
    return JSON.parse(text) as T;
  });
}

export async function getWordPressCredentials(
  workspaceId: string,
): Promise<WordPressCredentials | null> {
  const integration = await prisma.integration.findUnique({
    where: { workspaceId_kind: { workspaceId, kind: 'WORDPRESS' } },
  });
  if (!integration?.encryptedCredentials) return null;

  try {
    return decryptJson<WordPressCredentials>(integration.encryptedCredentials);
  } catch {
    return null;
  }
}

export async function saveWordPressCredentials(input: {
  workspaceId: string;
  siteUrl: string;
  connectionKey: string;
}): Promise<WordPressPingResult> {
  const credentials: WordPressCredentials = {
    siteUrl: normalizeSiteUrl(input.siteUrl),
    connectionKey: input.connectionKey.trim(),
  };

  const ping = await pingWordPress(credentials);

  await prisma.integration.upsert({
    where: { workspaceId_kind: { workspaceId: input.workspaceId, kind: 'WORDPRESS' } },
    create: {
      workspaceId: input.workspaceId,
      kind: 'WORDPRESS',
      status: ping.ok ? 'CONNECTED' : 'ERROR',
      encryptedCredentials: encryptJson(credentials),
      meta: { siteUrl: credentials.siteUrl, name: ping.name ?? null, version: ping.version ?? null },
      lastCheckedAt: new Date(),
      lastError: ping.ok ? null : ping.message,
    },
    update: {
      status: ping.ok ? 'CONNECTED' : 'ERROR',
      encryptedCredentials: encryptJson(credentials),
      meta: { siteUrl: credentials.siteUrl, name: ping.name ?? null, version: ping.version ?? null },
      lastCheckedAt: new Date(),
      lastError: ping.ok ? null : ping.message,
    },
  });

  return ping;
}

export async function pingWordPress(
  credentials: WordPressCredentials,
): Promise<WordPressPingResult> {
  try {
    const body = await callWordPress<{ ok?: boolean; site?: string; name?: string; version?: string }>(
      credentials,
      '/ping',
      {},
    );
    return {
      ok: Boolean(body.ok),
      message: body.ok ? `Connected to ${body.name ?? body.site ?? 'the site'}.` : 'Unexpected reply.',
      site: body.site,
      name: body.name,
      version: body.version,
    };
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : String(error) };
  }
}

/** Pushes one approved asset and returns the live URL the plugin reports. */
export async function publishToWordPress(input: {
  workspaceId: string;
  asset: Pick<AssetModel, 'type' | 'title' | 'content' | 'targetUrl'>;
}): Promise<string> {
  const credentials = await getWordPressCredentials(input.workspaceId);
  if (!credentials) throw new Error('WordPress is not connected for this workspace.');

  const result = await callWordPress<{ ok?: boolean; url?: string; postId?: number }>(
    credentials,
    '/publish',
    {
      type: input.asset.type,
      title: input.asset.title,
      content: safeContent(input.asset.type, input.asset.content),
      targetUrl: input.asset.targetUrl ?? '',
    },
  );

  if (!result.ok || !result.url) throw new Error('WordPress did not confirm the publish.');

  await prisma.integration.update({
    where: { workspaceId_kind: { workspaceId: input.workspaceId, kind: 'WORDPRESS' } },
    data: { lastCheckedAt: new Date(), lastError: null, status: 'CONNECTED' },
  });

  return result.url;
}

/**
 * AI-drafted markup is sanitised before it leaves us. Schema is re-serialised
 * from parsed JSON; FAQ HTML is run through the allow-list, keeping its JSON-LD
 * block intact; plain-text assets pass through untouched.
 */
function safeContent(type: AssetModel['type'], content: string): string {
  if (type === 'SCHEMA') {
    const json = sanitizeJsonLd(content);
    if (!json) throw new Error('The JSON-LD did not parse, so it was not published.');
    return json;
  }

  if (type === 'FAQ') {
    const [html, jsonld] = content.split('<!-- JSON-LD -->');
    const safeJsonLd = jsonld ? sanitizeJsonLd(jsonld.trim()) : null;
    return safeJsonLd
      ? `${sanitizeAiHtml(html)}

<!-- JSON-LD -->
${safeJsonLd}`
      : sanitizeAiHtml(html);
  }

  if (type === 'PAGE' || type === 'META') {
    // Markdown and plain text — the plugin escapes it when building HTML.
    return content;
  }

  return content;
}

/** Confirms the published URL actually serves. */
export async function verifyPublishedUrl(url: string): Promise<boolean> {
  try {
    return await withTimeout(10_000, async (signal) => {
      const response = await fetch(url, { signal, redirect: 'follow', cache: 'no-store' });
      return response.ok;
    });
  } catch {
    return false;
  }
}
