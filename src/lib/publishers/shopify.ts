import { getShopifyCredentials, shopifyGraphql, type ShopifyCredentials } from '@/lib/integrations/shopify';
import { insertLinks } from './html';
import type { InventoryPage, OpKind, PublishOp, PublishOutcome, SitePublisher } from './types';

/**
 * Shopify (spec 20, A3). Content goes through the Admin GraphQL API; JSON-LD
 * and FAQ schema are stored as `brandstudio360.*` metafields and printed by
 * the theme app embed (shopify-app/extensions/brandstudio360-seo). llms.txt is
 * served through the app proxy, with a /llms.txt URL redirect pointing at it.
 * robots.txt is theme code on Shopify, so `robots` is not offered here.
 */
const CAPABILITIES: ReadonlySet<OpKind> = new Set<OpKind>([
  'post',
  'page',
  'faq',
  'site_schema',
  'page_meta',
  'llms_txt',
  'alt_text',
  'redirect',
  'internal_links',
]);

const NS = 'brandstudio360';

type Credentials = ShopifyCredentials;

async function shopGid(credentials: Credentials): Promise<{ id: string; url: string }> {
  const data = await shopifyGraphql<{ shop: { id: string; primaryDomain: { url: string } } }>(
    credentials,
    '{ shop { id primaryDomain { url } } }',
  );
  return { id: data.shop.id, url: data.shop.primaryDomain.url.replace(/\/$/, '') };
}

async function setMetafields(credentials: Credentials, ownerId: string, fields: { namespace: string; key: string; type: string; value: string }[]) {
  if (fields.length === 0) return;
  await shopifyGraphql(
    credentials,
    `mutation set($metafields: [MetafieldsSetInput!]!) { metafieldsSet(metafields: $metafields) { userErrors { field message } } }`,
    { metafields: fields.map((field) => ({ ...field, ownerId })) },
  );
}

function seoFields(title?: string, description?: string, jsonLd?: string) {
  return [
    ...(title ? [{ namespace: 'global', key: 'title_tag', type: 'single_line_text_field', value: title.slice(0, 70) }] : []),
    ...(description ? [{ namespace: 'global', key: 'description_tag', type: 'multi_line_text_field', value: description.slice(0, 320) }] : []),
    ...(jsonLd ? [{ namespace: NS, key: 'jsonld', type: 'json', value: jsonLd }] : []),
  ];
}

async function firstBlog(credentials: Credentials): Promise<string> {
  const data = await shopifyGraphql<{ blogs: { nodes: { id: string; handle: string }[] } }>(credentials, '{ blogs(first: 10) { nodes { id handle } } }');
  const blog = data.blogs.nodes.find((node) => /news|blog|journal/.test(node.handle)) ?? data.blogs.nodes[0];
  if (blog) return blog.id;
  const created = await shopifyGraphql<{ blogCreate: { blog: { id: string } } }>(
    credentials,
    'mutation { blogCreate(blog: { title: "Blog" }) { blog { id } userErrors { message } } }',
  );
  return created.blogCreate.blog.id;
}

async function upsertArticle(credentials: Credentials, op: Extract<PublishOp, { kind: 'post' }>): Promise<PublishOutcome> {
  const blogId = await firstBlog(credentials);
  const existing = await shopifyGraphql<{ articles: { nodes: { id: string }[] } }>(
    credentials,
    'query find($q: String!) { articles(first: 1, query: $q) { nodes { id } } }',
    { q: `handle:${op.slug}` },
  );
  const article = {
    title: op.title,
    handle: op.slug,
    body: op.html,
    summary: op.excerpt ?? null,
    tags: op.tags ?? [],
    isPublished: true,
  };

  let id: string;
  let handle: string;
  let blogHandle: string;
  if (existing.articles.nodes[0]) {
    const updated = await shopifyGraphql<{ articleUpdate: { article: { id: string; handle: string; blog: { handle: string } } } }>(
      credentials,
      'mutation update($id: ID!, $article: ArticleUpdateInput!) { articleUpdate(id: $id, article: $article) { article { id handle blog { handle } } userErrors { message } } }',
      { id: existing.articles.nodes[0].id, article },
    );
    ({ id, handle } = updated.articleUpdate.article);
    blogHandle = updated.articleUpdate.article.blog.handle;
  } else {
    const created = await shopifyGraphql<{ articleCreate: { article: { id: string; handle: string; blog: { handle: string } } } }>(
      credentials,
      'mutation create($article: ArticleCreateInput!) { articleCreate(article: $article) { article { id handle blog { handle } } userErrors { message } } }',
      { article: { ...article, blogId, author: { name: 'Editorial team' } } },
    );
    ({ id, handle } = created.articleCreate.article);
    blogHandle = created.articleCreate.article.blog.handle;
  }

  await setMetafields(credentials, id, seoFields(op.metaTitle, op.metaDescription, op.jsonLd));
  const shop = await shopGid(credentials);
  return { url: `${shop.url}/blogs/${blogHandle}/${handle}`, platformRef: id };
}

async function upsertPage(
  credentials: Credentials,
  input: { title: string; slug: string; html: string; metaTitle?: string; metaDescription?: string; jsonLd?: string; faqJsonLd?: string },
): Promise<PublishOutcome> {
  const existing = await shopifyGraphql<{ pages: { nodes: { id: string }[] } }>(
    credentials,
    'query find($q: String!) { pages(first: 1, query: $q) { nodes { id } } }',
    { q: `handle:${input.slug}` },
  );
  const page = { title: input.title, handle: input.slug, body: input.html, isPublished: true };
  let id: string;
  let handle: string;
  if (existing.pages.nodes[0]) {
    const updated = await shopifyGraphql<{ pageUpdate: { page: { id: string; handle: string } } }>(
      credentials,
      'mutation update($id: ID!, $page: PageUpdateInput!) { pageUpdate(id: $id, page: $page) { page { id handle } userErrors { message } } }',
      { id: existing.pages.nodes[0].id, page },
    );
    ({ id, handle } = updated.pageUpdate.page);
  } else {
    const created = await shopifyGraphql<{ pageCreate: { page: { id: string; handle: string } } }>(
      credentials,
      'mutation create($page: PageCreateInput!) { pageCreate(page: $page) { page { id handle } userErrors { message } } }',
      { page },
    );
    ({ id, handle } = created.pageCreate.page);
  }
  await setMetafields(credentials, id, [
    ...seoFields(input.metaTitle, input.metaDescription, input.jsonLd),
    ...(input.faqJsonLd ? [{ namespace: NS, key: 'faq_jsonld', type: 'json', value: input.faqJsonLd }] : []),
  ]);
  const shop = await shopGid(credentials);
  return { url: `${shop.url}/pages/${handle}`, platformRef: id };
}

/** Resource GID for a storefront URL: products, collections, pages, articles. */
async function resourceForUrl(credentials: Credentials, url: string): Promise<string | null> {
  const path = new URL(url).pathname.replace(/\/$/, '');
  const match = /\/(products|collections|pages|blogs\/[^/]+)\/([^/]+)$/.exec(path);
  if (!match) return null;
  const [, section, handle] = match;
  const root = section.startsWith('blogs') ? 'articles' : section;
  const data = await shopifyGraphql<Record<string, { nodes: { id: string }[] }>>(
    credentials,
    `query find($q: String!) { ${root}(first: 1, query: $q) { nodes { id } } }`,
    { q: `handle:${handle}` },
  );
  return data[root]?.nodes[0]?.id ?? null;
}

async function publish(credentials: Credentials, op: PublishOp): Promise<PublishOutcome> {
  switch (op.kind) {
    case 'post':
      return upsertArticle(credentials, op);
    case 'page':
      return upsertPage(credentials, op);
    case 'faq':
      return upsertPage(credentials, { title: op.title, slug: op.slug, html: op.html, faqJsonLd: op.jsonLd });
    case 'site_schema': {
      const shop = await shopGid(credentials);
      await setMetafields(credentials, shop.id, [{ namespace: NS, key: 'site_jsonld', type: 'json', value: op.jsonLd }]);
      return { url: `${shop.url}/` };
    }
    case 'llms_txt': {
      const shop = await shopGid(credentials);
      await setMetafields(credentials, shop.id, [{ namespace: NS, key: 'llms_txt', type: 'multi_line_text_field', value: op.content }]);
      // /llms.txt → the app proxy, which serves the metafield. Creating it twice is harmless.
      await shopifyGraphql(
        credentials,
        'mutation r($redirect: UrlRedirectInput!) { urlRedirectCreate(urlRedirect: $redirect) { userErrors { message } } }',
        { redirect: { path: '/llms.txt', target: '/apps/brandstudio360/llms.txt' } },
      ).catch((error: unknown) => {
        if (!(error instanceof Error && /taken|exists/i.test(error.message))) throw error;
      });
      return { url: `${shop.url}/llms.txt` };
    }
    case 'page_meta': {
      const id = op.platformRef ?? (await resourceForUrl(credentials, op.url));
      if (!id) throw new Error(`No Shopify product, collection, page or article at ${op.url}.`);
      await setMetafields(credentials, id, seoFields(op.title, op.description, op.jsonLd));
      return { url: op.url, platformRef: id };
    }
    case 'alt_text': {
      // Inventory hands us MediaImage GIDs as imageUrl for Shopify images.
      const files = op.items.filter((item) => item.imageUrl.startsWith('gid://')).map((item) => ({ id: item.imageUrl, alt: item.alt.slice(0, 512) }));
      if (files.length) {
        await shopifyGraphql(credentials, 'mutation f($files: [FileUpdateInput!]!) { fileUpdate(files: $files) { userErrors { message } } }', { files });
      }
      const shop = await shopGid(credentials);
      return { url: `${shop.url}/` };
    }
    case 'redirect': {
      const from = new URL(op.from, 'https://x.invalid').pathname;
      await shopifyGraphql(
        credentials,
        'mutation r($redirect: UrlRedirectInput!) { urlRedirectCreate(urlRedirect: $redirect) { userErrors { message } } }',
        { redirect: { path: from, target: op.to } },
      );
      return { url: op.to };
    }
    case 'internal_links': {
      const id = op.platformRef ?? (await resourceForUrl(credentials, op.url));
      if (!id || !/Article|Page/.test(id)) throw new Error('Internal links are added to Shopify pages and blog articles only.');
      const isArticle = id.includes('Article');
      const read = await shopifyGraphql<{ node: { body: string } | null }>(
        credentials,
        `query b($id: ID!) { node(id: $id) { ... on ${isArticle ? 'Article' : 'Page'} { body } } }`,
        { id },
      );
      const { html, added } = insertLinks(read.node?.body ?? '', op.links);
      if (added > 0) {
        await shopifyGraphql(
          credentials,
          isArticle
            ? 'mutation u($id: ID!, $body: String!) { articleUpdate(id: $id, article: { body: $body }) { userErrors { message } } }'
            : 'mutation u($id: ID!, $body: String!) { pageUpdate(id: $id, page: { body: $body }) { userErrors { message } } }',
          { id, body: html },
        );
      }
      return { url: op.url, platformRef: id };
    }
    default:
      throw Object.assign(new Error(`Shopify cannot do "${op.kind}".`), { name: 'UnsupportedOp' });
  }
}

type MediaNode = { id?: string; alt?: string | null; image?: { url: string } | null };

async function inventory(credentials: Credentials): Promise<InventoryPage[]> {
  const data = await shopifyGraphql<{
    products: { nodes: { id: string; title: string; onlineStoreUrl: string | null; updatedAt: string; seo: { description: string | null }; media: { nodes: MediaNode[] } }[] };
    collections: { nodes: { id: string; title: string; handle: string; updatedAt: string; seo: { description: string | null } }[] };
    pages: { nodes: { id: string; title: string; handle: string; updatedAt: string }[] };
    shop: { primaryDomain: { url: string } };
  }>(
    credentials,
    `{
      shop { primaryDomain { url } }
      products(first: 100, query: "status:active") { nodes { id title onlineStoreUrl updatedAt seo { description } media(first: 10) { nodes { ... on MediaImage { id alt image { url } } } } } }
      collections(first: 100) { nodes { id title handle updatedAt seo { description } } }
      pages(first: 100) { nodes { id title handle updatedAt } }
    }`,
  );
  const base = data.shop.primaryDomain.url.replace(/\/$/, '');
  return [
    ...data.products.nodes
      .filter((product) => product.onlineStoreUrl)
      .map((product) => ({
        url: product.onlineStoreUrl as string,
        title: product.title,
        metaDescription: product.seo.description ?? '',
        pageType: 'product',
        platformRef: product.id,
        lastModifiedAt: product.updatedAt,
        imagesMissingAlt: product.media.nodes
          .filter((media) => media.id && media.image && !media.alt)
          .map((media) => ({ imageUrl: media.id as string, context: `${product.title} (${media.image?.url ?? ''})` })),
      })),
    ...data.collections.nodes.map((collection) => ({
      url: `${base}/collections/${collection.handle}`,
      title: collection.title,
      metaDescription: collection.seo.description ?? '',
      pageType: 'collection',
      platformRef: collection.id,
      lastModifiedAt: collection.updatedAt,
    })),
    ...data.pages.nodes.map((page) => ({
      url: `${base}/pages/${page.handle}`,
      title: page.title,
      pageType: 'page',
      platformRef: page.id,
      lastModifiedAt: page.updatedAt,
    })),
  ];
}

export async function shopifyPublisher(workspaceId: string): Promise<SitePublisher> {
  const credentials = await getShopifyCredentials(workspaceId);
  if (!credentials) throw new Error('Shopify is not connected for this workspace.');
  return {
    platform: 'shopify',
    capabilities: CAPABILITIES,
    publish: (op) => publish(credentials, op),
    inventory: () => inventory(credentials),
  };
}
