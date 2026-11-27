import { safeFetchText } from '@/lib/fetch/safeFetch';

export type DetectedPlatform = 'wordpress' | 'shopify' | 'webflow' | 'wix' | 'squarespace' | 'custom';

/** Markup fingerprints, most specific first. Pure, so it is tested on saved snippets. */
export function detectPlatformFromHtml(html: string, headers: Headers = new Headers()): DetectedPlatform {
  const lower = html.toLowerCase();
  const powered = `${headers.get('x-powered-by') ?? ''} ${headers.get('server') ?? ''}`.toLowerCase();
  if (headers.get('x-shopid') || lower.includes('cdn.shopify.com') || lower.includes('shopify.theme')) return 'shopify';
  if (lower.includes('data-wf-site') || lower.includes('webflow.js') || lower.includes('assets.website-files.com')) return 'webflow';
  if (lower.includes('static.wixstatic.com') || lower.includes('wix-bolt') || powered.includes('wix')) return 'wix';
  if (lower.includes('static1.squarespace.com') || lower.includes('squarespace.com')) return 'squarespace';
  if (lower.includes('/wp-content/') || lower.includes('/wp-json/') || lower.includes('name="generator" content="wordpress')) return 'wordpress';
  return 'custom';
}

export async function detectPlatform(domain: string): Promise<DetectedPlatform> {
  const response = await safeFetchText(`https://${domain.replace(/^https?:\/\//, '').replace(/\/$/, '')}/`, { cache: true }).catch(() => null);
  if (!response?.ok) return 'custom';
  return detectPlatformFromHtml(response.body, response.headers);
}

/** What the onboarding wizard should offer first for a detected platform. */
export const CONNECT_PATH: Record<DetectedPlatform, string> = {
  wordpress: 'wordpress',
  shopify: 'shopify',
  webflow: 'webflow',
  wix: 'wix',
  squarespace: 'snippet',
  custom: 'snippet',
};
