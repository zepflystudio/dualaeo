import Link from 'next/link';
import { PageHeader } from '@/components/layout/app-shell';
import { SpendByDayChart, SpendSplitChart } from '@/components/admin/cost-charts';
import { ExportLink } from '@/components/admin/export-link';
import { StatCard, StatGrid } from '@/components/admin/stat-card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  COST_RATIO_FLAG,
  getCostByDay,
  getCostByKind,
  getCostByModel,
  getCostByProvider,
  getCostByUser,
  getFunnel,
  getTotalCost,
  getWorkspaceEconomics,
  lastNDays,
  teamHourlyRate,
} from '@/lib/admin/metrics';
import { formatUsd } from '@/lib/cost/pricing';
import { prisma } from '@/lib/db';
import { requireRole } from '@/lib/session';
import { HourlyRateForm } from './hourly-rate-form';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Usage & cost' };

const RANGES = [7, 30, 90] as const;

export default async function UsagePage({
  searchParams,
}: {
  searchParams: Promise<{ days?: string }>;
}) {
  await requireRole(['SUPER_ADMIN']);
  const { days: daysParam } = await searchParams;
  const days = RANGES.includes(Number(daysParam) as (typeof RANGES)[number])
    ? Number(daysParam)
    : 30;
  const window = lastNDays(days);

  const [total, byDay, byProvider, byModel, byKind, economics, byUser, funnel, recent, rate] =
    await Promise.all([
      getTotalCost(window),
      getCostByDay(window),
      getCostByProvider(window),
      getCostByModel(window),
      getCostByKind(window),
      getWorkspaceEconomics(),
      getCostByUser(window),
      getFunnel(window),
      prisma.costLog.findMany({
        where: { createdAt: { gte: window.from, lt: window.to } },
        orderBy: { createdAt: 'desc' },
        take: 50,
        include: {
          workspace: { select: { name: true } },
          lead: { select: { domain: true } },
          user: { select: { email: true } },
        },
      }),
      teamHourlyRate(),
    ]);

  const calls = byDay.reduce((sum, point) => sum + point.calls, 0);
  const cached = await prisma.costLog.count({
    where: { createdAt: { gte: window.from, lt: window.to }, cached: true },
  });

  return (
    <>
      <PageHeader
        title="Usage & cost"
        description={`Every provider call in the last ${days} days, priced from ModelPrice.`}
        actions={
          <>
            {RANGES.map((range) => (
              <Button
                key={range}
                size="sm"
                variant={range === days ? 'default' : 'outline'}
                render={<Link href={`/admin/usage?days=${range}`} />}
              >
                {range}d
              </Button>
            ))}
            <ExportLink href={`/api/admin/export/cost-logs?days=${days}`} />
          </>
        }
      />

      <StatGrid>
        <StatCard label={`Spend · ${days}d`} value={formatUsd(total, 2)} />
        <StatCard
          label="Provider calls"
          value={calls.toLocaleString('en-US')}
          hint={`${cached.toLocaleString('en-US')} served from cache`}
        />
        <StatCard
          label="Free-check spend"
          value={formatUsd(funnel.freeCheckSpendUsd, 2)}
          hint={
            funnel.costPerConvertedUsd === null
              ? 'No conversions in window'
              : `${formatUsd(funnel.costPerConvertedUsd, 2)} per converted customer`
          }
        />
        <StatCard
          label="Avg cost per call"
          value={calls > 0 ? formatUsd(total / calls, 6) : '—'}
        />
      </StatGrid>

      <Card className="mt-6">
        <CardHeader>
          <CardTitle className="text-lg">Spend by day</CardTitle>
        </CardHeader>
        <CardContent>
          <SpendByDayChart points={byDay} />
        </CardContent>
      </Card>

      <Card className="mt-6">
        <CardHeader>
          <CardTitle className="text-lg">Where it goes</CardTitle>
          <CardDescription>By provider, model and what the call was for.</CardDescription>
        </CardHeader>
        <CardContent>
          <Tabs defaultValue="provider">
            <TabsList>
              <TabsTrigger value="provider">Provider</TabsTrigger>
              <TabsTrigger value="model">Model</TabsTrigger>
              <TabsTrigger value="kind">Kind</TabsTrigger>
            </TabsList>

            {[
              { value: 'provider', data: byProvider },
              { value: 'model', data: byModel },
              { value: 'kind', data: byKind },
            ].map((tab) => (
              <TabsContent key={tab.value} value={tab.value} className="pt-4">
                <div className="grid items-center gap-6 md:grid-cols-2">
                  <SpendSplitChart points={tab.data} />
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Name</TableHead>
                        <TableHead className="text-right">Calls</TableHead>
                        <TableHead className="text-right">Spend</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {tab.data.map((row) => (
                        <TableRow key={row.key}>
                          <TableCell className="font-mono text-xs">{row.key}</TableCell>
                          <TableCell className="text-right tabular-nums">{row.calls}</TableCell>
                          <TableCell className="text-right tabular-nums">
                            {formatUsd(row.costUsd, 4)}
                          </TableCell>
                        </TableRow>
                      ))}
                      {tab.data.length === 0 ? (
                        <TableRow>
                          <TableCell colSpan={3} className="text-muted-foreground text-center">
                            Nothing in this window.
                          </TableCell>
                        </TableRow>
                      ) : null}
                    </TableBody>
                  </Table>
                </div>
              </TabsContent>
            ))}
          </Tabs>
        </CardContent>
      </Card>

      <Card className="mt-6">
        <CardHeader>
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <CardTitle className="text-lg">Per workspace — this month</CardTitle>
              <CardDescription>
                Flagged when AI cost passes {Math.round(COST_RATIO_FLAG * 100)}% of revenue. Team
                cost uses the hourly rate below.
              </CardDescription>
            </div>
            <ExportLink href="/api/admin/export/workspace-economics" />
          </div>
        </CardHeader>
        <CardContent className="space-y-6 overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Workspace</TableHead>
                <TableHead>Plan</TableHead>
                <TableHead className="text-right">Revenue</TableHead>
                <TableHead className="text-right">AI cost</TableHead>
                <TableHead className="text-right">Team</TableHead>
                <TableHead className="text-right">Margin</TableHead>
                <TableHead className="text-right">Cost trend</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {economics.map((row) => (
                <TableRow key={row.workspaceId}>
                  <TableCell>
                    <Link
                      href={`/team/clients/${row.workspaceId}`}
                      className="font-medium hover:underline"
                    >
                      {row.name}
                    </Link>
                    {row.flagged ? (
                      <Badge variant="destructive" className="ml-2">
                        cost {Math.round((row.costRatio ?? 0) * 100)}%
                      </Badge>
                    ) : null}
                    <span className="text-muted-foreground block text-xs">{row.domain}</span>
                  </TableCell>
                  <TableCell className="text-muted-foreground">{row.planName ?? '—'}</TableCell>
                  <TableCell className="text-right tabular-nums">
                    {formatUsd(row.revenueUsd)}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {formatUsd(row.aiCostUsd, 4)}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {row.teamHours}h · {formatUsd(row.teamCostUsd)}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {row.grossMarginPct === null ? '—' : `${row.grossMarginPct}%`}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {row.costTrendPct === null
                      ? '—'
                      : `${row.costTrendPct > 0 ? '+' : ''}${row.costTrendPct}%`}
                  </TableCell>
                </TableRow>
              ))}
              {economics.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} className="text-muted-foreground text-center">
                    No workspaces yet.
                  </TableCell>
                </TableRow>
              ) : null}
            </TableBody>
          </Table>

          <HourlyRateForm rate={rate} />
        </CardContent>
      </Card>

      <Card className="mt-6">
        <CardHeader>
          <CardTitle className="text-lg">Per user</CardTitle>
          <CardDescription>Who triggered the spend.</CardDescription>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>User</TableHead>
                <TableHead>Role</TableHead>
                <TableHead className="text-right">Calls</TableHead>
                <TableHead className="text-right">Spend</TableHead>
                <TableHead>Breakdown</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {byUser.map((row) => (
                <TableRow key={row.userId ?? 'system'}>
                  <TableCell className="font-medium">{row.email}</TableCell>
                  <TableCell className="text-muted-foreground">{row.role}</TableCell>
                  <TableCell className="text-right tabular-nums">{row.calls}</TableCell>
                  <TableCell className="text-right tabular-nums">
                    {formatUsd(row.costUsd, 4)}
                  </TableCell>
                  <TableCell className="text-muted-foreground text-xs">
                    {Object.entries(row.byKind)
                      .map(([kind, cost]) => `${kind} ${formatUsd(cost, 4)}`)
                      .join(' · ')}
                  </TableCell>
                </TableRow>
              ))}
              {byUser.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={5} className="text-muted-foreground text-center">
                    No spend in this window.
                  </TableCell>
                </TableRow>
              ) : null}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Card className="mt-6">
        <CardHeader>
          <CardTitle className="text-lg">Recent calls</CardTitle>
          <CardDescription>The 50 most recent CostLog rows.</CardDescription>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>When</TableHead>
                <TableHead>Attributed to</TableHead>
                <TableHead>Provider / model</TableHead>
                <TableHead>Kind</TableHead>
                <TableHead className="text-right">Tokens</TableHead>
                <TableHead className="text-right">Cost</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {recent.map((row) => (
                <TableRow key={row.id}>
                  <TableCell className="text-muted-foreground text-xs">
                    {row.createdAt.toISOString().slice(0, 16).replace('T', ' ')}
                  </TableCell>
                  <TableCell className="text-sm">
                    {row.workspace?.name ?? row.lead?.domain ?? row.user?.email ?? 'system'}
                  </TableCell>
                  <TableCell className="font-mono text-xs">
                    {row.provider} / {row.model}
                  </TableCell>
                  <TableCell>
                    <Badge variant="secondary">{row.kind}</Badge>
                    {row.cached ? (
                      <Badge variant="outline" className="ml-1">
                        cached
                      </Badge>
                    ) : null}
                  </TableCell>
                  <TableCell className="text-right text-xs tabular-nums">
                    {row.inputTokens}/{row.outputTokens}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {formatUsd(Number(row.costUsd), 6)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </>
  );
}
