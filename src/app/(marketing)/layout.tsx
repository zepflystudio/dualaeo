import Link from 'next/link';
import { SiteFooter, SiteHeader } from '@/components/marketing/site-chrome';
import { ConsentBanner } from '@/components/consent-banner';
import { Reveal } from '@/components/marketing/reveal';
import { organization, serializeJsonLd, website } from '@/lib/seo/jsonld';
import { siteInfo } from '@/lib/seo/site';

/** Organization + WebSite JSON-LD on every public page (spec 11.6), from SiteSetting. */
async function SiteJsonLd() {
  const site = await siteInfo();
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: serializeJsonLd([organization(site), website(site, { searchPath: '/search' })]) }}
    />
  );
}

export default function MarketingLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col">
      <SiteJsonLd />
      <SiteHeader />
      <main className="flex-1 pb-16 md:pb-0">{children}</main>
      <SiteFooter />
      {/* Sticky mobile CTA (spec 11.5): plain link, no client JS. */}
      <div className="bg-background/95 fixed inset-x-0 bottom-0 z-40 border-t p-3 md:hidden">
        <Link
          href="/ai-visibility-checker"
          className="bg-primary text-primary-foreground block rounded-md py-3 text-center text-sm font-medium"
        >
          Check my AI visibility, free
        </Link>
      </div>
      <ConsentBanner />
      <Reveal />
    </div>
  );
}
