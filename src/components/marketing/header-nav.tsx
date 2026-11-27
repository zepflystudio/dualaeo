'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { ChevronDown, LayoutDashboard, Menu, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { AuthDialog } from '@/components/auth/auth-dialog';

export type NavLink = { href: string; label: string };
export type NavGroup = { heading?: string; links: NavLink[] };
export type NavMenuDef = { id: string; label: string; groups: NavGroup[] };

const linkClass =
  'text-foreground/70 hover:bg-accent hover:text-foreground flex min-h-11 items-center rounded-lg px-3 text-sm font-medium transition-colors';

/**
 * The header menus. One open at a time, closed by clicking outside, pressing
 * Escape or following a link — the three ways people expect a menu to shut.
 */
export function HeaderNav({
  menus,
  freeCheckLabel,
  pricingLabel,
  signedIn,
  appHref,
  googleEnabled = false,
}: {
  menus: NavMenuDef[];
  freeCheckLabel: string;
  pricingLabel: string;
  signedIn: boolean;
  appHref: string;
  /** Google sign-in appears in the dialog only when it is configured. */
  googleEnabled?: boolean;
}) {
  const [open, setOpen] = useState<string | null>(null);
  const [drawer, setDrawer] = useState(false);
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open && !drawer) return;

    function onPointerDown(event: PointerEvent) {
      if (root.current && !root.current.contains(event.target as Node)) {
        setOpen(null);
        setDrawer(false);
      }
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setOpen(null);
        setDrawer(false);
      }
    }

    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open, drawer]);

  const close = () => {
    setOpen(null);
    setDrawer(false);
  };

  return (
    <div ref={root} className="contents">
      <nav aria-label="Main" className="hidden flex-1 items-center justify-center gap-0.5 lg:flex">
        <Link href="/ai-visibility-checker" className={linkClass} onClick={close}>
          {freeCheckLabel}
        </Link>

        {menus.map((menu) => (
          <div key={menu.id} className="relative">
            <button
              type="button"
              aria-expanded={open === menu.id}
              aria-haspopup="true"
              onClick={() => setOpen((current) => (current === menu.id ? null : menu.id))}
              className={`${linkClass} cursor-pointer gap-1`}
            >
              {menu.label}
              <ChevronDown
                className={`size-3.5 transition-transform duration-200 ${open === menu.id ? 'rotate-180' : ''}`}
                aria-hidden
              />
            </button>

            {open === menu.id ? (
              <div className="bg-popover animate-menu-in absolute left-0 z-50 mt-3 flex min-w-60 gap-6 rounded-xl border p-3 shadow-2xl shadow-black/10">
                {menu.groups.map((group, index) => (
                  <div key={group.heading ?? index}>
                    {group.heading ? (
                      <p className="text-muted-foreground px-3 pt-1 pb-2 text-xs font-semibold tracking-wide uppercase">
                        {group.heading}
                      </p>
                    ) : null}
                    <ul>
                      {group.links.map((link) => (
                        <li key={link.href}>
                          <Link href={link.href} onClick={close} className={`${linkClass} whitespace-nowrap`}>
                            {link.label}
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            ) : null}
          </div>
        ))}

        <Link href="/pricing" className={linkClass} onClick={close}>
          {pricingLabel}
        </Link>
      </nav>

      <div className="ml-auto flex items-center gap-2 lg:ml-0">
        {signedIn ? (
          <Button render={<Link href={appHref} />} size="sm" className="bg-ink text-ink-foreground hover:bg-ink/85 gap-2 px-4">
            <LayoutDashboard className="size-4" aria-hidden />
            Dashboard
          </Button>
        ) : (
          <>
            {/* Signing in is a step inside the page you are on, not a trip to
                another one: whatever you were reading is still there after. */}
            <AuthDialog
              callbackURL={appHref}
              googleEnabled={googleEnabled}
              defaultMode="login"
              trigger={
                <Button variant="ghost" size="sm" className="hidden sm:inline-flex">
                  Log in
                </Button>
              }
            />
            <AuthDialog
              callbackURL={appHref}
              googleEnabled={googleEnabled}
              defaultMode="signup"
              trigger={
                <Button size="sm" className="bg-ink text-ink-foreground hover:bg-ink/85 px-4">
                  Start free
                </Button>
              }
            />
          </>
        )}

        <button
          type="button"
          aria-label={drawer ? 'Close menu' : 'Menu'}
          aria-expanded={drawer}
          onClick={() => setDrawer((value) => !value)}
          className="hover:bg-accent flex size-11 cursor-pointer items-center justify-center rounded-lg border transition-colors lg:hidden"
        >
          {drawer ? <Menu className="size-5" aria-hidden /> : <Menu className="size-5" aria-hidden />}
        </button>
      </div>

      {drawer ? (
        <div className="bg-background/95 animate-menu-in fixed inset-x-0 top-16 bottom-0 z-50 overflow-y-auto border-t p-4 backdrop-blur lg:hidden">
          <div className="mb-2 flex justify-end">
            <button
              type="button"
              aria-label="Close menu"
              onClick={close}
              className="hover:bg-accent flex size-11 items-center justify-center rounded-full border"
            >
              <X className="size-5" aria-hidden />
            </button>
          </div>
          <Link href="/ai-visibility-checker" className={linkClass} onClick={close}>
            {freeCheckLabel}
          </Link>
          <Link href="/pricing" className={linkClass} onClick={close}>
            {pricingLabel}
          </Link>
          {menus.flatMap((menu) =>
            menu.groups.map((group, index) => (
              <div key={`${menu.id}-${group.heading ?? index}`} className="mt-4">
                <p className="text-muted-foreground px-3 pb-1 text-xs font-semibold tracking-wide uppercase">
                  {group.heading ?? menu.label}
                </p>
                <ul>
                  {group.links.map((link) => (
                    <li key={link.href}>
                      <Link href={link.href} className={linkClass} onClick={close}>
                        {link.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            )),
          )}
          <div className="mt-6 grid gap-2">
            {signedIn ? (
              <Button render={<Link href={appHref} />} className="w-full" onClick={close}>
                Dashboard
              </Button>
            ) : (
              <>
                <Button render={<Link href="/login" />} variant="outline" className="w-full" onClick={close}>
                  Log in
                </Button>
                <Button render={<Link href="/signup" />} className="bg-ink text-ink-foreground hover:bg-ink/85 w-full" onClick={close}>
                  Start free
                </Button>
              </>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
