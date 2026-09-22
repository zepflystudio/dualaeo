import { prisma } from '../db';
import type { CostKind, SpendCapAction, SpendCapScope } from '@/generated/prisma/enums';

export class SpendCapExceeded extends Error {
  readonly scope: SpendCapScope;
  readonly limitUsd: number;
  readonly spentUsd: number;
  readonly workspaceId: string | null;

  constructor(violation: SpendCapViolation) {
    super(
      `Spend cap ${violation.scope} exceeded: $${violation.spentUsd.toFixed(2)} of $${violation.limitUsd.toFixed(2)}.`,
    );
    this.name = 'SpendCapExceeded';
    this.scope = violation.scope;
    this.limitUsd = violation.limitUsd;
    this.spentUsd = violation.spentUsd;
    this.workspaceId = violation.workspaceId;
  }
}

export type SpendCapViolation = {
  scope: SpendCapScope;
  action: SpendCapAction;
  limitUsd: number;
  spentUsd: number;
  workspaceId: string | null;
};

export type SpendCheckTarget = {
  workspaceId?: string | null;
  kind: CostKind;
};

export function startOfUtcDay(now: Date = new Date()): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

export function startOfUtcMonth(now: Date = new Date()): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
}

async function spentSince(
  since: Date,
  where: { workspaceId?: string; kind?: CostKind } = {},
): Promise<number> {
  const result = await prisma.costLog.aggregate({
    _sum: { costUsd: true },
    where: { createdAt: { gte: since }, ...where },
  });
  return Number(result._sum.costUsd ?? 0);
}

/**
 * Evaluates every cap that applies to this call. Returns the violations in
 * severity order (BLOCK first) rather than throwing, so callers can record an
 * ALERT and still proceed.
 */
export async function evaluateSpendCaps(
  target: SpendCheckTarget,
  now: Date = new Date(),
): Promise<SpendCapViolation[]> {
  const caps = await prisma.spendCap.findMany({
    where: {
      OR: [
        { scope: 'GLOBAL_DAILY' },
        { scope: 'FREE_CHECK_DAILY' },
        { scope: 'TOOLS_DAILY' },
        { scope: 'SEED_SCAN' },
        ...(target.workspaceId
          ? [{ scope: 'WORKSPACE_MONTHLY' as const, workspaceId: target.workspaceId }]
          : []),
      ],
    },
  });

  const violations: SpendCapViolation[] = [];

  for (const cap of caps) {
    const limitUsd = Number(cap.limitUsd);
    let spentUsd: number | null = null;

    if (cap.scope === 'GLOBAL_DAILY' && cap.workspaceId === null) {
      spentUsd = await spentSince(startOfUtcDay(now));
    } else if (cap.scope === 'FREE_CHECK_DAILY' && cap.workspaceId === null) {
      if (target.kind !== 'FREE_CHECK') continue;
      spentUsd = await spentSince(startOfUtcDay(now), { kind: 'FREE_CHECK' });
    } else if (cap.scope === 'TOOLS_DAILY' && cap.workspaceId === null) {
      // The paid free tool (AI Overview checker) has its own daily ceiling.
      if (target.kind !== 'TOOL') continue;
      spentUsd = await spentSince(startOfUtcDay(now), { kind: 'TOOL' });
    } else if (cap.scope === 'SEED_SCAN' && cap.workspaceId === null) {
      // Seed scans for data-gated pages have their own daily ceiling (spec 11.4).
      if (target.kind !== 'SEED') continue;
      spentUsd = await spentSince(startOfUtcDay(now), { kind: 'SEED' });
    } else if (cap.scope === 'WORKSPACE_MONTHLY' && cap.workspaceId) {
      spentUsd = await spentSince(startOfUtcMonth(now), { workspaceId: cap.workspaceId });
    }

    if (spentUsd === null) continue;
    if (spentUsd < limitUsd) continue;

    violations.push({
      scope: cap.scope,
      action: cap.action,
      limitUsd,
      spentUsd,
      workspaceId: cap.workspaceId,
    });
  }

  return violations.sort((a, b) => (a.action === b.action ? 0 : a.action === 'BLOCK' ? -1 : 1));
}

async function notifyAdmins(violation: SpendCapViolation): Promise<void> {
  const admins = await prisma.user.findMany({
    where: { role: 'SUPER_ADMIN' },
    select: { id: true },
  });
  if (admins.length === 0) return;

  await prisma.notification.createMany({
    data: admins.map((admin) => ({
      userId: admin.id,
      type: violation.action === 'BLOCK' ? 'spend_cap.blocked' : 'spend_cap.alert',
      payload: {
        scope: violation.scope,
        limitUsd: violation.limitUsd,
        spentUsd: violation.spentUsd,
        workspaceId: violation.workspaceId,
      },
    })),
  });
}

/**
 * Called before every provider call. Throws `SpendCapExceeded` on a BLOCK cap;
 * an ALERT cap only notifies the admins and lets the call through.
 */
export async function assertWithinSpendCaps(
  target: SpendCheckTarget,
  now: Date = new Date(),
): Promise<SpendCapViolation[]> {
  const violations = await evaluateSpendCaps(target, now);
  if (violations.length === 0) return [];

  for (const violation of violations) {
    await notifyAdmins(violation).catch(() => undefined);
  }

  const blocking = violations.find((violation) => violation.action === 'BLOCK');
  if (blocking) throw new SpendCapExceeded(blocking);

  return violations;
}
