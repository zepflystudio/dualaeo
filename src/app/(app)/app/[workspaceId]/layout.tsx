import { notFound } from 'next/navigation';
import { AppShell } from '@/components/layout/app-shell';
import { requireUser } from '@/lib/session';
import { ForbiddenError, NotFoundError, resolveWorkspaceAccess } from '@/lib/workspace';

export default async function WorkspaceLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ workspaceId: string }>;
}) {
  const user = await requireUser();
  const { workspaceId } = await params;

  let workspaceName = '';
  try {
    const ctx = await resolveWorkspaceAccess({ id: user.id, role: user.role }, workspaceId);
    workspaceName = ctx.workspace.name;
  } catch (error) {
    // A client must not be able to tell "not yours" from "does not exist".
    if (error instanceof ForbiddenError || error instanceof NotFoundError) notFound();
    throw error;
  }

  const nav = [
    { href: `/app/${workspaceId}`, label: 'Home' },
    { href: `/app/${workspaceId}/questions`, label: 'Questions' },
    { href: `/app/${workspaceId}/competitors`, label: 'Competitors' },
    { href: `/app/${workspaceId}/fixes`, label: 'What we fixed' },
    { href: `/app/${workspaceId}/approvals`, label: 'Approvals' },
    { href: `/app/${workspaceId}/reports`, label: 'Reports' },
    { href: `/app/${workspaceId}/connections`, label: 'Connections' },
    { href: `/app/${workspaceId}/billing`, label: 'Billing' },
    { href: `/app/${workspaceId}/settings`, label: 'Settings' },
  ];

  return (
    <AppShell user={user} area={workspaceName} nav={nav}>
      {children}
    </AppShell>
  );
}
