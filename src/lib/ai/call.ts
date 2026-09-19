import { prisma } from '../db';
import { isAiMock } from '../env';
import { computeCost, getModelPricing, roundUsd, ZERO_PRICING, type Usage } from '../cost/pricing';
import { assertWithinSpendCaps, type SpendCapViolation } from '../cost/spend-caps';
import { getProviderConfig, type ProviderConfig } from '../settings';
import { readCache, writeCache } from './cache';
import type { CostKind } from '@/generated/prisma/enums';

export class ProviderNotConfigured extends Error {
  constructor(provider: string) {
    super(`Provider "${provider}" is not configured. Add its keys in /admin/integrations.`);
    this.name = 'ProviderNotConfigured';
  }
}

/** What an engine adapter hands back from one provider round-trip. */
export type ProviderResponse<T> = {
  payload: T;
  usage?: Partial<Usage>;
};

export type CallAttribution = {
  workspaceId?: string | null;
  leadId?: string | null;
  userId?: string | null;
  jobId?: string;
};

export type CallAiOptions<T> = {
  provider: string;
  model: string;
  kind: CostKind;
  attribution?: CallAttribution;
  /** Omit to skip caching entirely. */
  cacheKey?: string;
  cacheTtlSeconds?: number;
  /** Real provider round-trip. Never called when AI_MOCK=1. */
  execute: (config: ProviderConfig) => Promise<ProviderResponse<T>>;
  /** Deterministic fixture used when AI_MOCK=1. */
  mock: () => ProviderResponse<T> | Promise<ProviderResponse<T>>;
  /** Fields that must be present in the provider config before calling out. */
  requiredFields?: string[];
};

export type CallAiResult<T> = {
  payload: T;
  usage: Usage;
  costUsd: number;
  cached: boolean;
  mocked: boolean;
  cacheKey: string | null;
  violations: SpendCapViolation[];
};

function normalizeUsage(usage: Partial<Usage> | undefined): Usage {
  return {
    inputTokens: Math.max(0, Math.round(usage?.inputTokens ?? 0)),
    outputTokens: Math.max(0, Math.round(usage?.outputTokens ?? 0)),
    requests: Math.max(0, Math.round(usage?.requests ?? 1)),
  };
}

/**
 * The single door every AI / paid provider call goes through.
 *
 * 1. cache lookup 2. spend caps 3. call (or mock) 4. price from `ModelPrice`
 * 5. `CostLog` row with workspace / lead / user / job attribution.
 *
 * Nothing else in the codebase may call a provider directly.
 */
export async function callAi<T>(options: CallAiOptions<T>): Promise<CallAiResult<T>> {
  const attribution = options.attribution ?? {};

  if (options.cacheKey) {
    const hit = await readCache<T>(options.cacheKey);
    if (hit) {
      await recordCost({
        attribution,
        provider: options.provider,
        model: options.model,
        kind: options.kind,
        usage: { inputTokens: 0, outputTokens: 0, requests: 0 },
        costUsd: 0,
        cached: true,
      });
      return {
        payload: hit.payload,
        usage: { inputTokens: 0, outputTokens: 0, requests: 0 },
        costUsd: 0,
        cached: true,
        mocked: false,
        cacheKey: options.cacheKey,
        violations: [],
      };
    }
  }

  const violations = await assertWithinSpendCaps({
    workspaceId: attribution.workspaceId ?? null,
    kind: options.kind,
  });

  const mocked = isAiMock();
  let response: ProviderResponse<T>;

  if (mocked) {
    response = await options.mock();
  } else {
    const config = await getProviderConfig(options.provider);
    for (const field of options.requiredFields ?? []) {
      if (!config[field]) throw new ProviderNotConfigured(options.provider);
    }
    response = await options.execute(config);
  }

  const usage = normalizeUsage(response.usage);
  const pricing = (await getModelPricing(options.provider, options.model)) ?? ZERO_PRICING;
  // Mock runs are metered too, so cost dashboards are exercised in dev.
  const costUsd = computeCost(pricing, usage);

  await recordCost({
    attribution,
    provider: options.provider,
    model: options.model,
    kind: options.kind,
    usage,
    costUsd,
    cached: false,
  });

  if (options.cacheKey) {
    await writeCache({
      cacheKey: options.cacheKey,
      provider: options.provider,
      model: options.model,
      payload: response.payload,
      inputTokens: usage.inputTokens,
      outputTokens: usage.outputTokens,
      costUsd,
      ttlSeconds: options.cacheTtlSeconds ?? 7 * 24 * 60 * 60,
    }).catch(() => undefined);
  }

  return {
    payload: response.payload,
    usage,
    costUsd,
    cached: false,
    mocked,
    cacheKey: options.cacheKey ?? null,
    violations,
  };
}

async function recordCost(input: {
  attribution: CallAttribution;
  provider: string;
  model: string;
  kind: CostKind;
  usage: Usage;
  costUsd: number;
  cached: boolean;
}): Promise<void> {
  await prisma.costLog.create({
    data: {
      workspaceId: input.attribution.workspaceId ?? null,
      leadId: input.attribution.leadId ?? null,
      userId: input.attribution.userId ?? null,
      jobId: input.attribution.jobId ?? '',
      provider: input.provider,
      model: input.model,
      inputTokens: input.usage.inputTokens,
      outputTokens: input.usage.outputTokens,
      requests: input.usage.requests,
      costUsd: roundUsd(input.costUsd),
      kind: input.kind,
      cached: input.cached,
    },
  });
}
