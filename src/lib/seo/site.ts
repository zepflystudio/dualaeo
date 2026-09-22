import type { Metadata } from 'next';
import { getSiteSettings, SITE_DEFAULTS } from '@/lib/site-settings';
import type { SiteInfo } from './jsonld';

/** Brand + absolute origin for canonicals, sitemaps and JSON-LD (from SiteSetting.primaryDomain). */
export async function siteInfo(): Promise<SiteInfo> {
  const settings = await getSiteSettings().catch(() => SITE_DEFAULTS);
  const domain = settings.primaryDomain.replace(/^https?:\/\//, '').replace(/\/$/, '');
  return {
    brandName: settings.brandName,
    origin: `https://${domain}`,
    logoUrl: settings.logoUrl,
    supportEmail: settings.supportEmail,
    legalEntity: settings.legalEntity,
    address: settings.address,
    bookingUrl: settings.bookingUrl,
    governingLaw: settings.governingLaw,
  };
}

export function absoluteUrl(site: Pick<SiteInfo, 'origin'>, path: string): string {
  if (/^https?:\/\//.test(path)) return path;
  return `${site.origin}${path === '/' ? '/' : path.startsWith('/') ? path : `/${path}`}`;
}

/** A title the template will not push past 60 characters. */
export function fitTitle(title: string, brand: string): { absolute: string } {
  const withBrand = `${title} | ${brand}`;
  return { absolute: withBrand.length <= 60 ? withBrand : title.slice(0, 60) };
}

export function ogImageUrl(site: Pick<SiteInfo, 'origin'>, input: { title: string; label?: string }): string {
  const params = new URLSearchParams({ title: input.title.slice(0, 110) });
  if (input.label) params.set('label', input.label.slice(0, 40));
  return `${site.origin}/og?${params.toString()}`;
}

/**
 * Metadata for a public page (spec 11.6): absolute canonical on the primary
 * domain, OG + Twitter, `en`/`x-default` alternates, noindex when asked.
 */
export async function buildMetadata(input: {
  path: string;
  title: string;
  description: string;
  label?: string;
  indexable?: boolean;
  canonical?: string | null;
  ogImage?: string | null;
  type?: 'website' | 'article';
}): Promise<Metadata> {
  const site = await siteInfo();
  const canonical = input.canonical ? absoluteUrl(site, input.canonical) : absoluteUrl(site, input.path);
  const image = input.ogImage ? absoluteUrl(site, input.ogImage) : ogImageUrl(site, { title: input.title, label: input.label });
  const description = input.description.slice(0, 158);
  return {
    title: fitTitle(input.title, site.brandName),
    description,
    alternates: { canonical, languages: { en: canonical, 'x-default': canonical } },
    robots: input.indexable === false ? { index: false, follow: true } : { index: true, follow: true },
    openGraph: {
      type: input.type ?? 'website',
      url: canonical,
      siteName: site.brandName,
      title: input.title,
      description,
      images: [{ url: image, width: 1200, height: 630, alt: input.title }],
      locale: 'en_US',
    },
    twitter: { card: 'summary_large_image', title: input.title, description, images: [image] },
  };
}
