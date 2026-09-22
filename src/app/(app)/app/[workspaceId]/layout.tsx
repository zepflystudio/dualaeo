import Link from 'next/link';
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
  let status = 'ACTIVE';
  try {
    const ctx = await resolveWorkspaceAccess({ id: user.id, role: user.role }, workspaceId);
    workspaceName = ctx.workspace.name;
    status = ctx.workspace.status;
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

  // Dunning banner (spec 13.3): shown on every page until the payment goes through.
  const banner =
    status === 'PAST_DUE'
      ? 'Your last payment failed. Update your payment details to keep scans and publishing running.'
      : status === 'PAUSED'
        ? 'This workspace is paused because payment failed. Your data is safe; pay the open invoice to resume.'
        : status === 'CANCELLED'
          ? 'Your plan has ended. Your data is kept for 90 days; restart a plan to pick up where you left off.'
          : null;

  return (
    <AppShell user={user} area={workspaceName} nav={nav}>
      {banner ? (
        <div role="alert" className="border-destructive/40 bg-destructive/10 mb-6 rounded-lg border p-3 text-sm">
          {banner}{' '}
          <Link href={`/app/${workspaceId}/billing`} className="font-medium underline">
            Go to billing
          </Link>
        </div>
      ) : null}
      {children}
    </AppShell>
  );
}
