import { PageHeader } from '@/components/layout/app-shell';
import { prisma } from '@/lib/db';
import { requireRole } from '@/lib/session';
import { PlanEditor, type PlanRow } from './plan-editor';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Plans' };

export default async function PlansPage() {
  await requireRole(['SUPER_ADMIN']);

  const [plans, engines] = await Promise.all([
    prisma.plan.findMany({
      orderBy: { sortOrder: 'asc' },
      include: { _count: { select: { workspaces: true } } },
    }),
    prisma.engine.findMany({ orderBy: { sortOrder: 'asc' } }),
  ]);

  const rows: PlanRow[] = plans.map((plan) => ({
    id: plan.id,
    key: plan.key,
    name: plan.name,
    description: plan.description,
    priceUsd: Number(plan.priceUsd),
    priceInr: Number(plan.priceInr),
    interval: plan.interval,
    promptLimit: plan.promptLimit,
    scanFrequency: plan.scanFrequency,
    contentCredits: plan.contentCredits,
    locations: plan.locations,
    engineIds: plan.engineIds,
    stripePriceId: plan.stripePriceId ?? '',
    razorpayPlanId: plan.razorpayPlanId ?? '',
    active: plan.active,
    workspaces: plan._count.workspaces,
  }));

  const engineOptions = engines.map((engine) => ({ id: engine.id, label: engine.displayName }));

  return (
    <>
      <PageHeader
        title="Plans & limits"
        description="Prompts, engines, content credits and locations are read from these rows at run time — nothing is hardcoded."
      />
      <div className="space-y-6">
        {rows.map((plan) => (
          <PlanEditor key={plan.id} plan={plan} engines={engineOptions} />
        ))}
      </div>
    </>
  );
}
