import { randomUUID } from 'node:crypto';
import { cache } from 'react';
import { prisma } from '@/lib/db';
import type { FeatureKind } from '@/generated/prisma/enums';

/**
 * The single answer to "may this workspace do X, and how much of it?".
 * Every paid feature is checked here on the server; UI gating is a courtesy.
 *
 * Resolution: subscription snapshot (what they bought) → else the plan's live
 * PlanFeature rows → else the free plan; then unexpired WorkspaceOverrides
 * replace individual features.
 */

export type FeatureGrant = {
  enabled: boolean;
  /** null = unlimited (LIMIT features). */
  limit: number | null;
  text: string | null;
};

export type ResolvedFeature = FeatureGrant & {
  key: string;
  kind: FeatureKind;
  metered: boolean;
  source: 'plan' | 'snapshot' | 'override' | 'none';
};

export type EntitlementSnapshot = {
  planKey: string;
  capturedAt: string;
  features: Record<string, FeatureGrant>;
};

export type Entitlements = {
  workspaceId: string;
  planKey: string | null;
  /** Usage period for metered features. */
  period: string;
  features: Record<string, ResolvedFeature>;
};

export class EntitlementError extends Error {
  constructor(
    message: string,
    readonly featureKey: string,
  ) {
    super(message);
    this.name = 'EntitlementError';
  }
}

export class FeatureNotIncluded extends EntitlementError {
  constructor(featureKey: string) {
    super(`Your plan does not include ${featureKey}.`, featureKey);
    this.name = 'FeatureNotIncluded';
  }
}

export class LimitReached extends EntitlementError {
  constructor(
    featureKey: string,
    readonly limit: number,
    readonly used: number,
  ) {
    super(`Plan limit reached for ${featureKey} (${used}/${limit}).`, featureKey);
    this.name = 'LimitReached';
  }
}

const LIVE_SUBSCRIPTION = ['ACTIVE', 'TRIALING', 'PAST_DUE'] as const;
const FREE_PLAN_KEY = 'free';

/** Calendar month (UTC) unless the subscription has a billing period. */
export function periodKey(periodStart?: Date | null, now: Date = new Date()): string {
  if (periodStart) return periodStart.toISOString().slice(0, 10);
  return now.toISOString().slice(0, 7);
}

function grantFrom(row: { enabled: boolean; limitValue: number | null; textValue: string | null }): FeatureGrant {
  return { enabled: row.enabled, limit: row.limitValue, text: row.textValue };
}

/** Feature grants a plan gives today — also what gets frozen into a snapshot. */
export async function planGrants(planIdOrKey: { id: string } | { key: string }): Promise<{
  planKey: string;
  grants: Record<string, FeatureGrant>;
} | null> {
  const plan = await prisma.plan.findUnique({
    where: 'id' in planIdOrKey ? { id: planIdOrKey.id } : { key: planIdOrKey.key },
    include: { features: true },
  });
  if (!plan) return null;
  return {
    planKey: plan.key,
    grants: Object.fromEntries(plan.features.map((row) => [row.featureKey, grantFrom(row)])),
  };
}

export async function snapshotForPlan(planId: string, now: Date = new Date()): Promise<EntitlementSnapshot> {
  const resolved = await planGrants({ id: planId });
  if (!resolved) throw new Error(`Plan ${planId} not found.`);
  return { planKey: resolved.planKey, capturedAt: now.toISOString(), features: resolved.grants };
}

function readSnapshot(value: unknown): EntitlementSnapshot | null {
  if (!value || typeof value !== 'object') return null;
  const record = value as Partial<EntitlementSnapshot>;
  if (typeof record.planKey !== 'string' || !record.features || typeof record.features !== 'object') {
    return null;
  }
  return record as EntitlementSnapshot;
}

async function loadEntitlements(workspaceId: string, now: Date = new Date()): Promise<Entitlements> {
  const [workspace, catalog] = await Promise.all([
    prisma.workspace.findUnique({
      where: { id: workspaceId },
      select: {
        status: true,
        planId: true,
        subscriptions: {
          where: { status: { in: [...LIVE_SUBSCRIPTION] } },
          orderBy: { createdAt: 'desc' },
          take: 1,
          select: { entitlementSnapshot: true, periodStart: true, planId: true },
        },
        overrides: {
          where: { OR: [{ expiresAt: null }, { expiresAt: { gt: now } }] },
        },
      },
    }),
    prisma.feature.findMany({ select: { key: true, kind: true, metered: true } }),
  ]);
  if (!workspace) throw new Error(`Workspace ${workspaceId} not found.`);

  const subscription = workspace.subscriptions[0];
  const snapshot = readSnapshot(subscription?.entitlementSnapshot);

  let planKey: string | null = null;
  let grants: Record<string, FeatureGrant> = {};
  let source: ResolvedFeature['source'] = 'plan';

  if (workspace.status === 'CANCELLED') {
    const free = await planGrants({ key: FREE_PLAN_KEY });
    planKey = free?.planKey ?? null;
    grants = free?.grants ?? {};
  } else if (snapshot) {
    planKey = snapshot.planKey;
    grants = snapshot.features;
    source = 'snapshot';
  } else {
    const planId = subscription?.planId ?? workspace.planId;
    const resolved = planId ? await planGrants({ id: planId }) : await planGrants({ key: FREE_PLAN_KEY });
    planKey = resolved?.planKey ?? null;
    grants = resolved?.grants ?? {};
  }

  const overrides = new Map(workspace.overrides.map((row) => [row.featureKey, row]));
  const features: Record<string, ResolvedFeature> = {};
  for (const feature of catalog) {
    const override = overrides.get(feature.key);
    const grant = override ? grantFrom(override) : grants[feature.key];
    features[feature.key] = {
      key: feature.key,
      kind: feature.kind,
      metered: feature.metered,
      enabled: grant?.enabled ?? false,
      limit: grant ? grant.limit : 0,
      text: grant?.text ?? null,
      source: override ? 'override' : grant ? source : 'none',
    };
  }

  return { workspaceId, planKey, period: periodKey(subscription?.periodStart, now), features };
}

/** Cached per request inside React Server Components; fresh everywhere else (jobs, tests). */
export const getEntitlements = cache((workspaceId: string) => loadEntitlements(workspaceId));

function featureOf(entitlements: Entitlements, key: string): ResolvedFeature {
  return (
    entitlements.features[key] ?? {
      key,
      kind: 'BOOLEAN',
      metered: false,
      enabled: false,
      limit: 0,
      text: null,
      source: 'none',
    }
  );
}

/** Pure check on already-loaded entitlements (used by UI and by `can`). */
export function allows(entitlements: Entitlements, key: string): boolean {
  const feature = featureOf(entitlements, key);
  if (!feature.enabled) return false;
  if (feature.kind === 'LIMIT') return feature.limit === null || feature.limit > 0;
  return true;
}

/** null = unlimited; 0 = not included. */
export function limitOf(entitlements: Entitlements, key: string): number | null {
  const feature = featureOf(entitlements, key);
  if (!feature.enabled) return 0;
  return feature.limit;
}

export function textOf(entitlements: Entitlements, key: string): string | null {
  const feature = featureOf(entitlements, key);
  return feature.enabled ? feature.text : null;
}

export async function can(workspaceId: string, key: string): Promise<boolean> {
  return allows(await getEntitlements(workspaceId), key);
}

export async function limit(workspaceId: string, key: string): Promise<number | null> {
  return limitOf(await getEntitlements(workspaceId), key);
}

export async function text(workspaceId: string, key: string): Promise<string | null> {
  return textOf(await getEntitlements(workspaceId), key);
}

/** Throws FeatureNotIncluded — the one-liner for gated server actions and routes. */
export async function assertCan(workspaceId: string, key: string): Promise<void> {
  if (!(await can(workspaceId, key))) throw new FeatureNotIncluded(key);
}

/** How much of a feature is used this period. */
export async function usage(workspaceId: string, key: string): Promise<number> {
  const entitlements = await loadEntitlements(workspaceId);
  const row = await prisma.usageCounter.findUnique({
    where: {
      workspaceId_featureKey_period: { workspaceId, featureKey: key, period: entitlements.period },
    },
    select: { used: true },
  });
  return row?.used ?? 0;
}

/**
 * Atomically uses `n` units of a LIMIT feature for this period. One SQL
 * statement, so two concurrent jobs can never overshoot the limit.
 * Unlimited features are still counted (the Delivery Monitor reads them).
 */
export async function consume(
  workspaceId: string,
  key: string,
  n = 1,
): Promise<{ used: number; limit: number | null; period: string }> {
  // Always fresh: a cached read could let a request overshoot after an upgrade or override.
  const entitlements = await loadEntitlements(workspaceId);
  const feature = featureOf(entitlements, key);
  if (!feature.enabled) throw new FeatureNotIncluded(key);

  const cap = feature.kind === 'LIMIT' ? feature.limit : null;
  const period = entitlements.period;
  if (cap !== null && n > cap) throw new LimitReached(key, cap, 0);

  const rows = await prisma.$queryRaw<{ used: number }[]>`
    INSERT INTO "UsageCounter" ("id", "workspaceId", "featureKey", "period", "used", "createdAt", "updatedAt")
    VALUES (${`uc_${randomUUID()}`}, ${workspaceId}, ${key}, ${period}, ${n}, NOW(), NOW())
    ON CONFLICT ("workspaceId", "featureKey", "period") DO UPDATE
      SET "used" = "UsageCounter"."used" + ${n}, "updatedAt" = NOW()
      WHERE ${cap}::int IS NULL OR "UsageCounter"."used" + ${n} <= ${cap}::int
    RETURNING "used"
  `;

  if (rows.length === 0) {
    const used = await usage(workspaceId, key);
    throw new LimitReached(key, cap ?? 0, used);
  }
  return { used: Number(rows[0].used), limit: cap, period };
}

/** Gives units back, e.g. when the work they paid for failed. Never goes below zero. */
export async function release(workspaceId: string, key: string, n = 1): Promise<void> {
  const entitlements = await loadEntitlements(workspaceId);
  await prisma.$executeRaw`
    UPDATE "UsageCounter" SET "used" = GREATEST(0, "used" - ${n}), "updatedAt" = NOW()
    WHERE "workspaceId" = ${workspaceId} AND "featureKey" = ${key} AND "period" = ${entitlements.period}
  `;
}
