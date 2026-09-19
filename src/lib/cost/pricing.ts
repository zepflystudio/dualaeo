import { prisma } from '../db';

export type Usage = {
  inputTokens: number;
  outputTokens: number;
  requests: number;
};

export type Pricing = {
  inputPer1M: number;
  outputPer1M: number;
  perRequest: number;
  per1kRequests: number;
};

export const ZERO_PRICING: Pricing = {
  inputPer1M: 0,
  outputPer1M: 0,
  perRequest: 0,
  per1kRequests: 0,
};

/** CostLog stores 6 decimals — round once, here, so sums always reconcile. */
export function roundUsd(value: number): number {
  return Math.round((value + Number.EPSILON) * 1e6) / 1e6;
}

/**
 * Cost of one provider call. Token prices are per million, `perRequest` is a
 * flat fee per call and `per1kRequests` is the DataForSEO style bulk rate;
 * a model may use any combination of them.
 */
export function computeCost(pricing: Pricing, usage: Usage): number {
  const input = (usage.inputTokens / 1_000_000) * pricing.inputPer1M;
  const output = (usage.outputTokens / 1_000_000) * pricing.outputPer1M;
  const perCall = usage.requests * pricing.perRequest;
  const bulk = (usage.requests / 1_000) * pricing.per1kRequests;
  return roundUsd(input + output + perCall + bulk);
}

type CacheEntry = { pricing: Pricing | null; expiresAt: number };

const CACHE_TTL_MS = 60_000;
const cache = new Map<string, CacheEntry>();

export function clearPricingCache(): void {
  cache.clear();
}

/**
 * The `ModelPrice` row in force at `at`. Prices are always data — a missing row
 * means the call is metered at zero and surfaced in the admin prices page, it
 * never falls back to a hardcoded number.
 */
export async function getModelPricing(
  provider: string,
  model: string,
  at: Date = new Date(),
): Promise<Pricing | null> {
  const key = `${provider}::${model}`;
  const cached = cache.get(key);
  if (cached && cached.expiresAt > Date.now()) return cached.pricing;

  const row = await prisma.modelPrice.findFirst({
    where: {
      provider,
      model,
      effectiveFrom: { lte: at },
      OR: [{ effectiveTo: null }, { effectiveTo: { gt: at } }],
    },
    orderBy: { effectiveFrom: 'desc' },
  });

  const pricing: Pricing | null = row
    ? {
        inputPer1M: Number(row.inputPer1M),
        outputPer1M: Number(row.outputPer1M),
        perRequest: Number(row.perRequest),
        per1kRequests: Number(row.per1kRequests),
      }
    : null;

  cache.set(key, { pricing, expiresAt: Date.now() + CACHE_TTL_MS });
  return pricing;
}

export function formatUsd(value: number, fractionDigits = 2): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits,
  }).format(value);
}
