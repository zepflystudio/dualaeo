import type { Metadata } from 'next';
import { buildMetadata } from '@/lib/seo/site';
import { getVisiblePage } from './pages';

/**
 * Core routes (home, checker, pricing, contact, hubs) keep their functional
 * parts in code and take their words from the CMS once a page exists.
 */
export async function cmsMetadata(path: string, fallback: { title: string; description: string }): Promise<Metadata> {
  const page = await getVisiblePage(path).catch(() => null);
  return buildMetadata({
    path,
    title: page?.metaTitle || page?.title || fallback.title,
    description: page?.metaDescription || page?.summary || fallback.description,
    indexable: page ? page.indexable && page.status === 'PUBLISHED' : true,
    canonical: page?.canonical,
    ogImage: page?.ogImage,
  });
}

export { getVisiblePage };
