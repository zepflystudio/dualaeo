import { cookies, headers } from 'next/headers';
import { notFound, redirect } from 'next/navigation';
import { AppShell } from '@/components/layout/app-shell';
import { AdminSidebar } from '@/components/layout/admin-nav';
import { prisma } from '@/lib/db';
import { getSetting } from '@/lib/settings';
import { MFA_COOKIE, verifyMfa } from '@/lib/security/totp';
import { requireRole } from '@/lib/session';

/** The compact top bar; the full grouped navigation is in the sidebar. */
const NAV = [
  { href: '/admin/today', label: 'Today' },
  { href: '/admin/seo', label: 'SEO' },
  { href: '/admin/content', label: 'Content' },
  { href: '/admin/marketing', label: 'Marketing' },
  { href: '/admin/pipeline', label: 'Pipeline' },
  { href: '/admin', label: 'Overview' },
];

export type AdminSecurity = { enforce2fa?: boolean; ipAllowList?: string[] };

function clientIp(headerList: Headers): string {
  const forwarded = headerList.get('x-forwarded-for');
  return (forwarded ? forwarded.split(',')[0] : headerList.get('x-real-ip') ?? '').trim();
}

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const user = await requireRole(['SUPER_ADMIN']);
  const security = await getSetting<AdminSecurity>('security', {});

  // Optional IP allow-list for the admin area (spec 14.10).
  const allowList = (security.ipAllowList ?? []).filter(Boolean);
  if (allowList.length) {
    const ip = clientIp(await headers());
    if (!allowList.includes(ip)) notFound();
  }

  // Two-factor gate. Setup and verify live under /admin/security so an admin
  // can always reach them.
  if (security.enforce2fa) {
    const path = (await headers()).get('x-pathname') ?? '';
    const onSecurityPage = path.startsWith('/admin/security');
    const account = await prisma.user.findUnique({ where: { id: user.id }, select: { totpEnabledAt: true } });
    const store = await cookies();
    const token = store.get('aeo.session_token')?.value ?? store.get('__Secure-aeo.session_token')?.value ?? '';
    const passed = verifyMfa(token, store.get(MFA_COOKIE)?.value);
    if (!onSecurityPage) {
      if (!account?.totpEnabledAt) redirect('/admin/security/setup');
      if (!passed) redirect('/admin/security/verify');
    }
  }

  // The sidebar highlights where you are.
  const pathname = (await headers()).get('x-pathname') ?? '/admin';

  return (
    <AppShell user={user} area="Super admin" nav={NAV} sidebar={<AdminSidebar active={pathname} />}>
      {children}
    </AppShell>
  );
}
