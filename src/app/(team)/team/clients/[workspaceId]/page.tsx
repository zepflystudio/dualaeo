import Link from 'next/link';
import { notFound } from 'next/navigation';
import { PageHeader } from '@/components/layout/app-shell';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { ScoreDial } from '@/components/marketing/pieces';
import { ASSET_TYPE_LABEL, getDashboardOverview } from '@/lib/dashboard/queries';
import { prisma } from '@/lib/db';
import { requireRole } from '@/lib/session';
import { assertTeamAccess, formatDuration, readChecklist } from '@/lib/team/tasks';
import { NotesPanel } from './notes-panel';
import { locationLine } from '@/lib/business';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Client 360' };

export default async function ClientDetailPage({
  params,
}: {
  params: Promise<{ workspaceId: string }>;
}) {
  const user = await requireRole(['TEAM', 'SUPER_ADMIN']);
  const { workspaceId } = await params;

  const workspace = await prisma.workspace.findUnique({
    where: { id: workspaceId },
    include: {
      plan: true,
      industry: { select: { name: true } },
      assignedTeamUser: { select: { name: true, email: true } },
      memberships: { include: { user: { select: { email: true, lastLoginAt: true } } } },
      integrations: true,
    },
  });
  if (!workspace) notFound();

  try {
    await assertTeamAccess({
      userId: user.id,
      isAdmin: user.role === 'SUPER_ADMIN',
      workspaceId,
    });
  } catch {
    notFound();
  }

  const [overview, assets, tasks, notes] = await Promise.all([
    getDashboardOverview(workspaceId),
    prisma.asset.findMany({
      where: { workspaceId },
      orderBy: { updatedAt: 'desc' },
      take: 15,
      select: { id: true, title: true, type: true, status: true, updatedAt: true },
    }),
    prisma.task.findMany({
      where: { workspaceId },
      orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
      take: 15,
      include: { assignee: { select: { name: true, email: true } } },
    }),
    prisma.workspaceNote.findMany({
      where: { workspaceId },
      orderBy: { createdAt: 'desc' },
      take: 30,
      include: { author: { select: { name: true, email: true } } },
    }),
  ]);

  const totalTime = tasks.reduce((sum, task) => sum + task.timeSpentSec, 0);

  return (
    <>
      <PageHeader
        title={workspace.name}
        description={`${workspace.domain} · ${locationLine(workspace)}${workspace.industry ? ` · ${workspace.industry.name}` : ''}`}
        actions={
          <>
            <Badge variant={workspace.status === 'ACTIVE' ? 'default' : 'secondary'}>
              {workspace.status.replace('_', ' ').toLowerCase()}
            </Badge>
            {workspace.plan ? <Badge variant="secondary">{workspace.plan.name}</Badge> : null}
          </>
        }
      />

      <div className="grid gap-6 lg:grid-cols-3">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Visibility</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col items-center">
            <ScoreDial score={overview.score} label={overview.band.label} size={130} />
            <p className="text-muted-foreground mt-2 text-sm">
              {overview.delta === null
                ? 'First week'
                : `${overview.delta >= 0 ? '+' : ''}${overview.delta} vs last week`}
            </p>
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="text-lg">Account</CardTitle>
          </CardHeader>
          <CardContent>
            <dl className="grid gap-4 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-muted-foreground">Assigned to</dt>
                <dd className="font-medium">
                  {workspace.assignedTeamUser?.name ??
                    workspace.assignedTeamUser?.email ??
                    'Unassigned'}
                </dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Auto-approve</dt>
                <dd className="font-medium">{workspace.autoApprove ? 'On' : 'Off'}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Client contacts</dt>
                <dd className="font-medium">
                  {workspace.memberships.map((m) => m.user.email).join(', ') || '—'}
                </dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Time logged</dt>
                <dd className="font-medium">{formatDuration(totalTime)}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Connections</dt>
                <dd className="font-medium">
                  {workspace.integrations.length === 0
                    ? 'None connected'
                    : workspace.integrations
                        .map((integration) => `${integration.kind}: ${integration.status}`)
                        .join(' · ')}
                </dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Client since</dt>
                <dd className="font-medium">{workspace.createdAt.toISOString().slice(0, 10)}</dd>
              </div>
            </dl>
          </CardContent>
        </Card>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Assets</CardTitle>
            <CardDescription>Newest first.</CardDescription>
          </CardHeader>
          <CardContent>
            {assets.length === 0 ? (
              <p className="text-muted-foreground text-sm">Nothing drafted yet.</p>
            ) : (
              <ul className="space-y-3 text-sm">
                {assets.map((asset) => (
                  <li key={asset.id} className="flex items-start justify-between gap-3">
                    <span>
                      <Link href={`/team/review/${asset.id}`} className="font-medium hover:underline">
                        {asset.title}
                      </Link>
                      <span className="text-muted-foreground block text-xs">
                        {ASSET_TYPE_LABEL[asset.type] ?? asset.type} ·{' '}
                        {asset.updatedAt.toISOString().slice(0, 10)}
                      </span>
                    </span>
                    <Badge variant={asset.status === 'PUBLISHED' ? 'default' : 'secondary'}>
                      {asset.status.replace('_', ' ').toLowerCase()}
                    </Badge>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Tasks</CardTitle>
            <CardDescription>Including closed ones.</CardDescription>
          </CardHeader>
          <CardContent>
            {tasks.length === 0 ? (
              <p className="text-muted-foreground text-sm">No tasks on this account.</p>
            ) : (
              <ul className="space-y-3 text-sm">
                {tasks.map((task) => (
                  <li key={task.id} className="flex items-start justify-between gap-3">
                    <span>
                      <span className="font-medium">{task.title}</span>
                      <span className="text-muted-foreground block text-xs">
                        {task.type.toLowerCase()} ·{' '}
                        {task.assignee?.name ?? task.assignee?.email ?? 'unassigned'} ·{' '}
                        {formatDuration(task.timeSpentSec)}
                        {readChecklist(task.checklist).length > 0
                          ? ` · ${readChecklist(task.checklist).filter((item) => item.done).length}/${readChecklist(task.checklist).length} done`
                          : ''}
                      </span>
                    </span>
                    <Badge variant={task.status === 'DONE' ? 'secondary' : 'default'}>
                      {task.status.replace('_', ' ').toLowerCase()}
                    </Badge>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="mt-6">
        <NotesPanel
          workspaceId={workspaceId}
          notes={notes.map((note) => ({
            id: note.id,
            body: note.body,
            author: note.author?.name ?? note.author?.email ?? 'Someone',
            createdAt: note.createdAt.toISOString().slice(0, 16).replace('T', ' '),
          }))}
        />
      </div>

      <p className="text-muted-foreground mt-6 text-xs">
        Notes and tasks on this page are internal — the client never sees them.
      </p>

      <div className="mt-4">
        <Button variant="outline" size="sm" render={<Link href={`/app/${workspaceId}`} />}>
          Open the client&rsquo;s own view
        </Button>
      </div>
    </>
  );
}
