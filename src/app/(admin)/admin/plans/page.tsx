import { PageHeader } from '@/components/layout/app-shell';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { prisma } from '@/lib/db';
import { requireRole } from '@/lib/session';
import { AddFeatureForm } from './add-feature';
import { FeatureMatrix, type MatrixCell, type MatrixFeature, type MatrixPlan } from './feature-matrix';
import { PlanFields, PlanOrder, PriceTable, type EditorPlan } from './plan-editor';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Plans & features' };

const LIVE = ['ACTIVE', 'TRIALING', 'PAST_DUE'] as const;

/** Plans, prices and the feature matrix: the only place limits and prices change (spec 13.4). */
export default async function PlansPage() {
  await requireRole(['SUPER_ADMIN']);

  const [plans, features, liveSubs] = await Promise.all([
    prisma.plan.findMany({
      orderBy: { sortOrder: 'asc' },
      include: { features: true, prices: { orderBy: [{ currency: 'asc' }, { interval: 'asc' }] } },
    }),
    prisma.feature.findMany({ orderBy: { sortOrder: 'asc' } }),
    prisma.subscription.findMany({
      where: { status: { in: [...LIVE] } },
      select: { planId: true, currency: true, interval: true, provider: true, providerPlanId: true },
    }),
  ]);

  const editorPlans: EditorPlan[] = plans.map((plan) => ({
    id: plan.id,
    key: plan.key,
    name: plan.name,
    tagline: plan.tagline,
    description: plan.description,
    badge: plan.badge ?? '',
    kind: plan.kind,
    group: plan.group,
    ctaLabel: plan.ctaLabel,
    trialDays: plan.trialDays,
    isPublic: plan.isPublic,
    selfServe: plan.selfServe,
    bookCall: plan.bookCall,
    annualEnabled: plan.annualEnabled,
    active: plan.active,
    subscribers: liveSubs.filter((sub) => sub.planId === plan.id).length,
    prices: plan.prices.map((price) => ({
      id: price.id,
      currency: price.currency,
      interval: price.interval,
      amount: Number(price.amount),
      billingMode: price.billingMode,
      active: price.active,
      razorpayPlanId: price.razorpayPlanId,
      // Subscribers still paying an older Razorpay plan for this price (grandfathered).
      grandfathered: price.razorpayPlanId
        ? liveSubs.filter(
            (sub) =>
              sub.planId === plan.id &&
              sub.provider === 'RAZORPAY' &&
              sub.currency.toUpperCase() === price.currency &&
              sub.interval === price.interval &&
              sub.providerPlanId !== price.razorpayPlanId,
          ).length
        : 0,
    })),
  }));

  const matrixPlans: MatrixPlan[] = plans
    .filter((plan) => plan.active)
    .map((plan) => {
      const usd = plan.prices.find((price) => price.currency === 'USD' && price.interval === (plan.kind === 'ONE_TIME' ? 'ONCE' : 'MONTH'));
      return {
        id: plan.id,
        key: plan.key,
        name: plan.name,
        subscribers: liveSubs.filter((sub) => sub.planId === plan.id).length,
        card: {
          key: plan.key,
          name: plan.name,
          tagline: plan.tagline,
          description: plan.description,
          badge: plan.badge,
          kind: plan.kind,
          group: plan.group,
          ctaLabel: plan.ctaLabel,
          selfServe: plan.selfServe,
          bookCall: plan.bookCall,
          annualEnabled: plan.annualEnabled,
          price: usd ? { amount: Number(usd.amount), currency: 'USD', interval: usd.interval } : null,
          perMonth: null,
        },
      };
    });

  const matrixFeatures: MatrixFeature[] = features.map((feature) => ({
    key: feature.key,
    name: feature.name,
    kind: feature.kind,
    unit: feature.unit,
    group: feature.group,
    showOnPricing: feature.showOnPricing,
  }));

  const cells: Record<string, MatrixCell> = {};
  for (const plan of plans) {
    for (const row of plan.features) {
      cells[`${plan.id}:${row.featureKey}`] = {
        enabled: row.enabled,
        limitValue: row.limitValue,
        textValue: row.textValue,
        highlight: row.highlight,
      };
    }
  }

  return (
    <>
      <PageHeader
        title="Plans & features"
        description="Limits, features and prices live here. Checkout, scans, entitlements and the pricing page read them at run time."
      />

      <Card className="mb-6">
        <CardHeader>
          <CardTitle>Feature matrix</CardTitle>
          <CardDescription>
            What each plan includes. Subscribers keep the snapshot they bought until renewal unless you apply a change now.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <FeatureMatrix plans={matrixPlans} features={matrixFeatures} initial={cells} />
        </CardContent>
      </Card>

      <div className="mb-6 grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Order</CardTitle>
            <CardDescription>The order plans appear in on the pricing page and in billing.</CardDescription>
          </CardHeader>
          <CardContent>
            <PlanOrder plans={plans.map((plan) => ({ id: plan.id, name: plan.name }))} />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Add a feature</CardTitle>
          </CardHeader>
          <CardContent>
            <AddFeatureForm />
          </CardContent>
        </Card>
      </div>

      <div className="space-y-6">
        {editorPlans.map((plan) => (
          <Card key={plan.id}>
            <CardHeader>
              <div className="flex flex-wrap items-center gap-2">
                <CardTitle>{plan.name}</CardTitle>
                <Badge variant="secondary">{plan.kind.toLowerCase().replace('_', '-')}</Badge>
                {plan.isPublic ? null : <Badge variant="outline">hidden</Badge>}
                {plan.active ? null : <Badge variant="destructive">archived</Badge>}
              </div>
            </CardHeader>
            <CardContent className="space-y-6">
              {plan.kind === 'FREE' ? (
                <p className="text-muted-foreground text-sm">
                  The free check&apos;s limits are its features in the matrix above; it has no prices.
                </p>
              ) : (
                <>
                  <PlanFields plan={plan} />
                  <PriceTable plan={plan} />
                </>
              )}
            </CardContent>
          </Card>
        ))}
        <Card>
          <CardHeader>
            <CardTitle>New plan</CardTitle>
          </CardHeader>
          <CardContent>
            <PlanFields plan={null} />
          </CardContent>
        </Card>
      </div>
    </>
  );
}
