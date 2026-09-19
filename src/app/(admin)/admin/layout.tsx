import { AppShell } from '@/components/layout/app-shell';
import { requireRole } from '@/lib/session';

const NAV = [
  { href: '/admin', label: 'Overview' },
  { href: '/admin/prices', label: 'Prices' },
  { href: '/admin/caps', label: 'Spend caps' },
  { href: '/admin/integrations', label: 'Integrations' },
];

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const user = await requireRole(['SUPER_ADMIN']);
  return (
    <AppShell user={user} area="Super admin" nav={NAV}>
      {children}
    </AppShell>
  );
}
