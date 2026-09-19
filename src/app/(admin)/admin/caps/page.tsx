import { PageHeader } from '@/components/layout/app-shell';
import { prisma } from '@/lib/db';
import { startOfUtcDay, startOfUtcMonth } from '@/lib/cost/spend-caps';
import { requireRole } from '@/lib/session';
import { CapsPanel, type CapRow } from './caps-panel';

export const metadata = { title: 'Spend caps' };
export const dynamic = 'force-dynamic';

async function spent(where: Parameters<typeof prisma.costLog.aggregate>[0]['where']) {
  const result = await prisma.costLog.aggregate({ _sum: { costUsd: true }, where });
  return Number(result._sum.costUsd ?? 0);
}

export default async function CapsPage() {
  await requireRole(['SUPER_ADMIN']);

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
      <CapsPanel caps={rows} workspaces={workspaces} />
    </>
  );
}
