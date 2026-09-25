import Link from 'next/link';
import { PageHeader } from '@/components/layout/app-shell';
import { BadgeDollarSign, Coins, Users, Wallet } from 'lucide-react';
import { AreaChart, BarChart, Funnel, Panel, RankedBars, Stat, StatGrid } from '@/components/charts/charts';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import {
  getAlerts,
  getCostByDay,
  getFunnel,
  getRevenueSummary,
  getTotalCost,
  lastNDays,
} from '@/lib/admin/metrics';
import { formatUsd } from '@/lib/cost/pricing';
import { startOfUtcDay } from '@/lib/cost/spend-caps';
import { prisma } from '@/lib/db';
import { requireRole } from '@/lib/session';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Overview' };

const ALERT_VARIANT = { error: 'destructive', warn: 'secondary', info: 'secondary' } as const;

export default async function AdminOverviewPage() {
  await requireRole(['SUPER_ADMIN']);

  const today = { from: startOfUtcDay(), to: new Date(Date.now() + 1000) };

  const [revenue, alerts, funnel, todaySpend, globalCap, spendSeries] = await Promise.all([
    getRevenueSummary(),
    getAlerts(),
    getFunnel(lastNDays(30)),
    getTotalCost(today),
    prisma.spendCap.findFirst({ where: { scope: 'GLOBAL_DAILY', workspaceId: null } }),
    getCostByDay(lastNDays(30)),
  ]);

  const spendPoints = spendSeries.map((point) => ({ label: point.key.slice(5), value: point.costUsd }));
  const spark = spendSeries.slice(-14).map((point) => point.costUsd);

  const capLimit = globalCap ? Number(globalCap.limitUsd) : null;
  const capPct = capLimit && capLimit > 0 ? Math.min(100, (todaySpend / capLimit) * 100) : 0;

  return (
    <>
      <PageHeader title="Overview" description="Money in, money out, and anything that needs you." />

      {alerts.length > 0 ? (
        <div className="mb-8 space-y-3">
          {alerts.map((alert) => (
            <div
              key={alert.title}
              className={`flex flex-wrap items-center justify-between gap-3 rounded-lg border p-4 ${
                alert.level === 'error' ? 'border-destructive/40 bg-destructive/10' : 'bg-muted/40'
              }`}
            >
              <div>
                <p className="flex items-center gap-2 text-sm font-medium">
                  <Badge variant={ALERT_VARIANT[alert.level]}>{alert.level}</Badge>
                  {alert.title}
                </p>
                <p className="text-muted-foreground mt-1 text-sm">{alert.detail}</p>
              </div>
              {alert.href ? (
                <Link href={alert.href} className="text-primary text-sm underline">
                  Open
                </Link>
              ) : null}
            </div>
          ))}
        </div>
      ) : null}

      <StatGrid>
        <Stat label="MRR" value={formatUsd(revenue.mrrUsd)} hint={`ARR ${formatUsd(revenue.arrUsd)}`} icon={BadgeDollarSign} />
        <Stat
          label="Active subscriptions"
          value={String(revenue.activeSubscriptions)}
          hint={`+${revenue.newThisMonth} new · −${revenue.churnedThisMonth} churned`}
          icon={Users}
          tone={revenue.churnedThisMonth > revenue.newThisMonth ? 'bad' : 'default'}
        />
        <Stat label="One-time revenue" value={formatUsd(revenue.oneTimeThisMonthUsd)} hint="This month" icon={Wallet} />
        <Stat
          label="AI spend today"
          value={formatUsd(todaySpend, 2)}
          hint={capLimit ? `of ${formatUsd(capLimit)} cap` : 'No daily cap set'}
          icon={Coins}
          spark={spark}
          tone={capLimit && todaySpend >= capLimit ? 'bad' : 'default'}
        />
      </StatGrid>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <Panel
          title="AI spend, last 30 days"
          description={capLimit ? `Daily cap ${formatUsd(capLimit)} · ${globalCap?.action} on breach` : 'No daily cap set.'}
          className="lg:col-span-2"
        >
          <BarChart points={spendPoints} format={(value) => formatUsd(value, 2)} />
        </Panel>

        <Panel title="Today against the cap" description={capLimit ? `${formatUsd(todaySpend, 2)} of ${formatUsd(capLimit)}` : 'Set a cap to see this.'}>
          {capLimit ? (
            <div className="space-y-3">
              <Progress value={capPct} />
              <p className="text-muted-foreground text-sm">{Math.round(capPct)}% of the day&rsquo;s budget used.</p>
            </div>
          ) : (
            <p className="text-muted-foreground text-sm">No global daily cap is set.</p>
          )}
        </Panel>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Panel title="Funnel — last 30 days" description="Free checks through to retainers.">
          <Funnel
            steps={[
              { label: 'Free checks', value: funnel.freeChecks },
              { label: 'Verified emails', value: funnel.verifiedEmails },
              { label: 'Audits bought', value: funnel.audits },
              { label: 'Retainers started', value: funnel.retainers },
            ]}
          />
          <dl className="text-muted-foreground mt-5 grid gap-2 border-t pt-4 text-sm">
            <div className="flex justify-between">
              <dt>Free-check spend</dt>
              <dd className="tabular-nums">{formatUsd(funnel.freeCheckSpendUsd, 2)}</dd>
            </div>
            <div className="flex justify-between">
              <dt>Cost per converted customer</dt>
              <dd className="tabular-nums">
                {funnel.costPerConvertedUsd === null ? '—' : formatUsd(funnel.costPerConvertedUsd, 2)}
              </dd>
            </div>
          </dl>
        </Panel>

        <div className="space-y-6">
          <Panel title="Subscriptions by plan" description="Active and trialing, by monthly revenue.">
            <RankedBars
              points={revenue.byPlan.map((plan) => ({ label: plan.planName, value: plan.mrrUsd }))}
              format={(value) => `${formatUsd(value)}/mo`}
            />
          </Panel>
          <Panel title="Spend trend" description="The same 30 days as a line.">
            <AreaChart points={spendPoints} height={150} />
          </Panel>
        </div>
      </div>
    </>
  );
}
