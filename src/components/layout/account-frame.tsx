import { AppShell } from './app-shell';
import { requireUser } from '@/lib/session';

/**
 * Header and page frame for the /app pages that have no workspace yet — the
 * picker, the welcome page and onboarding. Without it those pages render with
 * no logo and no way back to the rest of the site.
 */
export async function AccountFrame({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  return (
    <AppShell user={user} area="Your account" nav={[]}>
      {children}
    </AppShell>
  );
}
