import Link from 'next/link';
import { ChevronDown, LogOut, Settings, User } from 'lucide-react';
import { SignOutButton } from './sign-out-button';
import type { SessionUser } from '@/lib/session';

/** Initials for the avatar, from the name if we have one, else the address. */
function initials(user: SessionUser): string {
  const source = user.name?.trim() || user.email;
  const parts = source.split(/[\s@._-]+/).filter(Boolean);
  return (parts[0]?.[0] ?? '?').concat(parts[1]?.[0] ?? '').toUpperCase();
}

/**
 * The account control in the app header: an avatar, not a raw email address.
 * Built from <details>, so it opens without shipping any JavaScript of its own.
 */
export function UserMenu({ user, settingsHref }: { user: SessionUser; settingsHref?: string }) {
  return (
    <details className="relative [&_summary::-webkit-details-marker]:hidden">
      <summary className="hover:bg-accent flex min-h-10 cursor-pointer list-none items-center gap-2 rounded-full border py-1 pr-2 pl-1 transition-colors select-none">
        <span className="bg-primary text-primary-foreground flex size-8 shrink-0 items-center justify-center rounded-full text-xs font-semibold">
          {initials(user)}
        </span>
        <span className="text-muted-foreground hidden max-w-36 truncate text-sm sm:inline">
          {user.name?.trim() || user.email.split('@')[0]}
        </span>
        <ChevronDown className="text-muted-foreground size-4" aria-hidden />
      </summary>

      <div className="bg-popover animate-menu-in absolute right-0 z-50 mt-2 w-60 rounded-xl border p-1.5 shadow-lg shadow-black/10">
        <div className="border-b px-3 pt-2 pb-3">
          <p className="truncate text-sm font-medium">{user.name?.trim() || 'Your account'}</p>
          <p className="text-muted-foreground truncate text-xs">{user.email}</p>
        </div>

        <div className="py-1">
          {settingsHref ? (
            <Link
              href={settingsHref}
              className="text-muted-foreground hover:bg-accent hover:text-foreground flex min-h-10 items-center gap-2.5 rounded-lg px-3 text-sm transition-colors"
            >
              <Settings className="size-4" aria-hidden />
              Settings
            </Link>
          ) : null}
          <Link
            href="/app"
            className="text-muted-foreground hover:bg-accent hover:text-foreground flex min-h-10 items-center gap-2.5 rounded-lg px-3 text-sm transition-colors"
          >
            <User className="size-4" aria-hidden />
            Your workspaces
          </Link>
        </div>

        <div className="flex items-center gap-2 border-t px-2 pt-2">
          <LogOut className="text-muted-foreground size-4 shrink-0" aria-hidden />
          <SignOutButton />
        </div>
      </div>
    </details>
  );
}
