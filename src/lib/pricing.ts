import { unstable_cache } from 'next/cache';
import { prisma } from '@/lib/db';
import { featureLabel } from '@/lib/plans';
import type { BillingInterval, PlanGroup, PlanKind } from '@/generated/prisma/enums';

/** Revalidated on every admin save (spec 13.4). */
export const PRICING_TAG = 'pricing';

export type PricingCard = {
  key: string;
  name: string;
  tagline: string;
  description: string;
  badge: string | null;
  kind: PlanKind;
  group: PlanGroup;
  ctaLabel: string;
  selfServe: boolean;
  bookCall: boolean;
  annualEnabled: boolean;
  /** Null when the plan has no price in this currency or USD. */
  price: { amount: number; currency: string; interval: BillingInterval } | null;
  /** For yearly prices, the monthly equivalent to show next to it. */
  perMonth: number | null;
  features: { label: string; highlight: boolean; group: string }[];
};

export type PricingInput = {
  currency: string;
  interval: 'MONTH' | 'YEAR';
  /** Admin preview can include hidden plans. */
  includeHidden?: boolean;
};

/** Public plans with prices in the visitor's currency (USD fallback) and pricing-page features. */
export async function loadPricing(input: PricingInput): Promise<PricingCard[]> {
  const currency = input.currency.toUpperCase();
  const plans = await prisma.plan.findMany({
    where: { active: true, kind: { not: 'FREE' }, ...(input.includeHidden ? {} : { isPublic: true }) },
    orderBy: { sortOrder: 'asc' },
    include: {
      prices: { where: { active: true, currency: { in: [currency, 'USD'] } } },
      features: { include: { feature: true } },
    },
  });

  return plans.map((plan) => {
    const wanted: BillingInterval =
      plan.kind === 'ONE_TIME' ? 'ONCE' : input.interval === 'YEAR' && plan.annualEnabled ? 'YEAR' : 'MONTH';
    const price =
      plan.prices.find((row) => row.interval === wanted && row.currency === currency) ??
      plan.prices.find((row) => row.interval === wanted && row.currency === 'USD') ??
      null;

    const features = plan.features
      .filter((row) => row.feature.showOnPricing)
      .sort((a, b) => a.feature.sortOrder - b.feature.sortOrder)
      .map((row) => ({ label: featureLabel(row.feature, row), highlight: row.highlight, group: row.feature.group }))
      .filter((row): row is { label: string; highlight: boolean; group: string } => row.label !== null);

    const amount = price ? Number(price.amount) : null;
    return {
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
      price: price && amount !== null ? { amount, currency: price.currency, interval: price.interval } : null,
      perMonth: price?.interval === 'YEAR' && amount !== null ? Math.round((amount / 12) * 100) / 100 : null,
      features,
    };
  });
}

/** The plan × feature grid for the comparison table, same data as the cards. */
export async function loadComparison(): Promise<{
  plans: { key: string; name: string }[];
  rows: { feature: string; cells: string[] }[];
}> {
  const [plans, features] = await Promise.all([
    prisma.plan.findMany({
      where: { active: true, isPublic: true, kind: { not: 'FREE' } },
      orderBy: { sortOrder: 'asc' },
      include: { features: true },
    }),
    prisma.feature.findMany({ where: { showOnPricing: true }, orderBy: { sortOrder: 'asc' } }),
  ]);
  return {
    plans: plans.map((plan) => ({ key: plan.key, name: plan.name })),
    rows: features.map((feature) => ({
      feature: feature.unit === 'per month' ? `${feature.name} / month` : feature.name,
      cells: plans.map((plan) => {
        const grant = plan.features.find((row) => row.featureKey === feature.key);
        if (!grant?.enabled) return '—';
        if (feature.kind === 'LIMIT') return grant.limitValue === null ? 'Unlimited' : String(grant.limitValue);
        if (feature.kind === 'TEXT') return grant.textValue ?? 'Yes';
        return grant.textValue ? `Yes (${grant.textValue})` : 'Yes';
      }),
    })),
  };
}

export const getPricing = (input: PricingInput) =>
  unstable_cache(() => loadPricing(input), ['pricing', input.currency, input.interval, String(Boolean(input.includeHidden))], {
    tags: [PRICING_TAG],
    revalidate: 3600,
  })();

export const getComparison = () =>
  unstable_cache(loadComparison, ['pricing-comparison'], { tags: [PRICING_TAG], revalidate: 3600 })();
