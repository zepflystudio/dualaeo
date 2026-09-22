import Link from 'next/link';
import { PageHeader } from '@/components/layout/app-shell';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { prisma } from '@/lib/db';
import { requireRole } from '@/lib/session';
import type { DeliveryStatus } from '@/generated/prisma/enums';
import { runDeliveryCheckAction } from './actions';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Delivery monitor' };

const ORDER: DeliveryStatus[] = ['LEAK', 'MISSED', 'AT_RISK', 'ON_TRACK'];
const VARIANT: Record<DeliveryStatus, 'default' | 'secondary' | 'destructive' | 'outline'> = {
  LEAK: 'destructive',
  MISSED: 'destructive',
  AT_RISK: 'outline',
  ON_TRACK: 'secondary',
};

/** Are paying customers getting what they paid for? Latest result per workspace × promise (spec 13.6). */
export default async function DeliveryPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; notice?: string }>;
}) {
  await requireRole(['SUPER_ADMIN']);
  const { status, notice } = await searchParams;
  const filter = ORDER.includes(status as DeliveryStatus) ? (status as DeliveryStatus) : null;

  const [rows, counts] = await Promise.all([
    prisma.deliveryCheck.findMany({
      where: filter ? { status: filter } : { status: { not: 'ON_TRACK' } },
      include: { workspace: { select: { id: true, name: true, plan: { select: { name: true } } } } },
      orderBy: [{ checkedAt: 'desc' }],
      take: 300,
    }),
    prisma.deliveryCheck.groupBy({ by: ['status'], _count: { _all: true } }),
  ]);
  const count = (value: DeliveryStatus) => counts.find((row) => row.status === value)?._count._all ?? 0;
  const sorted = [...rows].sort((a, b) => ORDER.indexOf(a.status) - ORDER.indexOf(b.status));

  return (
    <>
      <PageHeader
        title="Delivery monitor"
        description="Promised versus delivered for every paying workspace, plus access leaks. Checked daily at 05:00 UTC."
        actions={
          <form action={runDeliveryCheckAction}>
            <Button type="submit" size="sm">Run check now</Button>
          </form>
        }
      />
      {notice ? <p className="mb-6 rounded-lg border p-3 text-sm">{notice}</p> : null}

      <div className="mb-6 grid gap-4 sm:grid-cols-4">
        {ORDER.map((value) => (
          <Link key={value} href={`/admin/delivery?status=${value}`}>
            <Card className={filter === value ? 'border-primary' : undefined}>
              <CardHeader className="pb-2">
                <CardDescription>{value.replace('_', ' ').toLowerCase()}</CardDescription>
                <CardTitle className="text-3xl tabular-nums">{count(value)}</CardTitle>
              </CardHeader>
            </Card>
          </Link>
        ))}
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">{filter ? filter.replace('_', ' ').toLowerCase() : 'Needs attention'}</CardTitle>
          <CardDescription>
            {filter ? '' : 'At risk, missed and leaking only. '}Each flagged row has a high-priority team task.
          </CardDescription>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Workspace</TableHead>
                <TableHead>Promise</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Delivered / expected</TableHead>
                <TableHead>Detail</TableHead>
                <TableHead>Checked</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {sorted.map((row) => (
                <TableRow key={row.id}>
                  <TableCell>
                    <Link href={`/team/clients/${row.workspace.id}`} className="font-medium hover:underline">
                      {row.workspace.name}
                    </Link>
                    <span className="text-muted-foreground block text-xs">{row.workspace.plan?.name ?? 'no plan'}</span>
                  </TableCell>
                  <TableCell className="font-mono text-xs">{row.metric}</TableCell>
                  <TableCell>
                    <Badge variant={VARIANT[row.status]}>{row.status.replace('_', ' ').toLowerCase()}</Badge>
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {row.delivered} / {row.expected}
                  </TableCell>
                  <TableCell className="text-muted-foreground text-sm">{row.detail}</TableCell>
                  <TableCell className="text-muted-foreground text-xs">{row.checkedAt.toISOString().slice(0, 16).replace('T', ' ')}</TableCell>
                </TableRow>
              ))}
              {sorted.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="text-muted-foreground text-center">
                    Nothing here. Every promise is on track.
                  </TableCell>
                </TableRow>
              ) : null}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </>
  );
}
