import { LEGAL_ENTITY } from '@/lib/site-settings';
import { Marked } from 'marked';
import sanitizeHtml from 'sanitize-html';

/**
 * CMS markdown → safe HTML (spec 11.2): rendered with `marked`, then an
 * allow-list sanitizer. Shortcodes like `[[checker]]` on their own line split
 * the body into segments that React renders as real components.
 */

export type Shortcode =
  | { name: 'checker' }
  | { name: 'pricing-table' }
  | { name: 'faq' }
  | { name: 'industry-stats' }
  | { name: 'city-stats' }
  | { name: 'related' }
  | { name: 'cta'; variant: 'audit' | 'starter' }
  | { name: 'tool'; tool: 'llms-txt' | 'crawler' | 'schema' | 'readiness' | 'aio' }
  | { name: 'report'; report: 'index' };

export type Segment = { kind: 'html'; html: string } | { kind: 'shortcode'; code: Shortcode };

const SHORTCODE_LINE = /^\s*\[\[([a-z-]+)(?::([a-z-]+))?\]\]\s*$/;

export function parseShortcode(raw: string): Shortcode | null {
  const match = raw.match(SHORTCODE_LINE);
  if (!match) return null;
  const [, name, arg] = match;
  switch (name) {
    case 'checker':
    case 'pricing-table':
    case 'faq':
    case 'industry-stats':
    case 'city-stats':
    case 'related':
      return arg ? null : { name };
    case 'cta':
      return arg === 'audit' || arg === 'starter' ? { name, variant: arg } : null;
    case 'tool':
      return arg === 'llms-txt' || arg === 'crawler' || arg === 'schema' || arg === 'readiness' || arg === 'aio'
        ? { name, tool: arg }
        : null;
    case 'report':
      return arg === 'index' ? { name, report: arg } : null;
    default:
      return null;
  }
}

const SANITIZE: sanitizeHtml.IOptions = {
  allowedTags: [
    'h2', 'h3', 'h4', 'p', 'a', 'ul', 'ol', 'li', 'strong', 'em', 'code', 'pre', 'blockquote',
    'table', 'thead', 'tbody', 'tr', 'th', 'td', 'hr', 'br', 'img', 'figure', 'figcaption', 'del',
  ],
  allowedAttributes: {
    a: ['href', 'title', 'rel'],
    img: ['src', 'alt', 'title', 'width', 'height', 'loading'],
    th: ['align'],
    td: ['align'],
    h2: ['id'],
    h3: ['id'],
    h4: ['id'],
    code: ['class'],
  },
  allowedSchemes: ['https', 'http', 'mailto'],
  allowedSchemesAppliedToAttributes: ['href', 'src'],
  transformTags: {
    // External links never pass link equity by accident and never open window.opener.
    a: (tagName, attribs) => {
      const href = attribs.href ?? '';
      const external = /^https?:\/\//.test(href);
      return { tagName, attribs: external ? { ...attribs, rel: 'noopener nofollow' } : attribs };
    },
    img: (tagName, attribs) => ({ tagName, attribs: { ...attribs, loading: 'lazy' } }),
    // The page template owns the only H1.
    h1: 'h2',
  },
};

function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/<[^>]+>/g, '')
    .replace(/&[a-z]+;/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 60);
}

const marked = new Marked({ gfm: true, breaks: false });
marked.use({
  renderer: {
    heading({ tokens, depth }) {
      const inner = this.parser.parseInline(tokens);
      const level = Math.min(4, Math.max(2, depth));
      return `<h${level} id="${slugify(inner)}">${inner}</h${level}>\n`;
    },
  },
});

/** Values content may reference as `{{name}}`, all from SiteSetting. */
export type ContentVariables = {
  brand: string;
  legalName?: string;
  address?: string;
  supportEmail?: string;
  domain?: string;
  booking?: string;
  governingLaw?: string;
};

export function variablesOf(site: {
  brandName: string;
  legalEntity: string;
  address: string;
  supportEmail: string;
  origin: string;
  bookingUrl?: string;
  governingLaw?: string;
}): ContentVariables {
  // Never 'X is run by X': fall back to the company, not the brand.
  const legalName = site.legalEntity || LEGAL_ENTITY;
  return {
    brand: site.brandName,
    // Until the admin fills these in, pages fall back to wording that stays true.
    legalName,
    governingLaw: site.governingLaw || `the laws of the place where ${legalName} is registered`,
    address: site.address || 'the registered address shown on our invoices',
    supportEmail: site.supportEmail,
    domain: site.origin.replace(/^https?:\/\//, ''),
    booking: site.bookingUrl ? `[book a call](${site.bookingUrl})` : `email ${site.supportEmail} and we'll send you times`,
  };
}

/** `{{brand}}`, `{{legalName}}`, `{{address}}`, `{{supportEmail}}`, `{{domain}}`; unknown names stay as written. */
export function applyVariables(markdown: string, variables: ContentVariables): string {
  return markdown.replace(
    /\{\{\s*(brand|legalName|address|supportEmail|domain|booking|governingLaw)\s*\}\}/g,
    (match, name: keyof ContentVariables) => variables[name] ?? match,
  );
}

export function renderMarkdown(markdown: string): string {
  return sanitizeHtml(marked.parse(markdown, { async: false }) as string, SANITIZE);
}

/** Splits a body into HTML and shortcode segments, in order. Unknown shortcodes are dropped. */
export function toSegments(markdown: string, variables: ContentVariables): Segment[] {
  const segments: Segment[] = [];
  let buffer: string[] = [];
  const flush = () => {
    const text = buffer.join('\n').trim();
    if (text) segments.push({ kind: 'html', html: renderMarkdown(text) });
    buffer = [];
  };
  for (const line of applyVariables(markdown, variables).split(/\r?\n/)) {
    if (SHORTCODE_LINE.test(line)) {
      const code = parseShortcode(line);
      if (code) {
        flush();
        segments.push({ kind: 'shortcode', code });
      }
    } else {
      buffer.push(line);
    }
  }
  flush();
  return segments;
}

/** Plain text for llms-full.txt, word counts and summaries (shortcodes removed). */
export function toPlainMarkdown(markdown: string, variables: ContentVariables): string {
  return applyVariables(markdown, variables)
    .split(/\r?\n/)
    .filter((line) => !SHORTCODE_LINE.test(line))
    .join('\n')
    .trim();
}
