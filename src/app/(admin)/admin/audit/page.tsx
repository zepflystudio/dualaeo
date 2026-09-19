import Link from 'next/link';
import { PageHeader } from '@/components/layout/app-shell';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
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
export const metadata = { title: 'Audit log' };

export default async function AuditPage({
  searchParams,
}: {
  searchParams: Promise<{ action?: string; entity?: string; actor?: string }>;
}) {
  await requireRole(['SUPER_ADMIN']);
  const filters = await searchParams;

  const where = {
    ...(filters.action ? { action: { contains: filters.action, mode: 'insensitive' as const } } : {}),
    ...(filters.entity ? { entity: { equals: filters.entity } } : {}),
    ...(filters.actor
      ? { actor: { email: { contains: filters.actor, mode: 'insensitive' as const } } }
      : {}),
  };

  const [entries, actions, entities] = await Promise.all([
    prisma.auditLog.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: 200,
      include: { actor: { select: { email: true, role: true } } },
    }),
    prisma.auditLog.groupBy({ by: ['action'], _count: { _all: true }, orderBy: { action: 'asc' } }),
    prisma.auditLog.groupBy({ by: ['entity'], _count: { _all: true }, orderBy: { entity: 'asc' } }),
  ]);

  return (
    <>
      <PageHeader
        title="Audit log"
        description="Every provider key change, plan change, asset transition and impersonation."
      />

      <Card className="mb-6">
        <CardContent className="pt-6">
          <form className="flex flex-wrap items-end gap-3" method="get">
            <div>
              <Label htmlFor="action" className="mb-2">
                Action contains
              </Label>
              <Input
                id="action"
                name="action"
                defaultValue={filters.action ?? ''}
                placeholder="impersonate"
                className="w-52"
              />
            </div>
            <div>
              <Label htmlFor="entity" className="mb-2">
                Entity
              </Label>
              <Input
                id="entity"
                name="entity"
                defaultValue={filters.entity ?? ''}
                placeholder="Asset"
                className="w-40"
              />
            </div>
            <div>
              <Label htmlFor="actor" className="mb-2">
                Actor email
              </Label>
              <Input
                id="actor"
                name="actor"
                defaultValue={filters.actor ?? ''}
                placeholder="maya@"
                className="w-52"
              />
            </div>
            <Button type="submit" size="sm">
              Filter
            </Button>
            <Button size="sm" variant="ghost" render={<Link href="/admin/audit" />}>
              Clear
            </Button>
          </form>

          <div className="text-muted-foreground mt-4 flex flex-wrap gap-2 text-xs">
            {entities.slice(0, 12).map((entity) => (
              <Link
                key={entity.entity}
                href={`/admin/audit?entity=${entity.entity}`}
                className="hover:text-foreground"
              >
                {entity.entity} ({entity._count._all})
              </Link>
            ))}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="overflow-x-auto pt-6">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>When</TableHead>
                <TableHead>Actor</TableHead>
                <TableHead>Action</TableHead>
                <TableHead>Entity</TableHead>
                <TableHead>Detail</TableHead>
                <TableHead>IP</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {entries.map((entry) => (
                <TableRow key={entry.id}>
                  <TableCell className="text-muted-foreground text-xs whitespace-nowrap">
                    {entry.createdAt.toISOString().slice(0, 16).replace('T', ' ')}
                  </TableCell>
                  <TableCell className="text-sm">
                    {entry.actor?.email ?? 'system'}
                    {entry.actor ? (
                      <Badge variant="secondary" className="ml-2">
                        {entry.actor.role.toLowerCase()}
                      </Badge>
                    ) : null}
                  </TableCell>
                  <TableCell className="font-mono text-xs">{entry.action}</TableCell>
                  <TableCell className="text-muted-foreground text-xs">
                    {entry.entity}
                    {entry.entityId ? ` · ${entry.entityId.slice(0, 10)}` : ''}
                  </TableCell>
                  <TableCell className="text-muted-foreground max-w-md truncate text-xs">
                    {JSON.stringify(entry.diff)}
                  </TableCell>
                  <TableCell className="text-muted-foreground text-xs">{entry.ip ?? '—'}</TableCell>
                </TableRow>
              ))}
              {entries.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="text-muted-foreground text-center">
                    Nothing matches those filters.
                  </TableCell>
                </TableRow>
              ) : null}
            </TableBody>
          </Table>
          <p className="text-muted-foreground mt-4 text-xs">
            Showing the newest {entries.length} of {actions.reduce((sum, a) => sum + a._count._all, 0)}{' '}
            entries.
          </p>
        </CardContent>
      </Card>
    </>
  );
}
