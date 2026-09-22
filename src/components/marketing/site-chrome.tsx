import Link from 'next/link';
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
 * (spec 11.7). Clicking or keyboard-activating the summary opens it.
 */
function NavMenu({
  label,
  groups,
}: {
  label: string;
  groups: { heading?: string; links: { href: string; label: string }[] }[];
}) {
  return (
    <details className="group relative">
      <summary className={`${linkClass} cursor-pointer list-none marker:content-none`}>{label}</summary>
      <div className="bg-popover absolute left-0 z-50 mt-1 flex min-w-56 gap-6 rounded-lg border p-3 shadow-lg">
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
    <header className="bg-background/90 supports-[backdrop-filter]:bg-background/70 sticky top-0 z-40 border-b backdrop-blur">
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-2 px-4 sm:px-6">
        <Link href="/" className="flex min-h-11 items-center text-lg font-semibold tracking-tight">
          {site.brandName}
        </Link>

        <nav aria-label="Main" className="hidden flex-1 items-center gap-1 lg:flex">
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
            Sign in
          </Button>
          <Button render={<Link href="/ai-visibility-checker" />} size="sm">
            Free check
          </Button>

          {/* Mobile drawer: the same groups, still no client JS. */}
          <details className="lg:hidden">
            <summary
              aria-label="Menu"
              className="hover:bg-accent flex size-11 cursor-pointer items-center justify-center rounded-md border text-sm list-none marker:content-none"
            >
              Menu
            </summary>
            <div className="bg-background fixed inset-x-0 top-16 bottom-0 z-50 overflow-y-auto border-t p-4">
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
              <Link href="/login" className={`${linkClass} mt-4`}>
                Sign in
              </Link>
            </div>
          </details>
        </div>
      </div>
    </header>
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
