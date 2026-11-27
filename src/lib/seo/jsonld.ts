/**
 * JSON-LD builders by page type (spec 11.6). Pure functions: the page passes
 * in only what is visible on it, so nothing is marked up that a reader cannot see.
 */

export type JsonLd = Record<string, unknown>;

export type SiteInfo = {
  brandName: string;
  /** Absolute origin, e.g. https://brandstudio360.com */
  origin: string;
  logoUrl: string | null;
  supportEmail: string;
  legalEntity: string;
  address: string;
  bookingUrl?: string;
  governingLaw?: string;
};

const CONTEXT = 'https://schema.org';

function abs(site: SiteInfo, path: string): string {
  return /^https?:\/\//.test(path) ? path : `${site.origin}${path.startsWith('/') ? path : `/${path}`}`;
}

/**
 * The registered office as a PostalAddress. It is stored as one line, so the
 * last three comma-separated parts are read as postcode, region and country
 * and everything before them is the street.
 */
function postalAddress(address: string): JsonLd {
  const parts = address.split(',').map((part) => part.trim()).filter(Boolean);
  const country = parts.length > 1 ? parts[parts.length - 1] : undefined;
  const region = parts.length > 2 ? parts[parts.length - 2] : undefined;
  const town = parts.length > 3 ? parts[parts.length - 3] : undefined;
  const locality = town?.replace(/\s+\d[\d\s-]*$/, '').trim();
  const postalCode = town?.match(/\d[\d\s-]*$/)?.[0].trim();
  const street = parts.slice(0, Math.max(1, parts.length - 3)).join(', ');
  return {
    '@type': 'PostalAddress',
    streetAddress: street,
    ...(locality ? { addressLocality: locality } : {}),
    ...(postalCode ? { postalCode } : {}),
    ...(region ? { addressRegion: region } : {}),
    ...(country ? { addressCountry: country } : {}),
  };
}

export function organization(site: SiteInfo): JsonLd {
  return {
    '@context': CONTEXT,
    '@type': 'Organization',
    '@id': `${site.origin}/#organization`,
    name: site.brandName,
    ...(site.legalEntity ? { legalName: site.legalEntity } : {}),
    url: `${site.origin}/`,
    ...(site.logoUrl ? { logo: abs(site, site.logoUrl) } : {}),
    ...(site.address ? { address: postalAddress(site.address) } : {}),
    contactPoint: { '@type': 'ContactPoint', contactType: 'customer support', email: site.supportEmail },
  };
}

export function website(site: SiteInfo, options: { searchPath?: string } = {}): JsonLd {
  return {
    '@context': CONTEXT,
    '@type': 'WebSite',
    '@id': `${site.origin}/#website`,
    name: site.brandName,
    url: `${site.origin}/`,
    publisher: { '@id': `${site.origin}/#organization` },
    ...(options.searchPath
      ? {
          potentialAction: {
            '@type': 'SearchAction',
            target: { '@type': 'EntryPoint', urlTemplate: `${abs(site, options.searchPath)}?q={search_term_string}` },
            'query-input': 'required name=search_term_string',
          },
        }
      : {}),
  };
}

export type Crumb = { name: string; path: string };

export function breadcrumbs(site: SiteInfo, crumbs: Crumb[]): JsonLd {
  return {
    '@context': CONTEXT,
    '@type': 'BreadcrumbList',
    itemListElement: crumbs.map((crumb, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: crumb.name,
      item: abs(site, crumb.path),
    })),
  };
}

export type OfferInput = { name: string; price: number; currency: string; url: string };

export function softwareApplication(site: SiteInfo, input: { name: string; description: string; path: string; offers: OfferInput[] }): JsonLd {
  return {
    '@context': CONTEXT,
    '@type': 'SoftwareApplication',
    name: input.name,
    description: input.description,
    url: abs(site, input.path),
    applicationCategory: 'BusinessApplication',
    operatingSystem: 'Web',
    publisher: { '@id': `${site.origin}/#organization` },
    offers: input.offers.map((offer) => ({
      '@type': 'Offer',
      name: offer.name,
      price: offer.price.toFixed(2),
      priceCurrency: offer.currency,
      url: abs(site, offer.url),
    })),
  };
}

export function service(site: SiteInfo, input: { name: string; description: string; path: string; serviceType: string; areaServed: string[] }): JsonLd {
  return {
    '@context': CONTEXT,
    '@type': 'Service',
    name: input.name,
    description: input.description,
    url: abs(site, input.path),
    serviceType: input.serviceType,
    provider: { '@id': `${site.origin}/#organization` },
    areaServed: input.areaServed.map((name) => ({ '@type': 'Place', name })),
  };
}

export function product(site: SiteInfo, input: { name: string; description: string; path: string; offers: OfferInput[] }): JsonLd {
  return {
    '@context': CONTEXT,
    '@type': 'Product',
    name: input.name,
    description: input.description,
    brand: { '@type': 'Brand', name: site.brandName },
    offers: input.offers.map((offer) => ({
      '@type': 'Offer',
      name: offer.name,
      price: offer.price.toFixed(2),
      priceCurrency: offer.currency,
      url: abs(site, offer.url),
      availability: 'https://schema.org/InStock',
    })),
  };
}

export function article(
  site: SiteInfo,
  input: {
    headline: string;
    description: string;
    path: string;
    datePublished: Date | null;
    dateModified: Date;
    author: { name: string; path: string | null } | null;
  },
): JsonLd {
  return {
    '@context': CONTEXT,
    '@type': 'Article',
    headline: input.headline.slice(0, 110),
    description: input.description,
    mainEntityOfPage: abs(site, input.path),
    ...(input.datePublished ? { datePublished: input.datePublished.toISOString() } : {}),
    dateModified: input.dateModified.toISOString(),
    publisher: { '@id': `${site.origin}/#organization` },
    ...(input.author
      ? { author: { '@type': 'Person', name: input.author.name, ...(input.author.path ? { url: abs(site, input.author.path) } : {}) } }
      : {}),
  };
}

export function dataset(site: SiteInfo, input: { name: string; description: string; path: string; dateModified: Date }): JsonLd {
  return {
    '@context': CONTEXT,
    '@type': 'Dataset',
    name: input.name,
    description: input.description,
    url: abs(site, input.path),
    dateModified: input.dateModified.toISOString(),
    creator: { '@id': `${site.origin}/#organization` },
    isAccessibleForFree: true,
  };
}

export function faqPage(faq: { q: string; a: string }[]): JsonLd | null {
  if (faq.length === 0) return null;
  return {
    '@context': CONTEXT,
    '@type': 'FAQPage',
    mainEntity: faq.map((item) => ({
      '@type': 'Question',
      name: item.q,
      acceptedAnswer: { '@type': 'Answer', text: item.a },
    })),
  };
}

/** Required keys per type: the unit-test shape checker, and a guard before rendering. */
const REQUIRED: Record<string, string[]> = {
  Organization: ['name', 'url'],
  WebSite: ['name', 'url'],
  BreadcrumbList: ['itemListElement'],
  SoftwareApplication: ['name', 'applicationCategory', 'offers'],
  Service: ['name', 'provider', 'serviceType'],
  Product: ['name', 'offers'],
  Article: ['headline', 'dateModified', 'publisher'],
  Dataset: ['name', 'description'],
  FAQPage: ['mainEntity'],
};

export function validateShape(value: JsonLd): string[] {
  const problems: string[] = [];
  if (value['@context'] !== CONTEXT) problems.push('missing @context');
  const type = value['@type'];
  if (typeof type !== 'string') return [...problems, 'missing @type'];
  for (const key of REQUIRED[type] ?? []) {
    const present = value[key];
    if (present === undefined || present === null || (Array.isArray(present) && present.length === 0)) {
      problems.push(`${type}.${key} missing`);
    }
  }
  if (type === 'BreadcrumbList') {
    for (const item of (value.itemListElement as JsonLd[]) ?? []) {
      if (!item.item || !item.name || typeof item.position !== 'number') problems.push('BreadcrumbList item incomplete');
    }
  }
  if (type === 'FAQPage') {
    for (const question of (value.mainEntity as JsonLd[]) ?? []) {
      const answer = question.acceptedAnswer as JsonLd | undefined;
      if (!question.name || !answer?.text) problems.push('FAQPage question incomplete');
    }
  }
  return problems;
}

/** Serialize for a <script type="application/ld+json"> without allowing a </script> breakout. */
export function serializeJsonLd(values: (JsonLd | null)[]): string {
  const present = values.filter((value): value is JsonLd => value !== null);
  return JSON.stringify(present.length === 1 ? present[0] : present).replace(/</g, '\\u003c');
}
