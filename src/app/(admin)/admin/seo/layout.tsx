import { SubTabs } from '@/components/layout/admin-nav';
import { PageHeader } from '@/components/layout/app-shell';
import { requireRole } from '@/lib/session';

const TABS = [
  { href: '/admin/seo', label: 'Score' },
  { href: '/admin/seo/checklist', label: 'Checklist' },
  { href: '/admin/seo/pages', label: 'Pages' },
  { href: '/admin/seo/keywords', label: 'Keywords' },
  { href: '/admin/seo/calendar', label: 'Calendar' },
  { href: '/admin/seo/audit', label: 'Technical audit' },
  { href: '/admin/seo/gsc', label: 'Search Console' },
  { href: '/admin/seo/redirects', label: 'Redirects & IndexNow' },
  { href: '/admin/seo/playbook', label: 'Playbook' },
];

export default async function SeoLayout({ children }: { children: React.ReactNode }) {
  await requireRole(['SUPER_ADMIN']);
  return (
    <>
      <PageHeader title="SEO" description="Score, checklist, pages, keywords, calendar, audit and Search Console." />
      <SeoTabs />
      {children}
    </>
  );
}

/** Split out so the active tab can be read from the request path. */
async function SeoTabs() {
  const { headers } = await import('next/headers');
  const path = (await headers()).get('x-pathname') ?? '/admin/seo';
  const active = TABS.map((tab) => tab.href)
    .filter((href) => path === href || path.startsWith(`${href}/`))
    .sort((a, b) => b.length - a.length)[0];
  return <SubTabs items={TABS} active={active ?? '/admin/seo'} />;
}
