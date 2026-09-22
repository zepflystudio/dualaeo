import { parse, type HTMLElement } from 'node-html-parser';

/**
 * Read-only facts from a fetched HTML page, using a real parser (spec 12.3:
 * never regex HTML). Scripts are never executed — we only read markup.
 */
export type PageFacts = {
  title: string | null;
  metaDescription: string | null;
  canonical: string | null;
  headings: { level: number; text: string }[];
  h1Count: number;
  jsonLd: unknown[];
  /** Visible text length before any JavaScript runs. */
  textLength: number;
  text: string;
  links: string[];
  landmarks: { main: boolean; nav: boolean; header: boolean; footer: boolean };
  inputs: number;
  labelledInputs: number;
  images: number;
  imagesWithAlt: number;
  lang: string | null;
};

function clean(value: string | null | undefined): string | null {
  const text = value?.replace(/\s+/g, ' ').trim();
  return text ? text : null;
}

export function parseHtml(html: string): PageFacts {
  const root = parse(html, { comment: false, blockTextElements: { script: true, style: true, noscript: false, pre: true } });

  const jsonLd: unknown[] = [];
  for (const script of root.querySelectorAll('script[type="application/ld+json"]')) {
    try {
      jsonLd.push(JSON.parse(script.textContent.trim()));
    } catch {
      // Broken JSON-LD is reported by the audit as "no valid schema".
    }
  }

  const headings = root
    .querySelectorAll('h1, h2, h3')
    .map((node) => ({ level: Number(node.tagName.slice(1)), text: clean(node.textContent) ?? '' }))
    .filter((heading) => heading.text);

  for (const node of root.querySelectorAll('script, style, template, svg')) node.remove();
  const body = root.querySelector('body') ?? root;
  const text = clean(body.textContent) ?? '';

  const inputs = root.querySelectorAll('input:not([type="hidden"]):not([type="submit"]):not([type="button"]), select, textarea');
  const labelled = inputs.filter((input: HTMLElement) => {
    const id = input.getAttribute('id');
    return Boolean(
      input.getAttribute('aria-label') ||
        input.getAttribute('aria-labelledby') ||
        input.getAttribute('title') ||
        (id && root.querySelector(`label[for="${id.replace(/"/g, '')}"]`)) ||
        input.closest('label'),
    );
  });

  const images = root.querySelectorAll('img');

  return {
    title: clean(root.querySelector('title')?.textContent),
    metaDescription: clean(root.querySelector('meta[name="description"]')?.getAttribute('content')),
    canonical: clean(root.querySelector('link[rel="canonical"]')?.getAttribute('href')),
    headings,
    h1Count: headings.filter((heading) => heading.level === 1).length,
    jsonLd,
    textLength: text.length,
    text,
    links: root
      .querySelectorAll('a[href]')
      .map((node) => node.getAttribute('href') ?? '')
      .filter(Boolean),
    landmarks: {
      main: Boolean(root.querySelector('main, [role="main"]')),
      nav: Boolean(root.querySelector('nav, [role="navigation"]')),
      header: Boolean(root.querySelector('header, [role="banner"]')),
      footer: Boolean(root.querySelector('footer, [role="contentinfo"]')),
    },
    inputs: inputs.length,
    labelledInputs: labelled.length,
    images: images.length,
    imagesWithAlt: images.filter((image) => image.getAttribute('alt') !== undefined).length,
    lang: clean(root.querySelector('html')?.getAttribute('lang')),
  };
}

/** Every `<loc>` in a sitemap or sitemap index (XML parsed, not regexed). */
export function parseSitemap(xml: string): { urls: string[]; sitemaps: string[] } {
  const root = parse(xml, { lowerCaseTagName: true });
  const locs = (selector: string) =>
    root
      .querySelectorAll(selector)
      .map((node) => clean(node.textContent))
      .filter((value): value is string => Boolean(value));
  return { urls: locs('url > loc'), sitemaps: locs('sitemap > loc') };
}

/** schema.org @type values anywhere in a JSON-LD value (handles @graph and arrays). */
export function jsonLdTypes(values: unknown[]): string[] {
  const types = new Set<string>();
  const visit = (value: unknown) => {
    if (Array.isArray(value)) {
      value.forEach(visit);
      return;
    }
    if (!value || typeof value !== 'object') return;
    const record = value as Record<string, unknown>;
    const type = record['@type'];
    if (typeof type === 'string') types.add(type);
    if (Array.isArray(type)) type.forEach((t) => typeof t === 'string' && types.add(t));
    if (record['@graph']) visit(record['@graph']);
  };
  values.forEach(visit);
  return [...types];
}
