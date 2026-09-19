import sanitizeHtml from 'sanitize-html';

/**
 * AI-drafted HTML is never trusted. Anything we render or publish goes through
 * here first: a strict allow-list, no scripts, no event handlers, no styles.
 */
const OPTIONS: sanitizeHtml.IOptions = {
  allowedTags: [
    'h2',
    'h3',
    'h4',
    'p',
    'ul',
    'ol',
    'li',
    'strong',
    'em',
    'b',
    'i',
    'br',
    'hr',
    'blockquote',
    'a',
    'table',
    'thead',
    'tbody',
    'tr',
    'th',
    'td',
  ],
  allowedAttributes: {
    a: ['href', 'title', 'rel', 'target'],
  },
  allowedSchemes: ['http', 'https', 'mailto', 'tel'],
  // Anything not on the list is dropped along with its contents.
  disallowedTagsMode: 'discard',
  nonTextTags: ['style', 'script', 'textarea', 'option', 'noscript'],
  transformTags: {
    a: sanitizeHtml.simpleTransform('a', { rel: 'noreferrer noopener' }),
  },
};

export function sanitizeAiHtml(html: string): string {
  return sanitizeHtml(html, OPTIONS);
}

/** Strips every tag — used for plain-text parts and previews. */
export function toPlainText(html: string): string {
  return sanitizeHtml(html, { allowedTags: [], allowedAttributes: {} })
    .replace(/\s+/g, ' ')
    .trim();
}

/** JSON-LD must be an object we can re-serialise, never raw markup. */
export function sanitizeJsonLd(content: string): string | null {
  try {
    const parsed: unknown = JSON.parse(content);
    if (!parsed || typeof parsed !== 'object') return null;
    return JSON.stringify(parsed);
  } catch {
    return null;
  }
}
