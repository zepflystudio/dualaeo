import { PageHeader } from '@/components/layout/app-shell';
import { StatCard, StatGrid } from '@/components/admin/stat-card';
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
import { getTeamStats, teamHourlyRate } from '@/lib/admin/metrics';
import { formatUsd } from '@/lib/cost/pricing';
import { requireRole } from '@/lib/session';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Team' };

export default async function AdminTeamPage() {
  await requireRole(['SUPER_ADMIN']);
  const [stats, rate] = await Promise.all([getTeamStats(), teamHourlyRate()]);

  const totals = stats.reduce(
    (sum, member) => ({
      open: sum.open + member.openTasks,
      done: sum.done + member.doneThisMonth,
      hours: sum.hours + member.hoursThisMonth,
      breaches: sum.breaches + member.slaBreaches,
    }),
    { open: 0, done: 0, hours: 0, breaches: 0 },
  );

  return (
    <>
      <PageHeader
        title="Team"
        description={`Workload this month. Time is costed at ${formatUsd(rate)}/hour.`}
      />

      <StatGrid>
        <StatCard label="Open tasks" value={String(totals.open)} />
        <StatCard label="Closed this month" value={String(totals.done)} tone="good" />
        <StatCard
          label="Hours logged"
          value={`${Math.round(totals.hours * 10) / 10}h`}
          hint={formatUsd(totals.hours * rate)}
        />
        <StatCard
          label="SLA breaches"
          value={String(totals.breaches)}
          tone={totals.breaches > 0 ? 'bad' : 'good'}
          hint="Open tasks past their due date"
        />
      </StatGrid>

      <Card className="mt-6">
        <CardContent className="overflow-x-auto pt-6">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Member</TableHead>
                <TableHead className="text-right">Clients</TableHead>
                <TableHead className="text-right">Open</TableHead>
                <TableHead className="text-right">Closed</TableHead>
                <TableHead className="text-right">Hours</TableHead>
                <TableHead className="text-right">Cost</TableHead>
                <TableHead>Avg per task type</TableHead>
                <TableHead className="text-right">SLA</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {stats.map((member) => (
                <TableRow key={member.userId}>
                  <TableCell>
                    <span className="font-medium">{member.name}</span>
                    <span className="text-muted-foreground block text-xs">{member.email}</span>
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{member.workspaces}</TableCell>
                  <TableCell className="text-right tabular-nums">{member.openTasks}</TableCell>
                  <TableCell className="text-right tabular-nums">{member.doneThisMonth}</TableCell>
                  <TableCell className="text-right tabular-nums">{member.hoursThisMonth}h</TableCell>
                  <TableCell className="text-right tabular-nums">
                    {formatUsd(member.hoursThisMonth * rate)}
                  </TableCell>
                  <TableCell className="text-muted-foreground text-xs">
                    {member.avgMinutesByType.length === 0
                      ? '—'
                      : member.avgMinutesByType
                          .map((entry) => `${entry.type.toLowerCase()} ${entry.minutes}m`)
                          .join(' · ')}
                  </TableCell>
                  <TableCell className="text-right">
                    {member.slaBreaches > 0 ? (
                      <Badge variant="destructive">{member.slaBreaches}</Badge>
                    ) : (
                      <span className="text-muted-foreground">0</span>
                    )}
                  </TableCell>
                </TableRow>
              ))}
              {stats.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={8} className="text-muted-foreground text-center">
                    No team members yet.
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
