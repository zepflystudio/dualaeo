import { requireUser } from '@/lib/session';

/**
 * The client area's chrome is workspace-aware, so pages under
 * `app/[workspaceId]` render it in their own layout. Everything else under
 * /app wraps itself in `AccountFrame`. This layout only enforces the session.
 */
export default async function ClientAppLayout({ children }: { children: React.ReactNode }) {
  await requireUser();
  return <>{children}</>;
}
