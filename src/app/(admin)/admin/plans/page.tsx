import { PageHeader } from '@/components/layout/app-shell';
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
import { prisma } from '@/lib/db';
import { formatMoney } from '@/lib/plans';
import { requireRole } from '@/lib/session';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Plans & features' };

function cell(grant: { enabled: boolean; limitValue: number | null; textValue: string | null } | undefined, kind: string) {
  if (!grant || !grant.enabled) return '—';
  if (kind === 'LIMIT') return grant.limitValue === null ? 'Unlimited' : String(grant.limitValue);
  if (kind === 'TEXT') return grant.textValue ?? '✓';
  return grant.textValue ? `✓ (${grant.textValue})` : '✓';
}

/** Every limit and price the app enforces, straight from PlanFeature and PlanPrice rows. */
export default async function PlansPage() {
  await requireRole(['SUPER_ADMIN']);

  const [plans, features] = await Promise.all([
    prisma.plan.findMany({
      orderBy: { sortOrder: 'asc' },
      include: {
        features: true,
        prices: { orderBy: [{ currency: 'asc' }, { interval: 'asc' }] },
        _count: { select: { subscriptions: { where: { status: { in: ['ACTIVE', 'TRIALING', 'PAST_DUE'] } } } } },
      },
    }),
    prisma.feature.findMany({ orderBy: [{ sortOrder: 'asc' }] }),
  ]);

  return (
    <>
      <PageHeader
        title="Plans & features"
        description="Limits, features and prices are rows in the database; checkout, scans and the pricing page read them at run time."
      />

      <Card className="mb-6">
        <CardHeader>
          <CardTitle>Feature matrix</CardTitle>
          <CardDescription>What each plan includes. Subscribers keep the snapshot they bought until renewal.</CardDescription>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Feature</TableHead>
                {plans.map((plan) => (
                  <TableHead key={plan.id} className="text-center">
                    {plan.name}
                    <span className="text-muted-foreground block text-xs font-normal">
                      {plan._count.subscriptions} live subscribers
                    </span>
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {features.map((feature) => (
                <TableRow key={feature.key}>
                  <TableCell>
                    <span className="font-medium">{feature.name}</span>
                    <span className="text-muted-foreground block text-xs">
                      {feature.key} · {feature.group}
                      {feature.unit ? ` · ${feature.unit}` : ''}
                    </span>
                  </TableCell>
                  {plans.map((plan) => (
                    <TableCell key={plan.id} className="text-center tabular-nums">
                      {cell(
                        plan.features.find((row) => row.featureKey === feature.key),
                        feature.kind,
                      )}
                    </TableCell>
                  ))}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        {plans.map((plan) => (
          <Card key={plan.id}>
            <CardHeader>
              <div className="flex flex-wrap items-center gap-2">
                <CardTitle>{plan.name}</CardTitle>
                <Badge variant="secondary">{plan.kind.toLowerCase().replace('_', '-')}</Badge>
                {plan.isPublic ? null : <Badge variant="outline">hidden</Badge>}
                {plan.active ? null : <Badge variant="destructive">archived</Badge>}
              </div>
              <CardDescription>{plan.tagline || plan.description}</CardDescription>
            </CardHeader>
            <CardContent>
              {plan.prices.length === 0 ? (
                <p className="text-muted-foreground text-sm">No prices.</p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Currency</TableHead>
                      <TableHead>Interval</TableHead>
                      <TableHead className="text-right">Amount</TableHead>
                      <TableHead>Razorpay plan</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {plan.prices.map((price) => (
                      <TableRow key={price.id}>
                        <TableCell>{price.currency}</TableCell>
                        <TableCell>{price.interval.toLowerCase()}</TableCell>
                        <TableCell className="text-right tabular-nums">
                          {formatMoney(Number(price.amount), price.currency)}
                        </TableCell>
                        <TableCell className="text-muted-foreground text-xs">
                          {price.razorpayPlanId ?? (price.interval === 'ONCE' ? 'order' : 'not synced')}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        ))}
      </div>
    </>
  );
}
