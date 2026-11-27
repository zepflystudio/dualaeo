import { renderMarkdown } from '@/lib/content/markdown';
import { sanitizeAiHtml, sanitizeJsonLd } from '@/lib/sanitize';
import type { AssetModel } from '@/generated/prisma/models';
import { AI_CRAWLERS, type FaqPair, type PublishOp } from './types';

type AssetLike = Pick<AssetModel, 'type' | 'title' | 'content' | 'targetUrl'> & { meta?: unknown };

export function slugify(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 80);
}

export function slugFromUrl(url: string | null | undefined, fallback: string): string {
  if (url) {
    try {
      const last = new URL(url).pathname.split('/').filter(Boolean).at(-1);
      if (last) return slugify(last);
    } catch {
      // not a URL; use the fallback
    }
  }
  return slugify(fallback);
}

/** Splits the H1 off a Markdown draft: platforms take the title separately. */
export function splitTitle(markdown: string, fallback: string): { title: string; body: string } {
  const match = /^#\s+(.+)\s*$/m.exec(markdown);
  if (!match) return { title: fallback, body: markdown };
  return { title: match[1].trim(), body: markdown.replace(match[0], '').trim() };
}

export function markdownToHtml(markdown: string): string {
  return sanitizeAiHtml(renderMarkdown(markdown));
}

/** Reads the FAQ pairs back out of an FAQ block (HTML + JSON-LD). */
export function faqPairs(content: string): FaqPair[] {
  const jsonld = content.split('<!-- JSON-LD -->')[1];
  if (jsonld) {
    try {
      const parsed = JSON.parse(jsonld) as { mainEntity?: { name?: string; acceptedAnswer?: { text?: string } }[] };
      const pairs = (parsed.mainEntity ?? [])
        .map((entry) => ({ question: entry.name ?? '', answer: entry.acceptedAnswer?.text ?? '' }))
        .filter((pair) => pair.question && pair.answer);
      if (pairs.length) return pairs;
    } catch {
      // fall through to the HTML
    }
  }
  const pairs: FaqPair[] = [];
  const pattern = /<h3>([\s\S]*?)<\/h3>\s*<p>([\s\S]*?)<\/p>/gi;
  for (let match = pattern.exec(content); match; match = pattern.exec(content)) {
    pairs.push({ question: match[1].replace(/<[^>]+>/g, '').trim(), answer: match[2].replace(/<[^>]+>/g, '').trim() });
  }
  return pairs;
}

function meta(asset: AssetLike): Record<string, unknown> {
  return asset.meta && typeof asset.meta === 'object' ? (asset.meta as Record<string, unknown>) : {};
}

function str(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() ? value.trim() : undefined;
}

function json<T>(content: string): T {
  return JSON.parse(content) as T;
}

/**
 * The one mapping from a stored asset to a platform-neutral operation.
 * Structured types (PAGE_META, ALT_TEXT, REDIRECT, INTERNAL_LINKS) keep a JSON body.
 */
export function opForAsset(asset: AssetLike): PublishOp {
  const extra = meta(asset);
  switch (asset.type) {
    case 'SCHEMA': {
      const jsonLd = sanitizeJsonLd(asset.content);
      if (!jsonLd) throw new Error('The JSON-LD did not parse, so it was not published.');
      return { kind: 'site_schema', jsonLd };
    }
    case 'LLMS_TXT':
      return { kind: 'llms_txt', content: asset.content };
    case 'META':
      return { kind: 'home_meta', description: asset.content.replace(/<[^>]+>/g, '').trim().slice(0, 320) };
    case 'FAQ': {
      const [html, jsonLdRaw] = asset.content.split('<!-- JSON-LD -->');
      const jsonLd = sanitizeJsonLd((jsonLdRaw ?? '').trim()) ?? '';
      return {
        kind: 'faq',
        title: asset.title.replace(/\s+—.*$/, '') || 'Frequently asked questions',
        slug: slugFromUrl(asset.targetUrl, 'faq'),
        html: sanitizeAiHtml(html),
        faqs: faqPairs(asset.content),
        jsonLd,
        pageUrl: asset.targetUrl ?? undefined,
      };
    }
    case 'PAGE': {
      const { title, body } = splitTitle(asset.content, asset.title);
      return {
        kind: 'page',
        title,
        slug: str(extra.slug) ?? slugFromUrl(asset.targetUrl, title),
        html: markdownToHtml(body),
        metaTitle: str(extra.metaTitle),
        metaDescription: str(extra.metaDescription),
        jsonLd: str(extra.jsonLd),
      };
    }
    case 'BLOG_POST': {
      const { title, body } = splitTitle(asset.content, asset.title);
      return {
        kind: 'post',
        title,
        slug: str(extra.slug) ?? slugify(title),
        html: markdownToHtml(body),
        excerpt: str(extra.excerpt),
        metaTitle: str(extra.metaTitle),
        metaDescription: str(extra.metaDescription),
        jsonLd: str(extra.jsonLd),
        tags: Array.isArray(extra.tags) ? extra.tags.filter((tag): tag is string => typeof tag === 'string') : undefined,
        category: str(extra.category),
      };
    }
    case 'PAGE_META': {
      const body = json<{ url: string; title?: string; description?: string; jsonLd?: string; platformRef?: string }>(asset.content);
      return { kind: 'page_meta', ...body };
    }
    case 'ALT_TEXT':
      return { kind: 'alt_text', items: json<{ items: { imageUrl: string; alt: string; pageUrl?: string }[] }>(asset.content).items };
    case 'REDIRECT': {
      const body = json<{ from: string; to: string; code?: 301 | 302 }>(asset.content);
      return { kind: 'redirect', from: body.from, to: body.to, code: body.code ?? 301 };
    }
    case 'INTERNAL_LINKS': {
      const body = json<{ url: string; links: { anchor: string; href: string }[]; platformRef?: string }>(asset.content);
      return { kind: 'internal_links', ...body };
    }
    case 'ROBOTS': {
      const body = asset.content.trim().startsWith('{') ? json<{ allowAgents?: string[]; sitemapUrl?: string }>(asset.content) : {};
      return { kind: 'robots', allowAgents: body.allowAgents ?? AI_CRAWLERS, sitemapUrl: body.sitemapUrl };
    }
    case 'GBP_POST':
    case 'REVIEW_REPLY':
      throw new Error(`${asset.type} is published to Google Business Profile, not to the site.`);
  }
}
