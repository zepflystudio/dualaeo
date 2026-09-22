import { AppShell } from '@/components/layout/app-shell';
import { requireRole } from '@/lib/session';

const NAV = [
  { href: '/admin', label: 'Overview' },
  { href: '/admin/usage', label: 'Usage & cost' },
  { href: '/admin/revenue', label: 'Revenue' },
  { href: '/admin/clients', label: 'Clients' },
  { href: '/admin/leads', label: 'Leads' },
  { href: '/admin/team', label: 'Team' },
  { href: '/admin/plans', label: 'Plans & features' },
  { href: '/admin/delivery', label: 'Delivery monitor' },
  { href: '/admin/engines', label: 'Engines' },
  { href: '/admin/prices', label: 'Prices' },
  { href: '/admin/caps', label: 'Caps' },
  { href: '/admin/emails', label: 'Emails' },
  { href: '/admin/webhooks', label: 'Webhooks' },
  { href: '/admin/jobs', label: 'Jobs' },
  { href: '/admin/audit', label: 'Audit log' },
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
