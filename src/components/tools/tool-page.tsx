import type { Metadata } from 'next';
import { Section } from '@/components/marketing/site-chrome';
import { getSiteSettings, canonicalUrl } from '@/lib/site-settings';
import { toolByKey, type ToolKey } from '@/lib/tools/registry';
import { ToolWidget, type ToolParams } from './tool-widget';
import { PageView } from '@/components/content/page-view';
import { getVisiblePage } from '@/lib/content/pages';
import { buildMetadata } from '@/lib/seo/site';

/** Result URLs (with a query) are for the visitor, not for search engines. */
export async function toolMetadata(key: ToolKey, params: ToolParams): Promise<Metadata> {
  const tool = toolByKey(key)!;
  const settings = await getSiteSettings().catch(() => null);
  const hasQuery = Object.keys(params).some((name) => name !== 'emailed' && params[name]);
  const page = await getVisiblePage(tool.path);
  if (page) {
    return buildMetadata({
      path: tool.path,
      title: page.metaTitle || page.title,
      description: page.metaDescription || tool.summary,
      label: 'Free tool',
      indexable: !hasQuery && page.indexable && page.status === 'PUBLISHED',
    });
  }
  return {
    title: `Free ${tool.name}`,
    description: tool.summary,
    alternates: settings ? { canonical: canonicalUrl(settings, tool.path) } : undefined,
    robots: hasQuery ? { index: false, follow: true } : undefined,
  };
}

/**
 * The tool, working without login or JavaScript. P13/P14 add the written
 * how-to content around it from the CMS; this shell carries the schema.
 */
export async function ToolPage({ tool: key, params, children }: { tool: ToolKey; params: ToolParams; children?: React.ReactNode }) {
  const tool = toolByKey(key)!;
  // Once the written page exists, the CMS template renders it (the widget sits after the lead).
  const page = await getVisiblePage(tool.path);
  if (page) return <PageView page={page} params={params} />;
  const settings = await getSiteSettings().catch(() => null);
  const schema = {
    '@context': 'https://schema.org',
    '@type': 'SoftwareApplication',
    name: `${tool.name} by ${settings?.brandName ?? 'BrandStudio360'}`,
    applicationCategory: 'BusinessApplication',
    operatingSystem: 'Web',
    url: settings ? canonicalUrl(settings, tool.path) : tool.path,
    offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
    description: tool.summary,
  };

  return (
    <Section>
      <div className="mx-auto max-w-3xl space-y-8">
        <header className="space-y-3">
          <h1 className="balance text-3xl font-semibold tracking-tight sm:text-4xl">Free {tool.name}</h1>
          <p className="text-muted-foreground text-lg">{tool.summary}</p>
        </header>
        <ToolWidget tool={key} params={params} />
        {children}
      </div>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(schema).replace(/</g, '\\u003c') }} />
    </Section>
  );
}
