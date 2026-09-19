import Link from 'next/link';
import { PageHeader } from '@/components/layout/app-shell';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { prisma } from '@/lib/db';
import { requireRole } from '@/lib/session';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Clients' };

export default async function ClientsPage() {
  const user = await requireRole(['TEAM', 'SUPER_ADMIN']);
  const isAdmin = user.role === 'SUPER_ADMIN';

  const workspaces = await prisma.workspace.findMany({
    where: isAdmin
      ? {}
      : { OR: [{ assignedTeamUserId: user.id }, { assignedTeamUserId: null }] },
    orderBy: { createdAt: 'desc' },
    include: {
      plan: { select: { name: true } },
      _count: { select: { assets: true, tasks: true } },
      scanRuns: {
        where: { status: { in: ['COMPLETED', 'PARTIAL'] } },
        orderBy: { createdAt: 'desc' },
        take: 1,
        select: { score: true, createdAt: true },
      },
    },
  });

  return (
    <>
      <PageHeader
        title="Clients"
        description={
          isAdmin ? 'Every workspace on the platform.' : 'The accounts assigned to you.'
        }
      />

      {workspaces.length === 0 ? (
        <Card>
          <CardContent className="text-muted-foreground pt-6 text-sm">
            No clients assigned to you yet.
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardContent className="overflow-x-auto pt-6">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Client</TableHead>
                  <TableHead>Plan</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Score</TableHead>
                  <TableHead className="text-right">Assets</TableHead>
                  <TableHead className="text-right">Open tasks</TableHead>
                  <TableHead>Last scan</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {workspaces.map((workspace) => (
                  <TableRow key={workspace.id}>
                    <TableCell>
                      <Link
                        href={`/team/clients/${workspace.id}`}
                        className="font-medium hover:underline"
                      >
                        {workspace.name}
                      </Link>
                      <span className="text-muted-foreground block text-xs">
                        {workspace.domain}
                      </span>
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {workspace.plan?.name ?? '—'}
                    </TableCell>
                    <TableCell>
                      <Badge variant={workspace.status === 'ACTIVE' ? 'default' : 'secondary'}>
                        {workspace.status.replace('_', ' ').toLowerCase()}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {workspace.scanRuns[0]?.score ?? '—'}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {workspace._count.assets}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {workspace._count.tasks}
                    </TableCell>
                    <TableCell className="text-muted-foreground text-xs">
                      {workspace.scanRuns[0]?.createdAt.toISOString().slice(0, 10) ?? 'never'}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}
    </>
  );
}
