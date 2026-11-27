import { withTimeout } from '@/lib/concurrency';
import { readIntegration, saveIntegration } from '@/lib/integrations/credentials';
import type { OpKind, PublishOp, PublishOutcome, SitePublisher } from './types';

/**
 * Wix REST with an account API key + site id (spec 20, A4). Blog posts are
 * created and published through the Blog API, with the HTML converted to
 * Wix's rich-content format by the Ricos API. Wix offers no API for page SEO
 * or site custom code to API-key clients, so everything else goes through the
 * any-site tag the client pastes once under Settings → Custom code.
 */
export type WixCredentials = { apiKey: string; siteId: string; memberId?: string };

const API = 'https://www.wixapis.com';
const CAPABILITIES: ReadonlySet<OpKind> = new Set<OpKind>(['post']);

async function wix<T>(credentials: WixCredentials, path: string, body?: unknown, method = 'POST'): Promise<T> {
  return withTimeout(30_000, async (signal) => {
    const response = await fetch(`${API}${path}`, {
      method,
      signal,
      headers: { authorization: credentials.apiKey, 'wix-site-id': credentials.siteId, 'content-type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await response.text();
    if (!response.ok) throw new Error(`Wix returned ${response.status}: ${text.slice(0, 200)}`);
    return (text ? JSON.parse(text) : {}) as T;
  });
}

export async function connectWix(input: { workspaceId: string; apiKey: string; siteId: string; memberId?: string }): Promise<{ ok: boolean; message: string }> {
  const credentials: WixCredentials = { apiKey: input.apiKey.trim(), siteId: input.siteId.trim(), memberId: input.memberId?.trim() || undefined };
  try {
    // A cheap authenticated read proves the key and site id belong together.
    const result = await wix<{ categories?: unknown[] }>(credentials, '/blog/v3/categories/query', { query: { paging: { limit: 1 } } });
    await saveIntegration<WixCredentials>({ workspaceId: input.workspaceId, kind: 'WIX', credentials, meta: { siteId: credentials.siteId, blog: Array.isArray(result.categories) }, ok: true });
    return { ok: true, message: 'Connected to Wix. Blog posts will publish automatically.' };
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Could not reach Wix.';
    await saveIntegration<WixCredentials>({ workspaceId: input.workspaceId, kind: 'WIX', credentials, meta: { siteId: credentials.siteId }, ok: false, error: message });
    return { ok: false, message };
  }
}

export async function wixPublisher(workspaceId: string): Promise<SitePublisher> {
  const integration = await readIntegration<WixCredentials>(workspaceId, 'WIX');
  if (!integration) throw new Error('Wix is not connected for this workspace.');
  const { credentials } = integration;

  async function publish(op: PublishOp): Promise<PublishOutcome> {
    if (op.kind !== 'post') throw Object.assign(new Error(`Wix cannot do "${op.kind}" through its API.`), { name: 'UnsupportedOp' });

    const converted = await wix<{ document: unknown }>(credentials, '/ricos/v1/ricos-document/convert/to-ricos', { html: op.html });
    const seoTags = [
      ...(op.metaTitle ? [{ type: 'title', children: op.metaTitle }] : []),
      ...(op.metaDescription ? [{ type: 'meta', props: { name: 'description', content: op.metaDescription } }] : []),
    ];
    const created = await wix<{ draftPost: { id: string; url?: { base?: string; path?: string } } }>(credentials, '/blog/v3/draft-posts', {
      draftPost: {
        title: op.title,
        richContent: converted.document,
        excerpt: op.excerpt,
        seoSlug: op.slug,
        ...(credentials.memberId ? { memberId: credentials.memberId } : {}),
        ...(seoTags.length ? { seoData: { tags: seoTags } } : {}),
      },
      publish: true,
      fieldsets: ['URL'],
    });
    const url = created.draftPost.url ? `${created.draftPost.url.base ?? ''}${created.draftPost.url.path ?? ''}` : '';
    if (!url) throw new Error('Wix created the post but did not return its URL.');
    return { url, platformRef: created.draftPost.id };
  }

  return { platform: 'wix', capabilities: CAPABILITIES, publish };
}
