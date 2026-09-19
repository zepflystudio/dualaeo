import { PageHeader } from '@/components/layout/app-shell';
import { StatCard, StatGrid } from '@/components/admin/stat-card';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { getBoss } from '@/jobs/boss';
import { pausedQueues } from '@/jobs/pause';
import { QUEUES, SCHEDULES, type QueueName } from '@/jobs/queues';
import { requireRole } from '@/lib/session';
import { QueueControls } from './queue-controls';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Jobs' };

type QueueRow = {
  name: string;
  queued: number;
  active: number;
  failed: number;
  total: number;
  paused: boolean;
  cron: string | null;
};

export default async function JobsPage() {
  await requireRole(['SUPER_ADMIN']);

  const paused = await pausedQueues();
  const cronByQueue = new Map(SCHEDULES.map((schedule) => [schedule.queue, schedule.cron]));

  let rows: QueueRow[] = [];
  let bossError: string | null = null;

  try {
    const boss = await getBoss();
    const queues = await boss.getQueues(Object.values(QUEUES) as QueueName[]);
    rows = queues.map((queue) => ({
      name: queue.name,
      queued: queue.queuedCount,
      active: queue.activeCount,
      failed: queue.failedCount,
      total: queue.totalCount,
      paused: paused.includes(queue.name),
      cron: cronByQueue.get(queue.name as QueueName) ?? null,
    }));
  } catch (error) {
    bossError = error instanceof Error ? error.message : String(error);
  }

  const totals = rows.reduce(
    (sum, row) => ({
      queued: sum.queued + row.queued,
      active: sum.active + row.active,
      failed: sum.failed + row.failed,
    }),
    { queued: 0, active: 0, failed: 0 },
  );

  return (
    <>
      <PageHeader
        title="Jobs"
        description="pg-boss runs on the same Postgres as the app. Start the worker with `pnpm worker`."
      />

      {bossError ? (
        <div className="border-destructive/40 bg-destructive/10 mb-6 rounded-lg border p-4 text-sm">
          <strong>Could not reach the job tables.</strong> {bossError}
        </div>
      ) : null}

      <StatGrid>
        <StatCard label="Queued" value={String(totals.queued)} />
        <StatCard label="Active" value={String(totals.active)} />
        <StatCard
          label="Failed"
          value={String(totals.failed)}
          tone={totals.failed > 0 ? 'bad' : 'good'}
          hint="Recent failures still retained"
        />
        <StatCard
          label="Paused queues"
          value={String(paused.length)}
          tone={paused.length > 0 ? 'bad' : 'default'}
        />
      </StatGrid>

      <Card className="mt-6">
        <CardHeader>
          <CardTitle className="text-lg">Queues</CardTitle>
          <CardDescription>
            A paused queue defers its jobs by a minute at a time — nothing is dropped.
          </CardDescription>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Queue</TableHead>
                <TableHead>Schedule</TableHead>
                <TableHead className="text-right">Queued</TableHead>
                <TableHead className="text-right">Active</TableHead>
                <TableHead className="text-right">Failed</TableHead>
                <TableHead className="text-right">Total</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((row) => (
                <TableRow key={row.name}>
                  <TableCell className="font-medium">
                    {row.name}
                    {row.paused ? (
                      <Badge variant="destructive" className="ml-2">
                        paused
                      </Badge>
                    ) : null}
                  </TableCell>
                  <TableCell className="text-muted-foreground font-mono text-xs">
                    {row.cron ?? 'on demand'}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{row.queued}</TableCell>
                  <TableCell className="text-right tabular-nums">{row.active}</TableCell>
                  <TableCell className="text-right tabular-nums">
                    {row.failed > 0 ? (
                      <span className="text-destructive">{row.failed}</span>
                    ) : (
                      row.failed
                    )}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{row.total}</TableCell>
                  <TableCell className="text-right">
                    <QueueControls queue={row.name} paused={row.paused} />
                  </TableCell>
                </TableRow>
              ))}
              {rows.length === 0 && !bossError ? (
                <TableRow>
                  <TableCell colSpan={7} className="text-muted-foreground text-center">
                    No queues registered yet — start the worker once.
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
