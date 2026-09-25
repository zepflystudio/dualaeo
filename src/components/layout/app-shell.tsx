import Link from 'next/link';
import { Badge } from '@/components/ui/badge';
import { ImpersonationBanner } from './impersonation-banner';
import { SignOutButton } from './sign-out-button';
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
  children,
}: {
  user: SessionUser;
  area: string;
  nav: ShellNavItem[];
  /** Grouped left navigation, used by the admin area (spec 14.1). */
  sidebar?: React.ReactNode;
  children: React.ReactNode;
}) {
  const site = await getSiteSettings().catch(() => null);
  // Set by middleware, so the rail can mark where you are.
  const pathname = (await headers()).get('x-pathname') ?? '';

  return (
    <div className="bg-muted/30 min-h-screen">
      <header className="bg-background/95 supports-[backdrop-filter]:bg-background/70 sticky top-0 z-30 border-b backdrop-blur">
        <div className="mx-auto flex h-14 max-w-7xl items-center gap-4 px-4 sm:px-6">
          <Link href="/" className="font-semibold tracking-tight">
            {site?.brandName ?? 'RankInAISEO'}
          </Link>
          <Badge variant="secondary" className="hidden sm:inline-flex">
            {area}
          </Badge>
          <nav className="flex flex-1 items-center gap-1 overflow-x-auto lg:hidden">
            {nav.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="text-muted-foreground hover:bg-accent hover:text-foreground flex items-center gap-2 rounded-md px-3 py-1.5 text-sm whitespace-nowrap transition-colors"
              >
                {item.icon ? <item.icon className="size-4" /> : null}
                {item.label}
              </Link>
            ))}
          </nav>
          <div className="flex-1 lg:block" />
          <div className="flex items-center gap-3">
            <span className="text-muted-foreground hidden text-sm md:inline">{user.email}</span>
            <SignOutButton />
          </div>
        </div>
        {user.impersonatedBy ? <ImpersonationBanner email={user.email} /> : null}
      </header>
      {sidebar ? (
        <div className="mx-auto flex max-w-7xl gap-8 px-4 py-8 sm:px-6">
          <aside className="hidden w-52 shrink-0 lg:block">{sidebar}</aside>
          <div className="min-w-0 flex-1">{children}</div>
        </div>
      ) : nav.length === 0 ? (
        <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">{children}</div>
      ) : (
        <div className="mx-auto flex max-w-7xl gap-8 px-4 py-8 sm:px-6">
          {/* The same nav as a left rail once there is room for it. */}
          <aside className="hidden w-52 shrink-0 lg:block">
            <nav className="sticky top-20">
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
