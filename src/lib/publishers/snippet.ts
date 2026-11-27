import { randomBytes } from 'node:crypto';
import { prisma } from '@/lib/db';
import { appUrl } from '@/lib/env';
import type { Prisma } from '@/generated/prisma/client';
import type { OpKind, PublishOp, PublishOutcome, SitePublisher } from './types';

/**
 * Any site (spec 20, A4): one script tag, `<script src="/s/<publicKey>.js" defer>`,
 * plus an optional Cloudflare Worker that applies the same config on the server
 * so crawlers that do not run JavaScript see it too. "Publishing" here means
 * writing the config the tag and the worker read.
 */
export type SnippetPage = {
  title?: string;
  description?: string;
  jsonLd?: string[];
  faqHtml?: string;
};

export type SnippetConfig = {
  siteJsonLd?: string;
  homeDescription?: string;
  llmsTxt?: string;
  pages: Record<string, SnippetPage>;
  redirects: Record<string, { to: string; code: 301 | 302 }>;
  altText: Record<string, string>;
  updatedAt?: string;
};

const CAPABILITIES: ReadonlySet<OpKind> = new Set<OpKind>(['faq', 'site_schema', 'page_meta', 'llms_txt', 'alt_text', 'redirect', 'home_meta']);

export function emptySnippetConfig(): SnippetConfig {
  return { pages: {}, redirects: {}, altText: {} };
}

export function readSnippetConfig(meta: unknown): SnippetConfig {
  const value = (meta && typeof meta === 'object' ? (meta as { config?: Partial<SnippetConfig> }).config : undefined) ?? {};
  return { ...emptySnippetConfig(), ...value, pages: value.pages ?? {}, redirects: value.redirects ?? {}, altText: value.altText ?? {} };
}

export function pathOf(url: string): string {
  try {
    const path = new URL(url).pathname;
    return path.length > 1 ? path.replace(/\/$/, '') : '/';
  } catch {
    return url.startsWith('/') ? url : `/${url}`;
  }
}

/** Applies one op to the config. Pure, so the tag's behaviour is unit-tested without a browser. */
export function applyOp(config: SnippetConfig, op: PublishOp): { config: SnippetConfig; path: string } {
  const next: SnippetConfig = structuredClone(config);
  const page = (path: string) => (next.pages[path] ??= {});
  switch (op.kind) {
    case 'site_schema':
      next.siteJsonLd = op.jsonLd;
      return { config: next, path: '/' };
    case 'home_meta':
      next.homeDescription = op.description;
      page('/').description = op.description;
      return { config: next, path: '/' };
    case 'llms_txt':
      next.llmsTxt = op.content;
      return { config: next, path: '/llms.txt' };
    case 'page_meta': {
      const path = pathOf(op.url);
      const entry = page(path);
      if (op.title) entry.title = op.title;
      if (op.description) entry.description = op.description;
      if (op.jsonLd) entry.jsonLd = [op.jsonLd];
      return { config: next, path };
    }
    case 'faq': {
      const path = op.pageUrl ? pathOf(op.pageUrl) : `/${op.slug}`;
      const entry = page(path);
      entry.faqHtml = op.html;
      entry.jsonLd = [...(entry.jsonLd ?? []).filter((block) => !block.includes('"FAQPage"')), op.jsonLd];
      return { config: next, path };
    }
    case 'redirect':
      next.redirects[pathOf(op.from)] = { to: op.to, code: op.code };
      return { config: next, path: pathOf(op.from) };
    case 'alt_text':
      for (const item of op.items) next.altText[item.imageUrl] = item.alt;
      return { config: next, path: '/' };
    default:
      throw Object.assign(new Error(`The script tag cannot do "${op.kind}".`), { name: 'UnsupportedOp' });
  }
}

/** Gives the workspace its public tag id the first time one is needed. */
export async function ensurePublicKey(workspaceId: string): Promise<string> {
  const workspace = await prisma.workspace.findUniqueOrThrow({ where: { id: workspaceId }, select: { publicKey: true } });
  if (workspace.publicKey) return workspace.publicKey;
  const publicKey = randomBytes(12).toString('base64url');
  await prisma.workspace.update({ where: { id: workspaceId }, data: { publicKey } });
  return publicKey;
}

export async function snippetTag(workspaceId: string): Promise<string> {
  return `<script src="${appUrl()}/s/${await ensurePublicKey(workspaceId)}.js" defer></script>`;
}

export async function snippetPublisher(workspaceId: string): Promise<SitePublisher> {
  const workspace = await prisma.workspace.findUniqueOrThrow({ where: { id: workspaceId }, select: { domain: true } });
  return {
    platform: 'snippet',
    capabilities: CAPABILITIES,
    async publish(op: PublishOp): Promise<PublishOutcome> {
      const integration = await prisma.integration.findUnique({ where: { workspaceId_kind: { workspaceId, kind: 'SNIPPET' } } });
      const meta = (integration?.meta ?? {}) as Record<string, unknown>;
      const { config, path } = applyOp(readSnippetConfig(meta), op);
      config.updatedAt = new Date().toISOString();
      await prisma.integration.upsert({
        where: { workspaceId_kind: { workspaceId, kind: 'SNIPPET' } },
        create: { workspaceId, kind: 'SNIPPET', status: 'CONNECTED', meta: { config } as unknown as Prisma.InputJsonValue },
        update: { meta: { ...meta, config } as unknown as Prisma.InputJsonValue },
      });
      return { url: op.kind === 'redirect' ? op.to : `https://${workspace.domain}${path}` };
    },
  };
}
