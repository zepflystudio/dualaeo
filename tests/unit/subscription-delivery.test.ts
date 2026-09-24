import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { stopBoss } from '@/jobs/boss';
import { disconnectPrisma, prisma } from '@/lib/db';
import { assessAccess, assessDeadline, assessProRated, assessWeekly, assessWorkspace } from '@/lib/delivery/check';
import { can, consume, FeatureNotIncluded, getEntitlements, limit } from '@/lib/entitlements';
import { publishAsset } from '@/lib/assets/publish';
import { toUsd } from '@/lib/admin/metrics';
import { fiscalYearOf, formatInvoiceNumber } from '@/lib/payments/invoices';
import { beginCheckout } from '@/lib/payments/checkout';
import { applyPlanToSubscribers, changePlan } from '@/lib/payments/manage';
import { loadPricing } from '@/lib/pricing';
import { runScan } from '@/lib/scan/run';
import { describeDb, uniqueSuffix } from '../helpers/db';

const suffix = uniqueSuffix();
const DAY = 24 * 60 * 60 * 1000;

describe('delivery rules', () => {
  const now = new Date('2026-09-22T12:00:00Z');

  it('weekly promises: grace in week one, then at risk, then missed', () => {
    expect(assessWeekly({ metric: 'weekly_scan', label: 'Weekly scan', ageDays: 3, deliveredLast7: 0, lastAt: null, now }).status).toBe('ON_TRACK');
    expect(assessWeekly({ metric: 'weekly_scan', label: 'Weekly scan', ageDays: 20, deliveredLast7: 1, lastAt: now, now }).status).toBe('ON_TRACK');
    expect(assessWeekly({ metric: 'weekly_scan', label: 'Weekly scan', ageDays: 20, deliveredLast7: 0, lastAt: new Date(now.getTime() - 8 * DAY), now }).status).toBe('AT_RISK');
    expect(assessWeekly({ metric: 'weekly_scan', label: 'Weekly scan', ageDays: 20, deliveredLast7: 0, lastAt: new Date(now.getTime() - 15 * DAY), now }).status).toBe('MISSED');
  });

  it('pro-rates allowances with one item of grace', () => {
    const periodStart = new Date(now.getTime() - 15 * DAY);
    const periodEnd = new Date(now.getTime() + 15 * DAY);
    // Half-way through a 4-piece month: 2 expected, minus 1 grace = 1.
    expect(assessProRated({ metric: 'content_pieces', label: 'pieces', limit: 4, delivered: 1, periodStart, periodEnd, now }).status).toBe('ON_TRACK');
    expect(assessProRated({ metric: 'content_pieces', label: 'pieces', limit: 4, delivered: 0, periodStart, periodEnd, now }).status).toBe('AT_RISK');
    const late = new Date(periodEnd.getTime() - DAY);
    expect(assessProRated({ metric: 'content_pieces', label: 'pieces', limit: 4, delivered: 1, periodStart, periodEnd, now: late }).status).toBe('MISSED');
  });

  it('deadlines: pending, at risk, missed, late', () => {
    const startedAt = new Date(now.getTime() - 30 * 60 * 1000);
    expect(assessDeadline({ metric: 'onboarding', label: 'First scan', delivered: false, startedAt, deadlineMs: 15 * 60 * 1000, now }).status).toBe('MISSED');
    expect(assessDeadline({ metric: 'onboarding', label: 'First scan', delivered: true, deliveredLate: true, startedAt, deadlineMs: 15 * 60 * 1000, now }).status).toBe('MISSED');
    expect(assessDeadline({ metric: 'audit', label: 'Audit', delivered: false, startedAt, deadlineMs: 48 * 60 * 60 * 1000, now }).status).toBe('ON_TRACK');
  });

  it('flags leaks: paid features with nothing paid', () => {
    const entitlements = {
      workspaceId: 'w',
      planKey: 'growth',
      period: '2026-09',
      features: { tracked_prompts: { key: 'tracked_prompts', kind: 'LIMIT' as const, metered: false, enabled: true, limit: 100, text: null, source: 'plan' as const } },
    };
    expect(assessAccess({ paidPlanKey: null, entitlements, hasOverrides: false }).status).toBe('LEAK');
    expect(assessAccess({ paidPlanKey: null, entitlements, hasOverrides: true }).status).toBe('ON_TRACK');
    expect(assessAccess({ paidPlanKey: 'growth', entitlements, hasOverrides: false }).status).toBe('ON_TRACK');
    expect(assessAccess({ paidPlanKey: 'dominate', entitlements, hasOverrides: false }).status).toBe('MISSED');
  });

  it('numbers invoices per April–March financial year', () => {
    expect(fiscalYearOf(new Date('2026-03-31T12:00:00Z'))).toBe('2025-26');
    expect(fiscalYearOf(new Date('2026-04-01T12:00:00Z'))).toBe('2026-27');
    expect(formatInvoiceNumber('2026-27', 7)).toBe('INV-2026-27-0007');
  });

  it('converts non-USD MRR through the plan price list', () => {
    const prices = [
      { currency: 'USD', interval: 'MONTH', amount: 149 },
      { currency: 'GBP', interval: 'MONTH', amount: 119 },
    ];
    expect(toUsd({ amount: 119, currency: 'GBP', interval: 'MONTH', plan: { prices } })).toBeCloseTo(149);
    expect(toUsd({ amount: 149, currency: 'USD', interval: 'MONTH', plan: { prices } })).toBe(149);
  });
});

describeDb('subscribe → onboard → scan → only that plan → delivery ON_TRACK (mock gateway)', () => {
  let workspaceId = '';
  const email = `sub-${suffix}@realbusiness.com`;

  beforeAll(async () => {
    const result = await beginCheckout({
      planKey: 'starter',
      currency: 'CAD',
      email,
      businessName: `Maple Accounting ${suffix}`,
      domain: `maple-${suffix}.test.local`,
      industrySlug: 'accountant',
      country: 'CA',
      city: 'Toronto',
    });
    expect(result.simulated).toBe(true);
    const session = await prisma.checkoutSession.findUniqueOrThrow({ where: { id: result.sessionId } });
    expect(session.status).toBe('COMPLETED');
    workspaceId = session.workspaceId ?? '';
  });

  afterAll(async () => {
    const ids = (await prisma.workspace.findMany({ where: { domain: { contains: suffix } }, select: { id: true } })).map((w) => w.id);
    await prisma.costLog.deleteMany({ where: { workspaceId: { in: ids } } });
    await prisma.invoice.deleteMany({ where: { workspaceId: { in: ids } } });
    await prisma.payment.deleteMany({ where: { workspaceId: { in: ids } } });
    await prisma.workspace.deleteMany({ where: { id: { in: ids } } });
    await prisma.checkoutSession.deleteMany({ where: { email } });
    await prisma.user.deleteMany({ where: { email } });
    await stopBoss();
    await disconnectPrisma();
  });

  it('provisions a CAD Starter subscription with the snapshot, invoice and onboarding job', async () => {
    const subscription = await prisma.subscription.findFirstOrThrow({ where: { workspaceId }, include: { plan: true } });
    expect(subscription.plan.key).toBe('starter');
    expect(subscription.currency).toBe('CAD');
    // Prices live in the database and an admin can change them, so read the
    // one the checkout actually used rather than hardcoding a number here.
    const starterCad = await prisma.planPrice.findFirstOrThrow({
      where: { plan: { key: 'starter' }, currency: 'CAD', interval: 'MONTH' },
    });
    expect(Number(subscription.amount)).toBe(Number(starterCad.amount));
    expect(subscription.entitlementSnapshot).not.toBeNull();

    const invoice = await prisma.invoice.findFirstOrThrow({ where: { workspaceId } });
    expect(invoice.currency).toBe('CAD');

    const jobs = await prisma.$queryRaw<{ count: bigint }[]>`
      SELECT count(*)::bigint AS count FROM pgboss.job WHERE name = 'weekly-scan' AND data->>'workspaceId' = ${workspaceId}
    `;
    expect(Number(jobs[0].count)).toBeGreaterThan(0);
  });

  it('runs the first scan with the plan limits and the Canadian locale', async () => {
    const result = await runScan({ target: { kind: 'WEEKLY', workspaceId } });
    expect(result.resultCount).toBeGreaterThan(0);
    const results = await prisma.scanResult.findMany({ where: { scanRunId: result.scanRunId }, select: { promptText: true, engineId: true } });
    expect(new Set(results.map((row) => row.engineId)).size).toBeLessThanOrEqual(3);
    expect(new Set(results.map((row) => row.promptText)).size).toBeLessThanOrEqual(25);
    expect(results.some((row) => row.promptText.includes('Toronto'))).toBe(true);
  });

  it('exposes only Starter features and rejects paid paths above it', async () => {
    expect(await limit(workspaceId, 'tracked_prompts')).toBe(25);
    expect(await can(workspaceId, 'monthly_report_pdf')).toBe(false);
    await expect(consume(workspaceId, 'content_pieces', 1)).rejects.toBeInstanceOf(FeatureNotIncluded);

    // Publishing to WordPress is Pro and up: the server refuses even an approved asset.
    const asset = await prisma.asset.create({
      data: { workspaceId, type: 'SCHEMA', title: 'Schema', content: '{}', status: 'CLIENT_APPROVED', createdBy: 'test' },
    });
    const published = await publishAsset(asset.id);
    expect(published.status).toBe('FAILED');
  });

  it('delivery-check reports onboarding and access on track', async () => {
    const results = await assessWorkspace(workspaceId);
    const byMetric = Object.fromEntries(results.map((row) => [row.metric, row.status]));
    expect(byMetric.access).toBe('ON_TRACK');
    expect(byMetric.onboarding).toBe('ON_TRACK');
    expect(results.every((row) => row.status !== 'MISSED' && row.status !== 'LEAK')).toBe(true);
  });

  it('upgrades to Pro immediately through the mock gateway', async () => {
    const result = await changePlan({ workspaceId, planKey: 'pro', actorId: null });
    expect(result.when).toBe('now');
    expect(await can(workspaceId, 'wordpress_publish')).toBe(true);
    const subscription = await prisma.subscription.findFirstOrThrow({ where: { workspaceId } });
    const proCad = await prisma.planPrice.findFirstOrThrow({
      where: { plan: { key: 'pro' }, currency: 'CAD', interval: 'MONTH' },
    });
    expect(Number(subscription.amount)).toBe(Number(proCad.amount));
  });
});

describeDb('admin adds a feature to Pro', () => {
  const featureKey = `priority_scans_${suffix}`.slice(0, 40);
  let proId = '';
  let workspaceId = '';
  const email = `admin-change-${suffix}@realbusiness.com`;

  beforeAll(async () => {
    proId = (await prisma.plan.findUniqueOrThrow({ where: { key: 'pro' } })).id;
    const checkout = await beginCheckout({ planKey: 'pro', email, domain: `pro-${suffix}.test.local`, businessName: `Pro ${suffix}` });
    workspaceId = (await prisma.checkoutSession.findUniqueOrThrow({ where: { id: checkout.sessionId } })).workspaceId ?? '';
    await prisma.feature.create({
      data: { key: featureKey, name: 'Priority scans', kind: 'BOOLEAN', group: 'Tracking', showOnPricing: true, sortOrder: 5 },
    });
    await prisma.planFeature.create({ data: { planId: proId, featureKey, enabled: true } });
  });

  afterAll(async () => {
    await prisma.feature.deleteMany({ where: { key: featureKey } });
    const ids = (await prisma.workspace.findMany({ where: { domain: { contains: suffix } }, select: { id: true } })).map((w) => w.id);
    await prisma.invoice.deleteMany({ where: { workspaceId: { in: ids } } });
    await prisma.payment.deleteMany({ where: { workspaceId: { in: ids } } });
    await prisma.workspace.deleteMany({ where: { id: { in: ids } } });
    await prisma.checkoutSession.deleteMany({ where: { email } });
    await prisma.user.deleteMany({ where: { email } });
    await stopBoss();
    await disconnectPrisma();
  });

  it('shows on the pricing page straight away', async () => {
    const plans = await loadPricing({ currency: 'USD', interval: 'MONTH' });
    const pro = plans.find((plan) => plan.key === 'pro');
    expect(pro?.features.some((feature) => feature.label === 'Priority scans')).toBe(true);
  });

  it('reaches an existing subscriber only when applied now', async () => {
    expect(await can(workspaceId, featureKey)).toBe(false);
    const applied = await applyPlanToSubscribers(proId);
    expect(applied).toBeGreaterThan(0);
    expect(await can(workspaceId, featureKey)).toBe(true);
    const resolved = await getEntitlements(workspaceId);
    expect(resolved.features[featureKey].source).toBe('snapshot');
  });
});
