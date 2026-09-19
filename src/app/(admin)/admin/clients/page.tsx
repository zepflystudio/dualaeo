import Link from 'next/link';
import { PageHeader } from '@/components/layout/app-shell';
import { StatCard, StatGrid } from '@/components/admin/stat-card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { getClientRows } from '@/lib/admin/metrics';
import { prisma } from '@/lib/db';
import { requireRole } from '@/lib/session';
import { AssignSelect, ImpersonateButton, PlanSelect, StatusSelect } from './client-controls';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Clients' };

const HEALTH_DOT: Record<string, string> = {
  green: 'bg-primary',
  amber: 'bg-chart-3',
  red: 'bg-destructive',
};

export default async function AdminClientsPage() {
  await requireRole(['SUPER_ADMIN']);

  const [rows, members, plans] = await Promise.all([
    getClientRows(),
    prisma.user.findMany({
      where: { role: { in: ['TEAM', 'SUPER_ADMIN'] } },
      select: { id: true, name: true, email: true },
      orderBy: { email: 'asc' },
    }),
    prisma.plan.findMany({ where: { active: true }, orderBy: { sortOrder: 'asc' } }),
  ]);

  const counts = {
    green: rows.filter((row) => row.health === 'green').length,
    amber: rows.filter((row) => row.health === 'amber').length,
    red: rows.filter((row) => row.health === 'red').length,
  };

  const memberOptions = members.map((member) => ({
    id: member.id,
    label: member.name || member.email,
  }));
  const planOptions = plans.map((plan) => ({ id: plan.id, label: plan.name }));

  return (
    <>
      <PageHeader
        title="Clients"
        description="Health from score trend, pending approvals and payment status."
      />

      <StatGrid>
        <StatCard label="Workspaces" value={String(rows.length)} />
        <StatCard label="Healthy" value={String(counts.green)} tone="good" />
        <StatCard label="Watch" value={String(counts.amber)} />
        <StatCard label="At risk" value={String(counts.red)} tone={counts.red > 0 ? 'bad' : 'default'} />
      </StatGrid>

      <Card className="mt-6">
        <CardContent className="overflow-x-auto pt-6">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Workspace</TableHead>
                <TableHead>Health</TableHead>
                <TableHead className="text-right">Score</TableHead>
                <TableHead className="text-right">Waiting</TableHead>
                <TableHead>Plan</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Assigned</TableHead>
                <TableHead>Last login</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((row) => (
                <TableRow key={row.workspaceId}>
                  <TableCell>
                    <Link
                      href={`/team/clients/${row.workspaceId}`}
                      className="font-medium hover:underline"
                    >
                      {row.name}
                    </Link>
                    <span className="text-muted-foreground block text-xs">{row.domain}</span>
                  </TableCell>
                  <TableCell>
                    <span className="flex items-center gap-2">
                      <span className={`size-2 rounded-full ${HEALTH_DOT[row.health]}`} />
                      <span className="text-muted-foreground text-xs">{row.healthReason}</span>
                    </span>
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {row.score ?? '—'}
                    {row.scoreDelta !== null ? (
                      <span
                        className={
                          row.scoreDelta >= 0 ? 'text-muted-foreground' : 'text-destructive'
                        }
                      >
                        {' '}
                        ({row.scoreDelta > 0 ? '+' : ''}
                        {row.scoreDelta})
                      </span>
                    ) : null}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {row.pendingApprovals > 0 ? (
                      <Badge variant="secondary">{row.pendingApprovals}</Badge>
                    ) : (
                      '—'
                    )}
                  </TableCell>
                  <TableCell>
                    <PlanSelect
                      workspaceId={row.workspaceId}
                      current={plans.find((plan) => plan.name === row.planName)?.id ?? null}
                      plans={planOptions}
                    />
                  </TableCell>
                  <TableCell>
                    <StatusSelect workspaceId={row.workspaceId} current={row.status} />
                  </TableCell>
                  <TableCell>
                    <AssignSelect
                      workspaceId={row.workspaceId}
                      current={row.assignedTeamUserId}
                      members={memberOptions}
                    />
                  </TableCell>
                  <TableCell className="text-muted-foreground text-xs">
                    {row.lastLoginAt ? row.lastLoginAt.toISOString().slice(0, 10) : 'never'}
                  </TableCell>
                  <TableCell className="text-right whitespace-nowrap">
                    <ImpersonateButton workspaceId={row.workspaceId} />
                  </TableCell>
                </TableRow>
              ))}
              {rows.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={9} className="text-muted-foreground text-center">
                    No workspaces yet.
                  </TableCell>
                </TableRow>
              ) : null}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <p className="text-muted-foreground mt-4 text-xs">
        Impersonation is recorded in the audit log and shows a banner to whoever is using it. It
        expires after an hour.{' '}
        <Button
          variant="link"
          size="sm"
          className="h-auto p-0 align-baseline"
          render={<Link href="/admin/audit?action=admin.impersonate.start" />}
        >
          See who has used it
        </Button>
      </p>
    </>
  );
}
