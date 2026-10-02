import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import { BRAND } from '@/content/marketing';
import { getSiteSettings } from '@/lib/site-settings';
import { listPublished } from '@/lib/content/pages';
import { defaultHomeFor, getSessionUser } from '@/lib/session';
import { getProviderConfig } from '@/lib/settings';
import { HeaderNav } from './header-nav';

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

export async function SiteHeader() {
  const t = await getTranslations('nav');
  const [site, user, google] = await Promise.all([
    getSiteSettings(),
    getSessionUser().catch(() => null),
    getProviderConfig('google').catch(() => ({}) as Record<string, string>),
  ]);
  const googleEnabled = Boolean(google.clientId && google.clientSecret);

  const menus = [
    { id: 'tools', label: 'Tools', groups: [{ links: TOOLS }] },
    { id: 'solutions', label: 'Solutions', groups: SOLUTIONS },
    { id: 'learn', label: 'Learn', groups: [{ links: LEARN }] },
  ];

  return (
    <div className="sticky top-0 z-40 pt-3">
      <div className={CONTAINER}>
        <header className="bg-background/70 supports-[backdrop-filter]:bg-background/55 flex h-16 w-full items-center gap-2 rounded-full border px-3 shadow-lg shadow-black/5 backdrop-blur-xl sm:px-5">
        <Link href="/" className="flex min-h-11 items-center gap-2" aria-label={site.brandName}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={site.branding.logo} alt={site.brandName} width={168} height={32} className="h-8 w-auto" />
        </Link>

        <HeaderNav
          menus={menus}
          freeCheckLabel={t('freeCheck')}
          pricingLabel={t('pricing')}
          signedIn={Boolean(user)}
          appHref={user ? defaultHomeFor(user.role) : '/app'}
          googleEnabled={googleEnabled}
          />
        </header>
      </div>
    </div>
  );
}

/** Static columns; the industry and location columns come from the database. */
const FOOTER_PRODUCT = [
  { href: '/ai-visibility-checker', label: 'Free AI visibility check' },
  { href: '/pricing', label: 'Pricing' },
  { href: '/how-it-works', label: 'How it works' },
  { href: '/services/ai-seo-audit', label: 'AI SEO audit' },
  { href: '/services/done-for-you-ai-seo', label: 'Done-for-you AI SEO' },
];

const FOOTER_LEARN = [
  { href: '/guides', label: 'Guides' },
  { href: '/blog', label: 'Blog' },
  { href: '/alternatives', label: 'Alternatives' },
  { href: '/reports/ai-visibility-index', label: 'AI visibility index' },
];

const FOOTER_LEGAL = [
  { href: '/about', label: 'About' },
  { href: '/contact', label: 'Contact' },
  { href: '/privacy', label: 'Privacy' },
  { href: '/terms', label: 'Terms' },
  { href: '/refund-policy', label: 'Refunds' },
  { href: '/delivery-policy', label: 'Delivery' },
  { href: '/cookie-policy', label: 'Cookies' },
  { href: '/disclaimer', label: 'Disclaimer' },
  { href: '/cookie-settings', label: 'Cookie settings' },
];

/* Small type as asked, but still a 36px row so a thumb can hit it. A full
   44px per link would make a five-column footer of ~40 links enormous. */
const footerLink =
  'flex min-h-9 items-center text-sm leading-6 text-neutral-400 transition-colors hover:text-white';

function FooterColumn({ title, links }: { title: string; links: { href: string; label: string }[] }) {
  if (links.length === 0) return null;
  const labelId = `footer-${title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
  return (
    <div>
      {/* A label, not a heading: five <h2>s in the footer of every page
          compete with the page's own structure. */}
      <p id={labelId} className="mb-4 text-xs font-semibold tracking-widest text-white uppercase">
        {title}
      </p>
      <ul aria-labelledby={labelId}>
        {links.map((link) => (
          <li key={link.href}>
            <Link href={link.href} className={footerLink}>
              {link.label}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

export async function SiteFooter() {
  const [site, pages] = await Promise.all([
    getSiteSettings(),
    listPublished(['TOOL', 'INDUSTRY', 'COUNTRY', 'CITY', 'INDUSTRY_CITY'], { indexableOnly: true }).catch(() => []),
  ]);

  const by = (type: string) => pages.filter((page) => page.type === type).map((page) => ({ href: page.path, label: page.title }));
  const locations = [...by('COUNTRY'), ...by('CITY'), ...by('INDUSTRY_CITY')];

  return (
    <footer className="mt-auto bg-neutral-950 text-neutral-400">
      <div className={`${CONTAINER} py-14`}>
        <div className="grid gap-x-8 gap-y-10 sm:grid-cols-2 lg:grid-cols-5">
          <FooterColumn title="Product" links={FOOTER_PRODUCT} />
          <FooterColumn title="Free tools" links={by('TOOL')} />
          <FooterColumn title="By industry" links={by('INDUSTRY')} />
          <FooterColumn title="By location" links={locations} />
          <FooterColumn title="Learn" links={FOOTER_LEARN} />
        </div>

        <nav aria-label="Company" className="mt-12 flex flex-wrap gap-x-5 gap-y-1 border-t border-white/10 pt-6">
          {FOOTER_LEGAL.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className="flex min-h-9 items-center text-sm text-neutral-400 transition-colors hover:text-white"
            >
              {link.label}
            </Link>
          ))}
        </nav>

        <p className="mt-5 max-w-3xl text-sm leading-relaxed text-neutral-500">{BRAND.disclaimer}</p>

        <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-neutral-500">
          <span>
            © {new Date().getFullYear()} {site.brandName}.
            {site.legalEntity ? ` A service of ${site.legalEntity}.` : ''}
          </span>
          {site.supportEmail ? (
            <a href={`mailto:${site.supportEmail}`} className="inline-flex min-h-9 items-center transition-colors hover:text-white">
              {site.supportEmail}
            </a>
          ) : null}
        </div>
      </div>
    </footer>
  );
}

/**
 * The site's one container: header, every section and the footer share it.
 *
 * The padding is what guarantees the gutter. A cap alone does not: on a 1280px
 * screen a 1280px cap leaves nothing at the sides, which is how the content
 * ended up against the window edge.
 */
export const CONTAINER = 'mx-auto w-full max-w-7xl px-6 sm:px-8 lg:px-12';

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
      className={`${CONTAINER} py-16 sm:py-20 ${deferPaint ? 'defer-paint' : ''} ${className}`}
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
