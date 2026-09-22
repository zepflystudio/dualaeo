import { prisma } from '@/lib/db';
import type { BillingInterval, PlanKind } from '@/generated/prisma/enums';
import { featureLabel } from './plan-format';

export { featureLabel, formatMoney, intervalSuffix } from './plan-format';
import type { PlanPriceModel } from '@/generated/prisma/models';

/** The interval a checkout should use for this plan. */
export function intervalFor(
  plan: { kind: PlanKind; annualEnabled: boolean },
  requested?: string | null,
): BillingInterval {
  if (plan.kind !== 'RECURRING') return 'ONCE';
  return requested === 'YEAR' && plan.annualEnabled ? 'YEAR' : 'MONTH';
}

/**
 * The active price for a plan in a currency and interval. Falls back to USD
 * when the plan has no price in the visitor's currency.
 */
export async function resolvePlanPrice(
  planId: string,
  currency: string,
  interval: BillingInterval,
): Promise<PlanPriceModel | null> {
  const prices = await prisma.planPrice.findMany({
    where: { planId, interval, active: true, currency: { in: [currency.toUpperCase(), 'USD'] } },
  });
  return prices.find((price) => price.currency === currency.toUpperCase()) ?? prices.find((price) => price.currency === 'USD') ?? null;
}

/** The pricing-card bullet list for one plan, in admin order. */
export async function planFeatureLabels(planId: string): Promise<string[]> {
  const rows = await prisma.planFeature.findMany({
    where: { planId, feature: { showOnPricing: true } },
    include: { feature: true },
    orderBy: { feature: { sortOrder: 'asc' } },
  });
  return rows
    .map((row) => featureLabel(row.feature, row))
    .filter((label): label is string => label !== null);
}
