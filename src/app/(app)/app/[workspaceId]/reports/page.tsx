import { PageHeader } from '@/components/layout/app-shell';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { prisma } from '@/lib/db';
import { requireUser } from '@/lib/session';
import { resolveWorkspaceAccess } from '@/lib/workspace';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Reports' };

/** The last 6 months, newest first. */
function recentMonths(count = 6): string[] {
  const months: string[] = [];
  const cursor = new Date();
  cursor.setUTCDate(1);
  for (let index = 0; index < count; index += 1) {
    months.push(cursor.toISOString().slice(0, 7));
    cursor.setUTCMonth(cursor.getUTCMonth() - 1);
  }
  return months;
}

export default async function ReportsPage({
  params,
}: {
  params: Promise<{ workspaceId: string }>;
}) {
  const user = await requireUser();
  const { workspaceId } = await params;
  const { workspace } = await resolveWorkspaceAccess({ id: user.id, role: user.role }, workspaceId);

  const [briefs, runsByMonth] = await Promise.all([
    prisma.emailLog.findMany({
      where: { workspaceId, template: { in: ['monday-brief', 'monthly-report'] } },
      orderBy: { createdAt: 'desc' },
      take: 24,
      select: { id: true, subject: true, template: true, createdAt: true, status: true },
    }),
    prisma.scanRun.groupBy({
      by: ['workspaceId'],
      where: { workspaceId, status: { in: ['COMPLETED', 'PARTIAL'] } },
      _count: { _all: true },
    }),
  ]);

  const hasData = (runsByMonth[0]?._count._all ?? 0) > 0;

  return (
    <>
      <PageHeader
        title="Reports"
        description={`Monthly PDFs and every brief we have sent for ${workspace.domain}.`}
      />

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Monthly PDF</CardTitle>
            <CardDescription>
              Score movement, everything published, and who is winning instead.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {!hasData ? (
              <p className="text-muted-foreground text-sm">
                Available after your first completed scan.
              </p>
            ) : (
              <ul className="space-y-2">
                {recentMonths().map((month) => (
                  <li key={month} className="flex items-center justify-between gap-3">
                    <span className="text-sm">{month}</span>
                    <Button
                      size="sm"
                      variant="outline"
                      render={
                        <a href={`/api/workspaces/${workspaceId}/report.pdf?month=${month}`} />
                      }
                    >
                      Download
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Brief archive</CardTitle>
            <CardDescription>Every Monday brief and monthly summary we emailed you.</CardDescription>
          </CardHeader>
          <CardContent>
            {briefs.length === 0 ? (
              <p className="text-muted-foreground text-sm">
                Your first Monday brief goes out after your next weekly scan.
              </p>
            ) : (
              <ul className="space-y-3">
                {briefs.map((brief) => (
                  <li key={brief.id} className="flex items-start justify-between gap-3 text-sm">
                    <span>
                      <span className="font-medium">{brief.subject || brief.template}</span>
                      <span className="text-muted-foreground block text-xs">
                        {brief.createdAt.toISOString().slice(0, 10)}
                      </span>
                    </span>
                    <Badge variant={brief.status === 'SENT' ? 'secondary' : 'destructive'}>
                      {brief.status.toLowerCase()}
                    </Badge>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </>
  );
}
