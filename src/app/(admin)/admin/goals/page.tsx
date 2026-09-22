import { PageHeader } from '@/components/layout/app-shell';
import { TabIntro } from '@/components/layout/admin-nav';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NativeSelect } from '@/components/ui/native-select';
import { Progress } from '@/components/ui/progress';
import { prisma } from '@/lib/db';
import { toUsd } from '@/lib/admin/metrics';
import { requireRole } from '@/lib/session';
import { saveGoalAction } from '../growth-actions';
import type { GoalMetric } from '@/generated/prisma/enums';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Goals' };

const METRICS: { key: GoalMetric; label: string }[] = [
  { key: 'MRR', label: 'MRR (USD)' },
  { key: 'ACTIVE_SUBS', label: 'Paying subscriptions' },
  { key: 'FREE_CHECKS_WEEK', label: 'Free checks per week' },
  { key: 'PAGES_PUBLISHED', label: 'Pages published' },
  { key: 'DIRECTORIES_LIVE', label: 'Directories live' },
  { key: 'BACKLINKS_LIVE', label: 'Backlinks live' },
  { key: 'GSC_CLICKS', label: 'Search Console clicks (28 days)' },
];

async function actuals(): Promise<Record<GoalMetric, number>> {
  const weekAgo = new Date(Date.now() - 7 * 86_400_000);
  const monthAgo = new Date(Date.now() - 28 * 86_400_000);

  const [subscriptions, checks, pages, directories, backlinks, gsc] = await Promise.all([
    prisma.subscription.findMany({
      where: { status: { in: ['ACTIVE', 'PAST_DUE'] } },
      select: { amount: true, currency: true, interval: true, plan: { select: { prices: { select: { currency: true, interval: true, amount: true } } } } },
    }),
    prisma.scanRun.count({ where: { kind: 'FREE', createdAt: { gte: weekAgo } } }),
    prisma.contentPage.count({ where: { status: 'PUBLISHED' } }),
    prisma.directory.count({ where: { status: 'LIVE' } }),
    prisma.backlink.count({ where: { status: 'LIVE' } }),
    prisma.gscStat.aggregate({ where: { kind: 'total', date: { gte: monthAgo } }, _sum: { clicks: true } }),
  ]);

  const mrr = subscriptions.reduce((sum, row) => {
    const usd = toUsd(row);
    return sum + (row.interval === 'YEAR' ? usd / 12 : usd);
  }, 0);

  return {
    MRR: Math.round(mrr),
    ACTIVE_SUBS: subscriptions.length,
    FREE_CHECKS_WEEK: checks,
    PAGES_PUBLISHED: pages,
    DIRECTORIES_LIVE: directories,
    BACKLINKS_LIVE: backlinks,
    GSC_CLICKS: gsc._sum.clicks ?? 0,
  };
}

export default async function GoalsPage() {
  await requireRole(['SUPER_ADMIN']);
  const now = new Date();
  const [goals, current] = await Promise.all([
    prisma.goal.findMany({ orderBy: [{ periodStart: 'asc' }, { metric: 'asc' }], take: 200 }),
    actuals(),
  ]);

  const thisPeriod = goals.filter((goal) => goal.periodStart <= now && goal.periodEnd >= now);
  const upcoming = goals.filter((goal) => goal.periodStart > now);

  async function save(formData: FormData) {
    'use server';
    await saveGoalAction(Object.fromEntries(formData));
  }

  return (
    <>
      <PageHeader title="Goals" description="Targets you set, measured against what actually happened." />
      <TabIntro playbook={{ href: '/admin/marketing/playbook', label: 'Marketing playbook' }}>
        These are targets, not forecasts. Change them when reality changes.
      </TabIntro>

      <Card className="mb-6">
        <CardHeader className="pb-3">
          <CardTitle className="text-base">This period</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {thisPeriod.length === 0 ? (
            <p className="text-muted-foreground text-sm">No goals set for today. Seed the playbooks or add one below.</p>
          ) : (
            thisPeriod.map((goal) => {
              const actual = current[goal.metric];
              const percent = goal.target ? Math.min(100, (actual / goal.target) * 100) : 0;
              return (
                <div key={goal.id}>
                  <div className="mb-1 flex items-center justify-between text-sm">
                    <span>{METRICS.find((metric) => metric.key === goal.metric)?.label ?? goal.metric}</span>
                    <span className="tabular-nums">
                      {actual} / {goal.target}
                    </span>
                  </div>
                  <Progress value={percent} className="h-1.5" />
                </div>
              );
            })
          )}
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-[2fr_1fr]">
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Upcoming targets</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="space-y-1 text-sm">
              {upcoming.map((goal) => (
                <li key={goal.id} className="flex justify-between">
                  <span>
                    {goal.periodStart.toISOString().slice(0, 7)} · {METRICS.find((metric) => metric.key === goal.metric)?.label ?? goal.metric}
                  </span>
                  <span className="tabular-nums">{goal.target}</span>
                </li>
              ))}
              {upcoming.length === 0 ? <li className="text-muted-foreground">Nothing scheduled.</li> : null}
            </ul>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Set a goal</CardTitle>
          </CardHeader>
          <CardContent>
            <form action={save} className="space-y-3">
              <div>
                <Label htmlFor="metric">Metric</Label>
                <NativeSelect id="metric" name="metric" defaultValue="MRR">
                  {METRICS.map((metric) => (
                    <option key={metric.key} value={metric.key}>
                      {metric.label}
                    </option>
                  ))}
                </NativeSelect>
              </div>
              <div>
                <Label htmlFor="target">Target</Label>
                <Input id="target" name="target" type="number" min="0" required />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <Label htmlFor="periodStart">From</Label>
                  <Input id="periodStart" name="periodStart" type="date" required />
                </div>
                <div>
                  <Label htmlFor="periodEnd">To</Label>
                  <Input id="periodEnd" name="periodEnd" type="date" required />
                </div>
              </div>
              <Button type="submit" size="sm">
                Save
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    </>
  );
}
