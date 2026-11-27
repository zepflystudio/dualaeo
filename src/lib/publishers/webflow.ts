import { withTimeout } from '@/lib/concurrency';
import { mergeIntegrationMeta, readIntegration, saveIntegration } from '@/lib/integrations/credentials';
import { prisma } from '@/lib/db';
import { appUrl } from '@/lib/env';
import { ensurePublicKey } from './snippet';
import { insertLinks } from './html';
import type { InventoryPage, OpKind, PublishOp, PublishOutcome, SitePublisher } from './types';

/**
 * Webflow Data API v2 with a site API token (spec 20, A4). Blog posts become
 * live CMS items; page titles and descriptions use the Pages API. On connect
 * we register the any-site tag as site custom code, so FAQ schema, site schema,
 * redirects and llms.txt flow through the tag.
 */
export type WebflowCredentials = { token: string; siteId: string };

type WebflowMeta = {
  siteId?: string;
  siteName?: string;
  baseUrl?: string;
  collectionId?: string;
  collectionSlug?: string;
  bodyField?: string;
  summaryField?: string;
  lastSitePublishAt?: number;
};

const API = 'https://api.webflow.com/v2';
const CAPABILITIES: ReadonlySet<OpKind> = new Set<OpKind>(['post', 'page_meta', 'alt_text', 'internal_links']);

async function webflow<T>(token: string, path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  return withTimeout(30_000, async (signal) => {
    const response = await fetch(`${API}${path}`, {
      method: init.method ?? 'GET',
      signal,
      headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json', accept: 'application/json' },
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
    });
    const text = await response.text();
    if (!response.ok) throw new Error(`Webflow returned ${response.status}: ${text.slice(0, 200)}`);
    return (text ? JSON.parse(text) : {}) as T;
  });
}

type Site = { id: string; displayName: string; shortName: string; customDomains?: { id: string; url: string }[] };
type Collection = { id: string; slug: string; displayName: string };
type Field = { slug: string; type: string; displayName: string };

/** Picks the site for the workspace domain and the blog collection with its body and summary fields. */
export async function connectWebflow(input: { workspaceId: string; token: string; domain: string }): Promise<{ ok: boolean; message: string }> {
  try {
    const { sites } = await webflow<{ sites: Site[] }>(input.token, '/sites');
    const bare = input.domain.replace(/^www\./, '');
    const site = sites.find((candidate) => candidate.customDomains?.some((custom) => custom.url.replace(/^www\./, '').includes(bare))) ?? sites[0];
    if (!site) return { ok: false, message: 'That token cannot see any Webflow site.' };

    const { collections } = await webflow<{ collections: Collection[] }>(input.token, `/sites/${site.id}/collections`);
    const blog = collections.find((collection) => /blog|post|article|news|insight/i.test(collection.slug));
    let bodyField: string | undefined;
    let summaryField: string | undefined;
    if (blog) {
      const detail = await webflow<{ fields: Field[] }>(input.token, `/collections/${blog.id}`);
      bodyField = detail.fields.find((field) => field.type === 'RichText')?.slug;
      summaryField = detail.fields.find((field) => field.type === 'PlainText' && /summary|excerpt|intro|description/i.test(field.slug))?.slug;
    }

    const custom = site.customDomains?.[0]?.url;
    const meta: WebflowMeta = {
      siteId: site.id,
      siteName: site.displayName,
      baseUrl: custom ? `https://${custom.replace(/^https?:\/\//, '')}` : `https://${site.shortName}.webflow.io`,
      collectionId: blog?.id,
      collectionSlug: blog?.slug,
      bodyField,
      summaryField,
    };
    await saveIntegration<WebflowCredentials>({ workspaceId: input.workspaceId, kind: 'WEBFLOW', credentials: { token: input.token, siteId: site.id }, meta, ok: true });

    // The tag carries what Webflow's API cannot set (schema, FAQ markup, redirects, llms.txt).
    const installed = await installTag(input.workspaceId, input.token, site.id).catch(() => false);
    return {
      ok: true,
      message: `Connected to ${site.displayName}.${blog ? ` Blog posts go to "${blog.displayName}".` : ' No blog collection found yet; posts will start once one exists.'}${installed ? '' : ' Add the script tag under Site settings → Custom code to enable schema.'}`,
    };
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : 'Could not reach Webflow.' };
  }
}

async function installTag(workspaceId: string, token: string, siteId: string): Promise<boolean> {
  const key = await ensurePublicKey(workspaceId);
  const loader = `(function(){var s=document.createElement('script');s.src='${appUrl()}/s/${key}.js';s.defer=true;document.head.appendChild(s);})();`;
  const script = await webflow<{ id: string; version: string }>(token, `/sites/${siteId}/registered_scripts/inline`, {
    method: 'POST',
    body: { sourceCode: loader, version: '1.0.0', displayName: 'BrandStudio360' },
  });
  await webflow(token, `/sites/${siteId}/custom_code`, {
    method: 'PUT',
    body: { scripts: [{ id: script.id, location: 'header', version: script.version }] },
  });
  await prisma.integration.upsert({
    where: { workspaceId_kind: { workspaceId, kind: 'SNIPPET' } },
    create: { workspaceId, kind: 'SNIPPET', status: 'CONNECTED', meta: { installedBy: 'webflow' }, lastCheckedAt: new Date() },
    update: { status: 'CONNECTED', lastCheckedAt: new Date() },
  });
  return true;
}

/** Webflow allows one site publish a minute; page SEO changes need one. */
async function publishSite(integrationId: string, credentials: WebflowCredentials, meta: WebflowMeta): Promise<void> {
  if (meta.lastSitePublishAt && Date.now() - meta.lastSitePublishAt < 65_000) return;
  await webflow(credentials.token, `/sites/${credentials.siteId}/publish`, { method: 'POST', body: { publishToWebflowSubdomain: true } }).catch(() => undefined);
  await mergeIntegrationMeta(integrationId, { lastSitePublishAt: Date.now() });
}

export async function webflowPublisher(workspaceId: string): Promise<SitePublisher> {
  const integration = await readIntegration<WebflowCredentials>(workspaceId, 'WEBFLOW');
  if (!integration) throw new Error('Webflow is not connected for this workspace.');
  const { credentials, id } = integration;
  const meta = integration.meta as WebflowMeta;
  const base = meta.baseUrl ?? '';

  async function publish(op: PublishOp): Promise<PublishOutcome> {
    switch (op.kind) {
      case 'post': {
        if (!meta.collectionId || !meta.bodyField) throw Object.assign(new Error('This Webflow site has no blog collection with a rich-text body.'), { name: 'UnsupportedOp' });
        const fieldData: Record<string, unknown> = { name: op.title, slug: op.slug, [meta.bodyField]: op.html };
        if (meta.summaryField && op.excerpt) fieldData[meta.summaryField] = op.excerpt;
        const existing = await webflow<{ items: { id: string; fieldData: { slug: string } }[] }>(
          credentials.token,
          `/collections/${meta.collectionId}/items?slug=${encodeURIComponent(op.slug)}`,
        ).catch(() => ({ items: [] }));
        const match = existing.items.find((item) => item.fieldData.slug === op.slug);
        const item = match
          ? await webflow<{ id: string }>(credentials.token, `/collections/${meta.collectionId}/items/${match.id}/live`, { method: 'PATCH', body: { fieldData } })
          : await webflow<{ id: string }>(credentials.token, `/collections/${meta.collectionId}/items/live`, { method: 'POST', body: { fieldData, isDraft: false } });
        return { url: `${base}/${meta.collectionSlug ?? 'blog'}/${op.slug}`, platformRef: item.id };
      }
      case 'page_meta': {
        const pageId = op.platformRef ?? (await pageIdForUrl(op.url));
        if (!pageId) throw new Error(`No Webflow page at ${op.url}.`);
        await webflow(credentials.token, `/pages/${pageId}`, {
          method: 'PUT',
          body: { seo: { ...(op.title ? { title: op.title } : {}), ...(op.description ? { description: op.description } : {}) } },
        });
        await publishSite(id, credentials, meta);
        return { url: op.url, platformRef: pageId };
      }
      case 'alt_text': {
        for (const item of op.items.filter((entry) => !entry.imageUrl.startsWith('http'))) {
          await webflow(credentials.token, `/assets/${item.imageUrl}`, { method: 'PATCH', body: { altText: item.alt } }).catch(() => undefined);
        }
        await publishSite(id, credentials, meta);
        return { url: `${base}/` };
      }
      case 'internal_links': {
        if (!meta.collectionId || !meta.bodyField || !op.platformRef) throw Object.assign(new Error('Internal links are added to Webflow blog posts only.'), { name: 'UnsupportedOp' });
        const item = await webflow<{ fieldData: Record<string, string> }>(credentials.token, `/collections/${meta.collectionId}/items/${op.platformRef}`);
        const { html, added } = insertLinks(item.fieldData[meta.bodyField] ?? '', op.links);
        if (added) {
          await webflow(credentials.token, `/collections/${meta.collectionId}/items/${op.platformRef}/live`, { method: 'PATCH', body: { fieldData: { [meta.bodyField]: html } } });
        }
        return { url: op.url, platformRef: op.platformRef };
      }
      default:
        throw Object.assign(new Error(`Webflow cannot do "${op.kind}" through its API.`), { name: 'UnsupportedOp' });
    }
  }

  async function pageIdForUrl(url: string): Promise<string | undefined> {
    const path = new URL(url).pathname.replace(/\/$/, '') || '/';
    const pages = await listPages();
    return pages.find((page) => (page.publishedPath || '/') === path)?.id;
  }

  async function listPages(): Promise<{ id: string; title: string; publishedPath?: string; seo?: { title?: string; description?: string }; lastUpdated?: string }[]> {
    const result = await webflow<{ pages: { id: string; title: string; publishedPath?: string; seo?: { title?: string; description?: string }; lastUpdated?: string }[] }>(
      credentials.token,
      `/sites/${credentials.siteId}/pages?limit=100`,
    );
    return result.pages;
  }

  async function inventory(): Promise<InventoryPage[]> {
    const pages = await listPages();
    const assets = await webflow<{ assets: { id: string; altText?: string | null; hostedUrl: string }[] }>(credentials.token, `/sites/${credentials.siteId}/assets?limit=100`).catch(() => ({ assets: [] }));
    const missing = assets.assets.filter((asset) => !asset.altText && /\.(png|jpe?g|webp|gif|avif)$/i.test(asset.hostedUrl));
    return pages.map((page, index) => ({
      url: `${base}${page.publishedPath ?? '/'}`,
      title: page.seo?.title || page.title,
      metaDescription: page.seo?.description ?? '',
      pageType: 'page',
      platformRef: page.id,
      lastModifiedAt: page.lastUpdated,
      // Webflow assets are site-wide, so they are reported once, on the first page.
      imagesMissingAlt: index === 0 ? missing.slice(0, 40).map((asset) => ({ imageUrl: asset.id, context: asset.hostedUrl })) : [],
    }));
  }

  return { platform: 'webflow', capabilities: CAPABILITIES, publish, inventory };
}
