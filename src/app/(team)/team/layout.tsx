import { AppShell } from '@/components/layout/app-shell';
import { requireRole } from '@/lib/session';

const NAV = [
  { href: '/team', label: 'My queue' },
  { href: '/team/clients', label: 'Clients' },
  { href: '/team/offsite', label: 'Off-site' },
  { href: '/team/issues', label: 'Issues' },
  { href: '/team/templates', label: 'Templates' },
];

export default async function TeamLayout({ children }: { children: React.ReactNode }) {
  const user = await requireRole(['TEAM', 'SUPER_ADMIN']);
  return (
    <AppShell user={user} area="Team" nav={NAV}>
      {children}
    </AppShell>
  );
}
