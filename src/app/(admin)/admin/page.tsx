import Link from 'next/link';
import { PageHeader } from '@/components/layout/app-shell';
import { StatCard, StatGrid } from '@/components/admin/stat-card';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import {
  getAlerts,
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

  const [revenue, alerts, funnel, todaySpend, globalCap] = await Promise.all([
    getRevenueSummary(),
    getAlerts(),
    getFunnel(lastNDays(30)),
    getTotalCost(today),
    prisma.spendCap.findFirst({ where: { scope: 'GLOBAL_DAILY', workspaceId: null } }),
  ]);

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
        <StatCard label="MRR" value={formatUsd(revenue.mrrUsd)} hint={`ARR ${formatUsd(revenue.arrUsd)}`} />
        <StatCard
          label="Active subscriptions"
          value={String(revenue.activeSubscriptions)}
          hint={`+${revenue.newThisMonth} new · −${revenue.churnedThisMonth} churned this month`}
          tone={revenue.churnedThisMonth > revenue.newThisMonth ? 'bad' : 'default'}
        />
        <StatCard
          label="One-time revenue (month)"
          value={formatUsd(revenue.oneTimeThisMonthUsd)}
          hint="Full audits"
        />
        <StatCard
          label="AI spend today"
          value={formatUsd(todaySpend, 2)}
          hint={capLimit ? `of ${formatUsd(capLimit)} cap` : 'No daily cap set'}
          tone={capLimit && todaySpend >= capLimit ? 'bad' : 'default'}
        />
      </StatGrid>

      {capLimit ? (
        <Card className="mt-6">
          <CardHeader className="pb-3">
            <CardTitle className="text-lg">Today against the cap</CardTitle>
            <CardDescription>
              {formatUsd(todaySpend, 2)} of {formatUsd(capLimit)} · {globalCap?.action} on breach
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Progress value={capPct} />
          </CardContent>
        </Card>
      ) : null}

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Funnel — last 30 days</CardTitle>
            <CardDescription>Free checks through to retainers.</CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="space-y-4">
              {[
                { label: 'Free checks', value: funnel.freeChecks, pct: null },
                { label: 'Verified emails', value: funnel.verifiedEmails, pct: funnel.checkToEmailPct },
                { label: 'Audits bought', value: funnel.audits, pct: funnel.emailToAuditPct },
                { label: 'Retainers started', value: funnel.retainers, pct: funnel.auditToRetainerPct },
              ].map((step) => (
                <li key={step.label}>
                  <div className="flex items-baseline justify-between">
                    <span className="text-sm">{step.label}</span>
                    <span className="text-sm font-medium tabular-nums">
                      {step.value}
                      {step.pct !== null ? (
                        <span className="text-muted-foreground"> · {step.pct}%</span>
                      ) : null}
                    </span>
                  </div>
                  <Progress
                    className="mt-1"
                    value={
                      funnel.freeChecks > 0 ? Math.min(100, (step.value / funnel.freeChecks) * 100) : 0
                    }
                  />
                </li>
              ))}
            </ul>
            <dl className="text-muted-foreground mt-6 grid gap-2 text-sm">
              <div className="flex justify-between">
                <dt>Free-check spend</dt>
                <dd className="tabular-nums">{formatUsd(funnel.freeCheckSpendUsd, 2)}</dd>
              </div>
              <div className="flex justify-between">
                <dt>Cost per converted customer</dt>
                <dd className="tabular-nums">
                  {funnel.costPerConvertedUsd === null
                    ? '—'
                    : formatUsd(funnel.costPerConvertedUsd, 2)}
                </dd>
              </div>
            </dl>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Subscriptions by plan</CardTitle>
            <CardDescription>Active and trialing.</CardDescription>
          </CardHeader>
          <CardContent>
            {revenue.byPlan.length === 0 ? (
              <p className="text-muted-foreground text-sm">No active subscriptions yet.</p>
            ) : (
              <ul className="space-y-3">
                {revenue.byPlan.map((plan) => (
                  <li key={plan.planName} className="flex items-center justify-between gap-3">
                    <span className="text-sm font-medium">{plan.planName}</span>
                    <span className="text-muted-foreground text-sm tabular-nums">
                      {plan.count} · {formatUsd(plan.mrrUsd)}/mo
                    </span>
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
