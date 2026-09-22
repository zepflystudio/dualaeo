import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { disconnectPrisma, prisma } from '@/lib/db';
import {
  can,
  consume,
  FeatureNotIncluded,
  getEntitlements,
  limit,
  LimitReached,
  periodKey,
  snapshotForPlan,
  text,
  usage,
} from '@/lib/entitlements';
import { FEATURES, PLANS } from '../../prisma/catalog';
import { describeDb, uniqueSuffix } from '../helpers/db';

const suffix = uniqueSuffix();
const created: string[] = [];

/** One workspace per seeded plan, on that plan with no subscription. */
async function workspaceOn(planKey: string): Promise<string> {
  const plan = await prisma.plan.findUniqueOrThrow({ where: { key: planKey } });
  const workspace = await prisma.workspace.create({
    data: {
      name: `Ent ${planKey} ${suffix}`,
      domain: `ent-${planKey}-${suffix}.test.local`,
      planId: plan.id,
      status: 'ACTIVE',
    },
  });
  created.push(workspace.id);
  return workspace.id;
}

describe('periodKey', () => {
  it('uses the billing period start when there is one, else the UTC month', () => {
    expect(periodKey(new Date('2026-03-14T10:00:00Z'))).toBe('2026-03-14');
    expect(periodKey(null, new Date('2026-09-22T23:59:00Z'))).toBe('2026-09');
  });
});

describeDb('entitlements matrix (seeded plans × features)', () => {
  const workspaces = new Map<string, string>();

  beforeAll(async () => {
    for (const plan of PLANS) workspaces.set(plan.key, await workspaceOn(plan.key));
  });

  afterAll(async () => {
    await prisma.workspace.deleteMany({ where: { id: { in: created } } });
    await disconnectPrisma();
  });

  // The seed resets the catalogue outside production, so the DB matches the spec table.
  for (const plan of PLANS) {
    for (const feature of FEATURES) {
      it(`${plan.key} · ${feature.key}`, async () => {
        const workspaceId = workspaces.get(plan.key)!;
        const cell = plan.features[feature.key];
        const included = cell !== undefined && cell !== false;

        if (feature.kind === 'LIMIT') {
          const expected = !included ? 0 : cell === null ? null : (cell as number);
          expect(await limit(workspaceId, feature.key)).toBe(expected);
          expect(await can(workspaceId, feature.key)).toBe(expected === null || (expected ?? 0) > 0);
        } else if (feature.kind === 'TEXT') {
          expect(await text(workspaceId, feature.key)).toBe(included ? (cell as string) : null);
          expect(await can(workspaceId, feature.key)).toBe(included);
        } else {
          expect(await can(workspaceId, feature.key)).toBe(included);
        }
      });
    }
  }

  it('matches the spec table for a few headline cells', async () => {
    expect(await limit(workspaces.get('starter')!, 'tracked_prompts')).toBe(25);
    expect(await limit(workspaces.get('pro')!, 'engines')).toBe(5);
    expect(await limit(workspaces.get('growth')!, 'ai_fix_drafts')).toBeNull();
    expect(await can(workspaces.get('starter')!, 'wordpress_publish')).toBe(false);
    expect(await can(workspaces.get('audit')!, 'audit_report_pdf')).toBe(true);
    expect(await limit(workspaces.get('dominate')!, 'offsite_tasks')).toBe(10);
    expect(await text(workspaces.get('audit')!, 'scan_frequency')).toBe('One-time');
  });
});

describeDb('overrides, snapshots and metering', () => {
  let workspaceId: string;
  let starterId: string;
  let proId: string;

  beforeAll(async () => {
    starterId = (await prisma.plan.findUniqueOrThrow({ where: { key: 'starter' } })).id;
    proId = (await prisma.plan.findUniqueOrThrow({ where: { key: 'pro' } })).id;
    workspaceId = await workspaceOn('starter');
  });

  afterAll(async () => {
    await prisma.workspace.deleteMany({ where: { id: { in: created } } });
    await disconnectPrisma();
  });

  it('lets an override replace one feature and ignores it once expired', async () => {
    await prisma.workspaceOverride.create({
      data: { workspaceId, featureKey: 'wordpress_publish', enabled: true, reason: 'comp' },
    });
    await prisma.workspaceOverride.create({
      data: {
        workspaceId,
        featureKey: 'tracked_prompts',
        limitValue: 999,
        reason: 'expired deal',
        expiresAt: new Date(Date.now() - 60_000),
      },
    });

    expect(await can(workspaceId, 'wordpress_publish')).toBe(true);
    expect(await limit(workspaceId, 'tracked_prompts')).toBe(25);
    const resolved = await getEntitlements(workspaceId);
    expect(resolved.features.wordpress_publish.source).toBe('override');
  });

  it('keeps the purchase snapshot when the plan changes later', async () => {
    const snapshot = await snapshotForPlan(starterId);
    await prisma.subscription.create({
      data: {
        workspaceId,
        planId: starterId,
        provider: 'MOCK',
        providerSubId: `sub_ent_${suffix}`,
        status: 'ACTIVE',
        amount: 49,
        currency: 'USD',
        periodStart: new Date('2026-09-01T00:00:00Z'),
        entitlementSnapshot: snapshot,
      },
    });

    // Admin raises Starter's prompts; the subscriber keeps 25 until renewal.
    await prisma.planFeature.update({
      where: { planId_featureKey: { planId: starterId, featureKey: 'tracked_prompts' } },
      data: { limitValue: 40 },
    });
    try {
      expect(await limit(workspaceId, 'tracked_prompts')).toBe(25);
      const resolved = await getEntitlements(workspaceId);
      expect(resolved.features.tracked_prompts.source).toBe('snapshot');
      expect(resolved.period).toBe('2026-09-01');
    } finally {
      await prisma.planFeature.update({
        where: { planId_featureKey: { planId: starterId, featureKey: 'tracked_prompts' } },
        data: { limitValue: 25 },
      });
    }
  });

  it('consumes metered features atomically and stops at the limit', async () => {
    // Starter: 5 AI fix drafts per period.
    const results = await Promise.allSettled(
      Array.from({ length: 8 }, () => consume(workspaceId, 'ai_fix_drafts', 1)),
    );
    const ok = results.filter((result) => result.status === 'fulfilled');
    const refused = results.filter((result) => result.status === 'rejected');
    expect(ok).toHaveLength(5);
    expect(refused).toHaveLength(3);
    expect(refused.every((result) => (result as PromiseRejectedResult).reason instanceof LimitReached)).toBe(true);
    expect(await usage(workspaceId, 'ai_fix_drafts')).toBe(5);
  });

  it('refuses a feature the plan does not include', async () => {
    await expect(consume(workspaceId, 'content_pieces', 1)).rejects.toBeInstanceOf(FeatureNotIncluded);
  });

  it('counts unlimited features without ever refusing', async () => {
    const growth = await workspaceOn('growth');
    for (let i = 0; i < 12; i += 1) await consume(growth, 'ai_fix_drafts', 1);
    expect(await usage(growth, 'ai_fix_drafts')).toBe(12);
  });

  it('falls back to the free plan once a workspace is cancelled', async () => {
    const cancelled = await workspaceOn('pro');
    await prisma.workspace.update({ where: { id: cancelled }, data: { status: 'CANCELLED' } });
    expect(await limit(cancelled, 'tracked_prompts')).toBe(3);
    expect(await can(cancelled, 'monthly_report_pdf')).toBe(false);
    expect(proId).toBeTruthy();
  });
});
