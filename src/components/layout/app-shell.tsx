import Link from 'next/link';
import { Badge } from '@/components/ui/badge';
import { ImpersonationBanner } from './impersonation-banner';
import { Menu } from 'lucide-react';
import { UserMenu } from './user-menu';
import type { SessionUser } from '@/lib/session';
import { getSiteSettings } from '@/lib/site-settings';
import { headers } from 'next/headers';

export type ShellNavItem = { href: string; label: string; icon?: React.ComponentType<{ className?: string }> };

/**
 * Shared chrome for the three signed-in areas (/app, /team, /admin) so they
 * stay visually consistent as each phase fills in its own pages.
 */
export async function AppShell({
  user,
  area,
  nav,
  sidebar,
  settingsHref,
  children,
}: {
  user: SessionUser;
  area: string;
  nav: ShellNavItem[];
  /** Grouped left navigation, used by the admin area (spec 14.1). */
  sidebar?: React.ReactNode;
  /** Where the account menu's Settings link goes, if the area has one. */
  settingsHref?: string;
  children: React.ReactNode;
}) {
  const site = await getSiteSettings().catch(() => null);
  // Set by middleware, so the rail can mark where you are.
  const pathname = (await headers()).get('x-pathname') ?? '';

  return (
    <div className="bg-muted/40 min-h-screen">
      <header className="bg-background/95 supports-[backdrop-filter]:bg-background/70 sticky top-0 z-30 border-b backdrop-blur">
        <div className="mx-auto flex h-16 max-w-7xl items-center gap-3 px-4 sm:px-6">
          <Link href="/" className="flex items-center gap-2.5" aria-label={site?.brandName ?? 'Home'}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={site?.branding.logoMark ?? '/brand/mark.svg'}
              alt=""
              width={32}
              height={32}
              className="size-8 rounded-lg"
            />
            <span className="hidden font-semibold tracking-tight sm:inline">{site?.brandName ?? 'BrandStudio360'}</span>
          </Link>

          <Badge variant="secondary" className="hidden shrink-0 md:inline-flex">
            {area}
          </Badge>

          {/* Below lg the rail is hidden, so the same links come back here as a
              drawer. One list, so the sidebar and the header can never drift. */}
          <details className="ml-auto lg:hidden [&_summary::-webkit-details-marker]:hidden">
            <summary className="hover:bg-accent flex min-h-10 cursor-pointer list-none items-center gap-1.5 rounded-lg border px-3 text-sm select-none">
              <Menu className="size-4" aria-hidden />
              Menu
            </summary>
            <div className="bg-background animate-menu-in fixed inset-x-0 top-16 bottom-0 z-50 overflow-y-auto border-t p-4">
              {sidebar ?? (
                <ul className="space-y-0.5">
                  {nav.map((item) => (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        className="text-muted-foreground hover:bg-accent hover:text-foreground flex min-h-10 items-center gap-2.5 rounded-lg px-3 text-sm transition-colors"
                      >
                        {item.icon ? <item.icon className="size-4 shrink-0" /> : null}
                        {item.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </details>

          <div className="ml-auto flex items-center gap-2 lg:ml-auto">
            <UserMenu user={user} settingsHref={settingsHref} />
          </div>
        </div>
        {user.impersonatedBy ? <ImpersonationBanner email={user.email} /> : null}
      </header>
      {sidebar ? (
        <div className="mx-auto flex max-w-7xl gap-8 px-4 py-8 sm:px-6">
          <aside className="hidden w-56 shrink-0 lg:block">
            <div className="bg-card sticky top-20 rounded-xl border p-3 shadow-sm shadow-black/5">{sidebar}</div>
          </aside>
          <div className="min-w-0 flex-1">{children}</div>
        </div>
      ) : nav.length === 0 ? (
        <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">{children}</div>
      ) : (
        <div className="mx-auto flex max-w-7xl gap-8 px-4 py-8 sm:px-6">
          {/* The same nav as a left rail once there is room for it. */}
          <aside className="hidden w-56 shrink-0 lg:block">
            <nav className="bg-card sticky top-20 rounded-xl border p-3 shadow-sm shadow-black/5">
              <ul className="space-y-0.5">
                {nav.map((item) => {
                  const current = pathname === item.href;
                  return (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        aria-current={current ? 'page' : undefined}
                        className={`flex min-h-10 items-center gap-2.5 rounded-lg px-3 text-sm transition-colors ${
                          current
                            ? 'bg-primary/10 text-primary font-medium'
                            : 'text-muted-foreground hover:bg-accent hover:text-foreground'
                        }`}
                      >
                        {item.icon ? <item.icon className="size-4 shrink-0" /> : null}
                        {item.label}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </nav>
          </aside>
          <div className="min-w-0 flex-1">{children}</div>
        </div>
      )}
    </div>
  );
}

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description?: string;
  actions?: React.ReactNode;
}) {
  return (
    <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        {description ? <p className="text-muted-foreground mt-1 text-sm">{description}</p> : null}
      </div>
      {actions ? <div className="flex items-center gap-2">{actions}</div> : null}
    </div>
  );
}
