import { AppShell } from '@/components/layout/app-shell';
import { requireUser } from '@/lib/session';

const NAV = [
  { href: '/app', label: 'Dashboard' },
  { href: '/app/billing', label: 'Billing' },
];

export default async function ClientAppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  return (
    <AppShell user={user} area="Client" nav={NAV}>
      {children}
    </AppShell>
  );
}
