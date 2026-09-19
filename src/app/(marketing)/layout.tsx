import { SiteFooter, SiteHeader } from '@/components/marketing/site-chrome';
import { appUrl } from '@/lib/env';
import { BRAND } from '@/content/marketing';

/** Organization + SoftwareApplication JSON-LD, sitewide. */
function OrganizationJsonLd() {
  const json = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Organization',
        '@id': `${appUrl()}/#organization`,
        name: BRAND.name,
        url: appUrl(),
        description: BRAND.tagline,
      },
      {
        '@type': 'SoftwareApplication',
        name: BRAND.name,
        applicationCategory: 'BusinessApplication',
        operatingSystem: 'Web',
        url: appUrl(),
        offers: [
          {
            '@type': 'Offer',
            name: 'Free AI Visibility Check',
            price: '0',
            priceCurrency: 'USD',
          },
          { '@type': 'Offer', name: 'Full Audit', price: '297', priceCurrency: 'USD' },
          { '@type': 'Offer', name: 'Growth', price: '997', priceCurrency: 'USD' },
          { '@type': 'Offer', name: 'Dominate', price: '1997', priceCurrency: 'USD' },
        ],
      },
    ],
  };

  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(json) }}
    />
  );
}

export default function MarketingLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col">
      <OrganizationJsonLd />
      <SiteHeader />
      <main className="flex-1">{children}</main>
      <SiteFooter />
    </div>
  );
}
