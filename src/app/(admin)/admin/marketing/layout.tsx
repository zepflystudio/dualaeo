import { headers } from 'next/headers';
import { SubTabs } from '@/components/layout/admin-nav';
import { PageHeader } from '@/components/layout/app-shell';
import { requireRole } from '@/lib/session';

const TABS = [
  { href: '/admin/marketing', label: 'Checklist' },
  { href: '/admin/marketing/tasks', label: 'Tasks' },
  { href: '/admin/marketing/directories', label: 'Directories' },
  { href: '/admin/marketing/backlinks', label: 'Backlinks' },
  { href: '/admin/marketing/utm', label: 'UTM links' },
  { href: '/admin/marketing/funnel', label: 'Funnel' },
  { href: '/admin/marketing/prospects', label: 'Prospects' },
  { href: '/admin/marketing/social', label: 'Reviews & partners' },
  { href: '/admin/marketing/ideas', label: 'Growth ideas' },
  { href: '/admin/marketing/playbook', label: 'Playbook' },
];

export default async function MarketingLayout({ children }: { children: React.ReactNode }) {
  await requireRole(['SUPER_ADMIN']);
  const path = (await headers()).get('x-pathname') ?? '/admin/marketing';
  const active = TABS.map((tab) => tab.href)
    .filter((href) => path === href || path.startsWith(`${href}/`))
    .sort((a, b) => b.length - a.length)[0];

  return (
    <>
      <PageHeader title="Marketing" description="Checklist, tasks, directories, backlinks, funnel and compliant outbound." />
      <SubTabs items={TABS} active={active ?? '/admin/marketing'} />
      {children}
    </>
  );
}
