import { PageHeader } from '@/components/layout/app-shell';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { prisma } from '@/lib/db';
import { startOfUtcDay, startOfUtcMonth } from '@/lib/cost/spend-caps';
import { formatUsd } from '@/lib/cost/pricing';
import { getFreeCheckSettings } from '@/lib/free-check/settings';
import { requireRole } from '@/lib/session';
import { CapsPanel, type CapRow } from './caps-panel';
import { saveFreeCheckSettingsAction } from './free-check-actions';

/** Real average cost per free check and the shared-cache hit rate, last 30 days. */
async function freeCheckStats() {
  const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
  const [runs, results, cached] = await Promise.all([
    prisma.scanRun.aggregate({
      _avg: { costUsd: true },
      _count: { _all: true },
      where: { kind: 'FREE', status: { in: ['COMPLETED', 'PARTIAL'] }, createdAt: { gte: since } },
    }),
    prisma.scanResult.count({ where: { scanRun: { kind: 'FREE' }, createdAt: { gte: since } } }),
    prisma.scanResult.count({ where: { scanRun: { kind: 'FREE' }, createdAt: { gte: since }, cached: true } }),
  ]);
  return {
    checks: runs._count._all,
    averageUsd: Number(runs._avg.costUsd ?? 0),
    hitRate: results ? Math.round((cached / results) * 100) : 0,
  };
}

export const metadata = { title: 'Spend caps' };
export const dynamic = 'force-dynamic';

async function spent(where: Parameters<typeof prisma.costLog.aggregate>[0]['where']) {
  const result = await prisma.costLog.aggregate({ _sum: { costUsd: true }, where });
  return Number(result._sum.costUsd ?? 0);
}

export default async function CapsPage({ searchParams }: { searchParams: Promise<{ notice?: string }> }) {
  await requireRole(['SUPER_ADMIN']);
  const { notice } = await searchParams;
  const [freeSettings, stats] = await Promise.all([getFreeCheckSettings(), freeCheckStats()]);

  const [caps, workspaces] = await Promise.all([
    prisma.spendCap.findMany({
      include: { workspace: { select: { name: true } } },
      orderBy: [{ scope: 'asc' }, { createdAt: 'asc' }],
    }),
    prisma.workspace.findMany({ select: { id: true, name: true }, orderBy: { name: 'asc' } }),
  ]);

  const dayStart = startOfUtcDay();
  const monthStart = startOfUtcMonth();

  const rows: CapRow[] = await Promise.all(
    caps.map(async (cap) => {
      let spentUsd = 0;
      if (cap.scope === 'GLOBAL_DAILY') {
        spentUsd = await spent({ createdAt: { gte: dayStart } });
      } else if (cap.scope === 'FREE_CHECK_DAILY') {
        spentUsd = await spent({ createdAt: { gte: dayStart }, kind: 'FREE_CHECK' });
      } else if (cap.scope === 'TOOLS_DAILY') {
        spentUsd = await spent({ createdAt: { gte: dayStart }, kind: 'TOOL' });
      } else if (cap.scope === 'SEED_SCAN') {
        spentUsd = await spent({ createdAt: { gte: dayStart }, kind: 'SEED' });
      } else if (cap.workspaceId) {
        spentUsd = await spent({
          createdAt: { gte: monthStart },
          workspaceId: cap.workspaceId,
        });
      }
      return {
        id: cap.id,
        scope: cap.scope,
        workspaceId: cap.workspaceId,
        workspaceName: cap.workspace?.name ?? null,
        limitUsd: Number(cap.limitUsd),
        action: cap.action,
        spentUsd,
      };
    }),
  );

  return (
    <>
      <PageHeader
        title="Spend caps"
        description="Checked before every provider call. Spend is measured in UTC days and calendar months."
      />
      {notice ? <p className="mb-6 rounded-lg border p-3 text-sm">{notice}</p> : null}
      <CapsPanel caps={rows} workspaces={workspaces} />

      <Card className="mt-6">
        <CardHeader>
          <CardTitle>Free check</CardTitle>
          <CardDescription>
            Last 30 days: {stats.checks} checks, average {formatUsd(stats.averageUsd)} each (target $0.04 fresh, $0.015 once the
            cache is warm), shared-cache hit rate {stats.hitRate}%.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form action={saveFreeCheckSettingsAction} className="grid gap-4 sm:grid-cols-4">
            <label className="flex items-center gap-2 text-sm sm:col-span-4">
              <input type="checkbox" name="enabled" defaultChecked={freeSettings.enabled} className="accent-primary" />
              Free check on (untick to switch it off instantly)
            </label>
            <div>
              <Label htmlFor="fc-prompts" className="mb-1">Questions per check</Label>
              <Input id="fc-prompts" name="promptCount" type="number" min={1} max={10} defaultValue={freeSettings.promptCount} />
            </div>
            <div>
              <Label htmlFor="fc-ttl" className="mb-1">Shared cache (days)</Label>
              <Input id="fc-ttl" name="cacheTtlDays" type="number" min={1} max={60} defaultValue={freeSettings.cacheTtlDays} />
            </div>
            <div className="sm:col-span-2">
              <Label htmlFor="fc-engines" className="mb-1">Engines, in order (engine keys)</Label>
              <Input id="fc-engines" name="engines" defaultValue={freeSettings.engines.join(', ')} />
            </div>
            <div className="sm:col-span-4">
              <Button type="submit" size="sm">Save free-check settings</Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </>
  );
}
