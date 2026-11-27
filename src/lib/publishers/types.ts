/**
 * One vocabulary for every site platform (spec 20, A2–A4). An asset becomes a
 * `PublishOp`; each platform adapter declares which ops it can perform and
 * reports the live URL. Ops a platform cannot do natively fall through to the
 * any-site script tag when it is installed.
 */
export type FaqPair = { question: string; answer: string };

export type PublishOp =
  | {
      kind: 'post';
      title: string;
      slug: string;
      html: string;
      excerpt?: string;
      metaTitle?: string;
      metaDescription?: string;
      jsonLd?: string;
      tags?: string[];
      category?: string;
    }
  | { kind: 'page'; title: string; slug: string; html: string; metaTitle?: string; metaDescription?: string; jsonLd?: string }
  | { kind: 'faq'; title: string; slug: string; html: string; faqs: FaqPair[]; jsonLd: string; pageUrl?: string }
  | { kind: 'site_schema'; jsonLd: string }
  | { kind: 'page_meta'; url: string; title?: string; description?: string; jsonLd?: string; platformRef?: string }
  | { kind: 'llms_txt'; content: string }
  | { kind: 'alt_text'; items: { imageUrl: string; alt: string; pageUrl?: string }[] }
  | { kind: 'redirect'; from: string; to: string; code: 301 | 302 }
  | { kind: 'internal_links'; url: string; links: { anchor: string; href: string }[]; platformRef?: string }
  | { kind: 'robots'; allowAgents: string[]; sitemapUrl?: string }
  | { kind: 'home_meta'; description: string };

export type OpKind = PublishOp['kind'];

export type PublishOutcome = { url: string; platformRef?: string };

/** A page the platform knows about, used by the technical SEO autopilot (A6). */
export type InventoryPage = {
  url: string;
  title?: string;
  metaDescription?: string;
  pageType?: string;
  platformRef?: string;
  lastModifiedAt?: string;
  imagesMissingAlt?: { imageUrl: string; context?: string }[];
};

export interface SitePublisher {
  platform: 'wordpress' | 'shopify' | 'webflow' | 'wix' | 'snippet' | 'mock';
  capabilities: ReadonlySet<OpKind>;
  publish(op: PublishOp): Promise<PublishOutcome>;
  /** Pages, posts, products and images the platform can list for us. */
  inventory?(): Promise<InventoryPage[]>;
}

export class UnsupportedOp extends Error {
  constructor(platform: string, kind: OpKind) {
    super(`${platform} cannot do "${kind}" yet.`);
    this.name = 'UnsupportedOp';
  }
}

export const AI_CRAWLERS = ['GPTBot', 'OAI-SearchBot', 'ChatGPT-User', 'ClaudeBot', 'Claude-User', 'PerplexityBot', 'Google-Extended', 'Applebot-Extended', 'Bingbot'];
