import { requireUser } from '@/lib/session';

/**
 * The client area's chrome is workspace-aware, so the shell is rendered by
 * `app/[workspaceId]/layout.tsx`. This layout only enforces the session.
 */
export default async function ClientAppLayout({ children }: { children: React.ReactNode }) {
  await requireUser();
  return <>{children}</>;
}
