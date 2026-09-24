import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { toCsv } from '@/lib/admin/csv';
import { decodeTicket, encodeTicket } from '@/lib/admin/impersonation';
import {
  COST_RATIO_FLAG,
  getCostByDay,
  getCostByKind,
  getCostByModel,
  getCostByProvider,
  getCostByUser,
  getFunnel,
  getRevenueSummary,
  getTotalCost,
  getWorkspaceEconomics,
  lastNDays,
  toUsd,
} from '@/lib/admin/metrics';
import { roundUsd } from '@/lib/cost/pricing';
import { disconnectPrisma, prisma } from '@/lib/db';
import { describeDb, uniqueSuffix } from '../helpers/db';

const suffix = uniqueSuffix();
const JOB = `admin-metrics-${suffix}`;

let workspaceId: string;
let otherWorkspaceId: string;
let userId: string;

/** The exact rows the assertions reconcile against. */
const SEEDED = [
  { provider: 'openrouter', model: 'a', kind: 'SCAN' as const, costUsd: 1.5 },
  { provider: 'openrouter', model: 'a', kind: 'SCAN' as const, costUsd: 0.25 },
  { provider: 'openrouter', model: 'b', kind: 'CONTENT' as const, costUsd: 2 },
  { provider: 'perplexity', model: 'sonar', kind: 'SCAN' as const, costUsd: 0.75 },
  { provider: 'dataforseo', model: 'ai', kind: 'FREE_CHECK' as const, costUsd: 0.5 },
];
const SEEDED_TOTAL = roundUsd(SEEDED.reduce((sum, row) => sum + row.costUsd, 0));

describe('CSV writer', () => {
  it('quotes separators, newlines and quotes', () => {
    const csv = toCsv([{ a: 'plain', b: 'has,comma', c: 'has"quote', d: 'line\nbreak' }]);
    expect(csv).toContain('"has,comma"');
    expect(csv).toContain('"has""quote"');
    expect(csv).toContain('"line\nbreak"');
  });

  it('neutralises spreadsheet formula injection', () => {
    const csv = toCsv([{ a: '=SUM(A1:A9)' }, { a: '+1' }, { a: '-2' }, { a: '@cmd' }]);
    expect(csv).toContain("'=SUM(A1:A9)");
    expect(csv).toContain("'+1");
    expect(csv).toContain("'@cmd");
  });

  it('writes a header row even with no data', () => {
    expect(toCsv([], ['a', 'b'])).toBe('a,b\n');
  });
});

describe('impersonation tickets', () => {
  it('round-trips a signed ticket', () => {
    const ticket = { targetUserId: 'u1', actorId: 'admin1', expiresAt: Date.now() + 60_000 };
    expect(decodeTicket(encodeTicket(ticket))).toEqual(ticket);
  });

  it('rejects a tampered payload', () => {
    const encoded = encodeTicket({
      targetUserId: 'u1',
      actorId: 'admin1',
      expiresAt: Date.now() + 60_000,
    });
    const [payload, signature] = encoded.split('.');
    const forged = Buffer.from(
      JSON.stringify({ targetUserId: 'someone-else', actorId: 'admin1', expiresAt: Date.now() + 60_000 }),
    ).toString('base64url');

    expect(decodeTicket(`${forged}.${signature}`)).toBeNull();
    expect(decodeTicket(`${payload}.deadbeef`)).toBeNull();
    expect(decodeTicket(undefined)).toBeNull();
    expect(decodeTicket('nonsense')).toBeNull();
  });

  it('rejects an expired ticket', () => {
    const expired = encodeTicket({
      targetUserId: 'u1',
      actorId: 'admin1',
      expiresAt: Date.now() - 1000,
    });
    expect(decodeTicket(expired)).toBeNull();
  });
});

describeDb('admin numbers reconcile with CostLog', () => {
  beforeAll(async () => {
    const user = await prisma.user.create({
      data: { email: `metrics-${suffix}@test.local`, role: 'CLIENT' },
    });
    userId = user.id;

    const mk = (name: string) =>
      prisma.workspace.create({
        data: {
          name: `${name} ${suffix}`,
          domain: `${name}-${suffix}.test.local`,
          city: 'Austin',
          region: 'TX',
        },
      });

    workspaceId = (await mk('metrics')).id;
    otherWorkspaceId = (await mk('metrics-other')).id;

    await prisma.costLog.createMany({
      data: SEEDED.map((row) => ({
        workspaceId,
        userId,
        jobId: JOB,
        provider: row.provider,
        model: row.model,
        kind: row.kind,
        costUsd: row.costUsd,
        inputTokens: 100,
        outputTokens: 50,
      })),
    });
  });

  afterAll(async () => {
    await prisma.costLog.deleteMany({ where: { jobId: JOB } });
    await prisma.payment.deleteMany({ where: { workspaceId: { in: [workspaceId, otherWorkspaceId] } } });
    await prisma.task.deleteMany({ where: { workspaceId: { in: [workspaceId, otherWorkspaceId] } } });
    await prisma.workspace.deleteMany({ where: { id: { in: [workspaceId, otherWorkspaceId] } } });
    await prisma.user.deleteMany({ where: { id: userId } });
    await disconnectPrisma();
  });

  it('total spend equals the raw sum over the same window', async () => {
    const window = lastNDays(30);

    const [dashboard, raw] = await Promise.all([
      getTotalCost(window),
      prisma.costLog.aggregate({
        _sum: { costUsd: true },
        where: { createdAt: { gte: window.from, lt: window.to } },
      }),
    ]);

    expect(dashboard).toBe(roundUsd(Number(raw._sum.costUsd ?? 0)));
  });

  it('every breakdown sums back to the same total', async () => {
    const window = lastNDays(30);
    const [total, byDay, byProvider, byModel, byKind, byUser] = await Promise.all([
      getTotalCost(window),
      getCostByDay(window),
      getCostByProvider(window),
      getCostByModel(window),
      getCostByKind(window),
      getCostByUser(window),
    ]);

    const sum = (rows: { costUsd: number }[]) =>
      roundUsd(rows.reduce((acc, row) => acc + row.costUsd, 0));

    expect(sum(byDay)).toBe(total);
    expect(sum(byProvider)).toBe(total);
    expect(sum(byModel)).toBe(total);
    expect(sum(byKind)).toBe(total);
    expect(sum(byUser)).toBe(total);
  });

  it('attributes our seeded rows to the right provider, model, kind and user', async () => {
    const window = lastNDays(30);
    const [byProvider, byModel, byKind, byUser] = await Promise.all([
      getCostByProvider(window),
      getCostByModel(window),
      getCostByKind(window),
      getCostByUser(window),
    ]);

    const ours = byUser.find((row) => row.userId === userId);
    expect(ours).toBeDefined();
    expect(ours!.costUsd).toBe(SEEDED_TOTAL);
    expect(ours!.calls).toBe(SEEDED.length);
    expect(ours!.byKind.SCAN).toBe(roundUsd(1.5 + 0.25 + 0.75));
    expect(ours!.byKind.CONTENT).toBe(2);
    expect(ours!.byKind.FREE_CHECK).toBe(0.5);

    // Other tests seed data too, so assert our contribution is included.
    const openrouter = byProvider.find((row) => row.key === 'openrouter');
    expect(openrouter!.costUsd).toBeGreaterThanOrEqual(roundUsd(1.5 + 0.25 + 2));

    const modelA = byModel.find((row) => row.key === 'openrouter · a');
    expect(modelA!.costUsd).toBeGreaterThanOrEqual(roundUsd(1.75));

    const scan = byKind.find((row) => row.key === 'SCAN');
    expect(scan!.costUsd).toBeGreaterThanOrEqual(roundUsd(2.5));
  });

  it('per-workspace AI cost equals that workspace’s CostLog sum', async () => {
    const economics = await getWorkspaceEconomics();
    const row = economics.find((entry) => entry.workspaceId === workspaceId);
    expect(row).toBeDefined();

    const raw = await prisma.costLog.aggregate({
      _sum: { costUsd: true },
      where: {
        workspaceId,
        createdAt: { gte: new Date(new Date().toISOString().slice(0, 8) + '01T00:00:00.000Z') },
      },
    });
    expect(row!.aiCostUsd).toBe(roundUsd(Number(raw._sum.costUsd ?? 0)));

    // No revenue yet, so margin and the cost flag are undefined rather than 0.
    expect(row!.revenueUsd).toBe(0);
    expect(row!.grossMarginPct).toBeNull();
    expect(row!.flagged).toBe(false);
  });

  it('flags a workspace whose AI cost passes the revenue threshold', async () => {
    await prisma.payment.create({
      data: {
        workspaceId,
        provider: 'STRIPE',
        providerId: `pi_metrics_${suffix}`,
        kind: 'subscription',
        amount: 10,
        currency: 'usd',
        status: 'SUCCEEDED',
      },
    });

    const economics = await getWorkspaceEconomics();
    const row = economics.find((entry) => entry.workspaceId === workspaceId);

    expect(row!.revenueUsd).toBe(10);
    // $5 of AI cost against $10 revenue is 50%, well past the 25% flag.
    expect(row!.costRatio).toBeGreaterThan(COST_RATIO_FLAG);
    expect(row!.flagged).toBe(true);
    expect(row!.grossMarginPct).toBe(50);
  });

  it('adds team time to the margin at the configured rate', async () => {
    await prisma.task.create({
      data: {
        workspaceId,
        type: 'REVIEW',
        title: `Timed ${suffix}`,
        timeSpentSec: 3600,
      },
    });

    const economics = await getWorkspaceEconomics();
    const row = economics.find((entry) => entry.workspaceId === workspaceId);

    expect(row!.teamHours).toBe(1);
    expect(row!.teamCostUsd).toBeGreaterThan(0);
    // Revenue 10, AI 5, team 45 → deeply negative margin, and that is the point.
    expect(row!.grossMarginPct).toBeLessThan(0);
  });

  it('counts the free-check spend inside the funnel', async () => {
    const funnel = await getFunnel(lastNDays(30));
    const raw = await prisma.costLog.aggregate({
      _sum: { costUsd: true },
      where: { kind: 'FREE_CHECK', createdAt: { gte: lastNDays(30).from } },
    });
    expect(funnel.freeCheckSpendUsd).toBe(roundUsd(Number(raw._sum.costUsd ?? 0)));
  });

  it('computes MRR from active subscriptions only', async () => {
    const revenue = await getRevenueSummary();
    // Subscriptions are sold in several currencies, so the expectation has to
    // convert the same way the summary does — via the plan's own price list.
    const active = await prisma.subscription.findMany({
      where: { status: { in: ['ACTIVE', 'TRIALING'] } },
      include: { plan: { select: { prices: { where: { active: true } } } } },
    });

    const expected = roundUsd(
      active.reduce(
        (sum, subscription) => sum + toUsd(subscription) / (subscription.interval === 'YEAR' ? 12 : 1),
        0,
      ),
    );

    // Both sides round to cents, but they sum in a different order, so the last
    // digit can differ by a float epsilon on a large book.
    expect(revenue.mrrUsd).toBeCloseTo(expected, 4);
    expect(revenue.arrUsd).toBeCloseTo(roundUsd(expected * 12), 3);
    expect(revenue.activeSubscriptions).toBe(active.length);
    expect(roundUsd(revenue.byPlan.reduce((sum, plan) => sum + plan.mrrUsd, 0))).toBeCloseTo(expected, 2);
  });

  it('fills empty days in the spend chart', async () => {
    const points = await getCostByDay(lastNDays(7));
    expect(points).toHaveLength(7);
    expect(points.every((point) => /^\d{4}-\d{2}-\d{2}$/.test(point.key))).toBe(true);
  });
});
