import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import { Button } from '@/components/ui/button';
import { BRAND } from '@/content/marketing';

const NAV = [
  { href: '/ai-visibility-checker', key: 'freeCheck' },
  { href: '/how-it-works', key: 'howItWorks' },
  { href: '/pricing', key: 'pricing' },
  { href: '/blog', key: 'blog' },
] as const;

export async function SiteHeader() {
  const t = await getTranslations('nav');
  return (
    <header className="bg-background/90 supports-[backdrop-filter]:bg-background/70 sticky top-0 z-40 border-b backdrop-blur">
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-6 px-4 sm:px-6">
        <Link href="/" className="text-lg font-semibold tracking-tight">
          {BRAND.name}
        </Link>
        <nav className="hidden flex-1 items-center gap-1 md:flex">
          {NAV.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="text-muted-foreground hover:bg-accent hover:text-foreground rounded-md px-3 py-2 text-sm transition-colors"
            >
              {t(item.key)}
            </Link>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-2">
          <Button render={<Link href="/login" />} variant="ghost" size="sm">
            Sign in
          </Button>
          <Button render={<Link href="/ai-visibility-checker" />} size="sm">
            Free check
          </Button>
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

export function SiteFooter() {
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
                      className="text-muted-foreground hover:text-foreground text-sm"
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
        <p className="text-muted-foreground mt-4 text-xs">
          © {new Date().getFullYear()} {BRAND.name}. All rights reserved.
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
