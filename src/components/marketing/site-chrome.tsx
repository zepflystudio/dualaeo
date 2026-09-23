import Link from 'next/link';
import { ChevronDown, Menu } from 'lucide-react';
import { getTranslations } from 'next-intl/server';
import { Button } from '@/components/ui/button';
import { BRAND } from '@/content/marketing';
import { getSiteSettings } from '@/lib/site-settings';

/** Everything in the header. Plain data so the nav stays a Server Component. */
const TOOLS = [
  { href: '/tools/ai-crawler-checker', label: 'AI crawler checker' },
  { href: '/tools/ai-readiness-checker', label: 'AI readiness checker' },
  { href: '/tools/ai-overview-checker', label: 'AI Overview checker' },
  { href: '/tools/llms-txt-generator', label: 'llms.txt generator' },
  { href: '/tools/schema-generator', label: 'Schema generator' },
];

const SOLUTIONS: { heading: string; links: { href: string; label: string }[] }[] = [
  {
    heading: 'By industry',
    links: [
      { href: '/ai-seo-for/dentists', label: 'Dentists' },
      { href: '/ai-seo-for/plumbers', label: 'Plumbers' },
      { href: '/ai-seo-for/law-firms', label: 'Law firms' },
      { href: '/ai-seo-for/accountants', label: 'Accountants' },
      { href: '/ai-seo-for/real-estate-agents', label: 'Real estate agents' },
      { href: '/ai-seo-for/saas-companies', label: 'SaaS companies' },
      { href: '/ai-seo-for', label: 'All industries' },
    ],
  },
  {
    heading: 'By location',
    links: [
      { href: '/ai-seo/united-states', label: 'United States' },
      { href: '/ai-seo/united-kingdom', label: 'United Kingdom' },
      { href: '/ai-seo/canada', label: 'Canada' },
      { href: '/ai-seo/australia', label: 'Australia' },
      { href: '/ai-seo', label: 'All locations' },
    ],
  },
];

const LEARN = [
  { href: '/guides', label: 'Guides' },
  { href: '/blog', label: 'Blog' },
  { href: '/alternatives', label: 'Alternatives' },
  { href: '/reports/ai-visibility-index', label: 'AI visibility index' },
];

/** min-h-11 keeps every nav target at the 44px a thumb needs. */
const linkClass =
  'text-muted-foreground hover:bg-accent hover:text-foreground flex min-h-11 items-center rounded-md px-3 text-sm transition-colors';

/**
 * A menu built from <details>, so the header needs no client JS at all
 * (spec 11.7). The panel fades and lifts in with CSS only.
 */
function NavMenu({
  label,
  groups,
}: {
  label: string;
  groups: { heading?: string; links: { href: string; label: string }[] }[];
}) {
  return (
    <details className="group relative [&_summary::-webkit-details-marker]:hidden">
      <summary className={`${linkClass} cursor-pointer list-none gap-1 select-none`}>
        {label}
        <ChevronDown className="size-3.5 transition-transform duration-200 group-open:rotate-180" aria-hidden />
      </summary>
      <div className="bg-popover animate-menu-in absolute left-0 z-50 mt-2 flex min-w-56 gap-6 rounded-xl border p-3 shadow-lg shadow-black/5">
        {groups.map((group, index) => (
          <div key={group.heading ?? index}>
            {group.heading ? (
              <p className="text-muted-foreground px-3 pt-1 pb-2 text-xs font-medium tracking-wide uppercase">
                {group.heading}
              </p>
            ) : null}
            <ul>
              {group.links.map((link) => (
                <li key={link.href}>
                  <Link href={link.href} className={`${linkClass} whitespace-nowrap`}>
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </details>
  );
}

export async function SiteHeader() {
  const t = await getTranslations('nav');
  const site = await getSiteSettings();
  return (
    <div className="sticky top-0 z-40 px-4 pt-3 sm:px-6">
      <header className="bg-background/80 supports-[backdrop-filter]:bg-background/65 mx-auto flex h-16 max-w-6xl items-center gap-2 rounded-full border px-3 shadow-sm shadow-black/5 backdrop-blur sm:px-5">
        <Link href="/" className="flex min-h-11 items-center gap-2" aria-label={site.brandName}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={site.branding.logo} alt={site.brandName} width={168} height={32} className="h-8 w-auto" />
        </Link>

        <nav aria-label="Main" className="hidden flex-1 items-center gap-0.5 lg:flex">
          <Link href="/ai-visibility-checker" className={linkClass}>
            {t('freeCheck')}
          </Link>
          <NavMenu label="Tools" groups={[{ links: TOOLS }]} />
          <NavMenu label="Solutions" groups={SOLUTIONS} />
          <NavMenu label="Learn" groups={[{ links: LEARN }]} />
          <Link href="/pricing" className={linkClass}>
            {t('pricing')}
          </Link>
        </nav>

        <div className="ml-auto flex items-center gap-2">
          <Button render={<Link href="/login" />} variant="ghost" size="sm" className="hidden sm:inline-flex">
            Log in
          </Button>
          <Button render={<Link href="/signup" />} size="sm" className="rounded-full">
            Sign up free
          </Button>

          {/* Mobile drawer: the same items, still no client JS. */}
          <details className="lg:hidden [&_summary::-webkit-details-marker]:hidden">
            <summary
              aria-label="Menu"
              className="hover:bg-accent flex size-11 cursor-pointer list-none items-center justify-center rounded-full border select-none"
            >
              <Menu className="size-5" aria-hidden />
            </summary>
            <div className="bg-background animate-menu-in fixed inset-x-0 top-20 bottom-0 z-50 overflow-y-auto border-t p-4">
              <Link href="/ai-visibility-checker" className={linkClass}>
                {t('freeCheck')}
              </Link>
              <Link href="/pricing" className={linkClass}>
                {t('pricing')}
              </Link>
              {[{ heading: 'Tools', links: TOOLS }, ...SOLUTIONS, { heading: 'Learn', links: LEARN }].map((group) => (
                <div key={group.heading} className="mt-4">
                  <p className="text-muted-foreground px-3 pb-1 text-xs font-medium tracking-wide uppercase">
                    {group.heading}
                  </p>
                  <ul>
                    {group.links.map((link) => (
                      <li key={link.href}>
                        <Link href={link.href} className={linkClass}>
                          {link.label}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
              <div className="mt-6 grid gap-2">
                <Button render={<Link href="/login" />} variant="outline" className="w-full">
                  Log in
                </Button>
                <Button render={<Link href="/signup" />} className="w-full">
                  Sign up free
                </Button>
              </div>
            </div>
          </details>
        </div>
      </header>
    </div>
  );
}

const FOOTER_GROUPS = [
  {
    title: 'Product',
    links: [
      { href: '/ai-visibility-checker', label: 'Free AI visibility check' },
      { href: '/pricing', label: 'Pricing' },
      { href: '/how-it-works', label: 'How it works' },
      { href: '/services/ai-seo-audit', label: 'AI SEO audit' },
      { href: '/services/done-for-you-ai-seo', label: 'Done-for-you AI SEO' },
    ],
  },
  {
    title: 'Free tools',
    links: [
      { href: '/tools/ai-crawler-checker', label: 'AI crawler checker' },
      { href: '/tools/llms-txt-generator', label: 'llms.txt generator' },
      { href: '/tools/schema-generator', label: 'Schema generator' },
      { href: '/tools/ai-readiness-checker', label: 'AI readiness checker' },
      { href: '/tools/ai-overview-checker', label: 'AI Overview checker' },
    ],
  },
  {
    title: 'Learn',
    links: [
      { href: '/guides', label: 'Guides' },
      { href: '/ai-seo-for', label: 'By industry' },
      { href: '/ai-seo', label: 'By location' },
      { href: '/alternatives', label: 'Alternatives' },
      { href: '/reports/ai-visibility-index', label: 'AI visibility index' },
    ],
  },
  {
    title: 'Company',
    links: [
      { href: '/about', label: 'About' },
      { href: '/contact', label: 'Contact' },
      { href: '/privacy', label: 'Privacy' },
      { href: '/terms', label: 'Terms' },
      { href: '/refund-policy', label: 'Refund policy' },
      { href: '/delivery-policy', label: 'Delivery policy' },
      { href: '/cookie-policy', label: 'Cookie policy' },
      { href: '/disclaimer', label: 'Disclaimer' },
      { href: '/cookie-settings', label: 'Cookie settings' },
    ],
  },
];

export async function SiteFooter() {
  const site = await getSiteSettings();
  return (
    <footer className="border-t">
      <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
        <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
          {FOOTER_GROUPS.map((group) => (
            <div key={group.title}>
              <h2 className="mb-3 text-sm font-medium">{group.title}</h2>
              <ul className="space-y-2">
                {group.links.map((link) => (
                  <li key={link.href}>
                    <Link
                      href={link.href}
                      className="text-muted-foreground hover:text-foreground flex min-h-11 items-center text-sm"
                    >
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <p className="text-muted-foreground mt-10 max-w-3xl text-xs leading-relaxed">
          {BRAND.disclaimer}
        </p>
        {/* Who you are actually buying from, from SiteSetting. */}
        <address className="text-muted-foreground mt-6 text-xs not-italic leading-relaxed">
          {site.legalEntity ? <span className="block">{site.legalEntity}</span> : null}
          {site.address ? <span className="block">{site.address}</span> : null}
          {site.supportEmail ? (
            <a href={`mailto:${site.supportEmail}`} className="hover:text-foreground inline-flex min-h-11 items-center">
              {site.supportEmail}
            </a>
          ) : null}
        </address>
        <p className="text-muted-foreground mt-4 text-xs">
          © {new Date().getFullYear()} {site.brandName}. All rights reserved.
        </p>
      </div>
    </footer>
  );
}

export function Section({
  children,
  className = '',
  deferPaint = false,
}: {
  children: React.ReactNode;
  className?: string;
  /**
   * Lets the browser skip style, layout and paint for a section while it is
   * off-screen. Worth it on the long marketing pages; never use it above the
   * fold, and never where it would change what a crawler reads (it does not —
   * the HTML is still there).
   */
  deferPaint?: boolean;
}) {
  return (
    <section
      className={`mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-20 ${deferPaint ? 'defer-paint' : ''} ${className}`}
    >
      {children}
    </section>
  );
}

export function SectionHeading({
  eyebrow,
  title,
  description,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
}) {
  return (
    <div className="mb-10 max-w-2xl">
      {eyebrow ? (
        <p className="text-primary mb-2 text-sm font-medium tracking-wide uppercase">{eyebrow}</p>
      ) : null}
      <h2 className="balance text-3xl font-semibold tracking-tight sm:text-4xl">{title}</h2>
      {description ? (
        <p className="text-muted-foreground mt-4 text-lg leading-relaxed">{description}</p>
      ) : null}
    </div>
  );
}
