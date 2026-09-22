import { prisma } from '@/lib/db';
import { roundUsd } from '@/lib/cost/pricing';
import { startOfUtcDay, startOfUtcMonth } from '@/lib/cost/spend-caps';
import { getSetting } from '@/lib/settings';
import type { CostKind } from '@/generated/prisma/enums';

/**
 * Every number the Super Admin sees comes from here, so the dashboards and the
 * CSV exports can never drift from one another.
 */

export const TEAM_HOURLY_RATE_KEY = 'team.hourlyRateUsd';
export const DEFAULT_HOURLY_RATE = 45;
/** A workspace whose AI cost exceeds this share of its revenue is flagged. */
export const COST_RATIO_FLAG = 0.25;

export async function teamHourlyRate(): Promise<number> {
  return getSetting<number>(TEAM_HOURLY_RATE_KEY, DEFAULT_HOURLY_RATE);
}

function num(value: unknown): number {
  return roundUsd(Number(value ?? 0));
}

// ─────────────────────────────── revenue ───────────────────────────────

export type RevenueSummary = {
  mrrUsd: number;
  arrUsd: number;
  activeSubscriptions: number;
  byPlan: { planName: string; count: number; mrrUsd: number }[];
  newThisMonth: number;
  churnedThisMonth: number;
  oneTimeThisMonthUsd: number;
};

/**
 * Non-USD amounts are converted with the plan's own price list: amount ×
 * (USD list price ÷ local list price) for the same interval. No FX feed, and
 * the numbers match what the pricing page promised.
 */
export function toUsd(subscription: {
  amount: unknown;
  currency: string;
  interval: string;
  plan: { prices: { currency: string; interval: string; amount: unknown }[] };
}): number {
  const amount = Number(subscription.amount);
  const currency = subscription.currency.toUpperCase();
  if (currency === 'USD') return amount;
  const usd = subscription.plan.prices.find((price) => price.currency === 'USD' && price.interval === subscription.interval);
  const local = subscription.plan.prices.find((price) => price.currency === currency && price.interval === subscription.interval);
  if (!usd || !local || Number(local.amount) === 0) return amount;
  return amount * (Number(usd.amount) / Number(local.amount));
}

/** MRR is normalised to a month, so yearly plans count as 1/12 each month. */
export async function getRevenueSummary(now: Date = new Date()): Promise<RevenueSummary> {
  const monthStart = startOfUtcMonth(now);

  const [subscriptions, newThisMonth, churnedThisMonth, oneTime] = await Promise.all([
    prisma.subscription.findMany({
      where: { status: { in: ['ACTIVE', 'TRIALING'] } },
      include: { plan: { select: { name: true, prices: { where: { active: true } } } } },
    }),
    prisma.subscription.count({ where: { createdAt: { gte: monthStart } } }),
    prisma.subscription.count({
      where: { status: 'CANCELLED', updatedAt: { gte: monthStart } },
    }),
    prisma.payment.aggregate({
      _sum: { amount: true },
      where: { kind: 'one_time', status: 'SUCCEEDED', createdAt: { gte: monthStart } },
    }),
  ]);

  const byPlan = new Map<string, { count: number; mrrUsd: number }>();
  let mrrUsd = 0;

  for (const subscription of subscriptions) {
    const monthly = toUsd(subscription) / (subscription.interval === 'YEAR' ? 12 : 1);
    mrrUsd += monthly;

    const entry = byPlan.get(subscription.plan.name) ?? { count: 0, mrrUsd: 0 };
    entry.count += 1;
    entry.mrrUsd += monthly;
    byPlan.set(subscription.plan.name, entry);
  }

  return {
    mrrUsd: roundUsd(mrrUsd),
    arrUsd: roundUsd(mrrUsd * 12),
    activeSubscriptions: subscriptions.length,
    byPlan: [...byPlan.entries()]
      .map(([planName, entry]) => ({ planName, ...entry, mrrUsd: roundUsd(entry.mrrUsd) }))
      .sort((a, b) => b.mrrUsd - a.mrrUsd),
    newThisMonth,
    churnedThisMonth,
    oneTimeThisMonthUsd: num(oneTime._sum.amount),
  };
}

// ──────────────────────────────── cost ────────────────────────────────

export type CostWindow = { from: Date; to: Date };

export function lastNDays(days: number, now: Date = new Date()): CostWindow {
  const to = new Date(startOfUtcDay(now).getTime() + 24 * 60 * 60 * 1000);
  return { from: new Date(to.getTime() - days * 24 * 60 * 60 * 1000), to };
}

export async function getTotalCost(window: CostWindow): Promise<number> {
  const result = await prisma.costLog.aggregate({
    _sum: { costUsd: true },
    where: { createdAt: { gte: window.from, lt: window.to } },
  });
  return num(result._sum.costUsd);
}

export type SeriesPoint = { key: string; costUsd: number; calls: number };

export async function getCostByDay(window: CostWindow): Promise<SeriesPoint[]> {
  const rows = await prisma.costLog.findMany({
    where: { createdAt: { gte: window.from, lt: window.to } },
    select: { createdAt: true, costUsd: true },
  });

  const byDay = new Map<string, { costUsd: number; calls: number }>();
  for (const row of rows) {
    const key = row.createdAt.toISOString().slice(0, 10);
    const entry = byDay.get(key) ?? { costUsd: 0, calls: 0 };
    entry.costUsd += Number(row.costUsd);
    entry.calls += 1;
    byDay.set(key, entry);
  }

  // Fill the gaps so the chart has no missing days.
  const out: SeriesPoint[] = [];
  for (let day = new Date(window.from); day < window.to; day.setUTCDate(day.getUTCDate() + 1)) {
    const key = day.toISOString().slice(0, 10);
    const entry = byDay.get(key) ?? { costUsd: 0, calls: 0 };
    out.push({ key, costUsd: roundUsd(entry.costUsd), calls: entry.calls });
  }
  return out;
}

export async function getCostByProvider(window: CostWindow): Promise<SeriesPoint[]> {
  const rows = await prisma.costLog.groupBy({
    by: ['provider'],
    _sum: { costUsd: true },
    _count: { _all: true },
    where: { createdAt: { gte: window.from, lt: window.to } },
  });
  return rows
    .map((row) => ({ key: row.provider, costUsd: num(row._sum.costUsd), calls: row._count._all }))
    .sort((a, b) => b.costUsd - a.costUsd);
}

export async function getCostByModel(window: CostWindow): Promise<SeriesPoint[]> {
  const rows = await prisma.costLog.groupBy({
    by: ['provider', 'model'],
    _sum: { costUsd: true },
    _count: { _all: true },
    where: { createdAt: { gte: window.from, lt: window.to } },
  });
  return rows
    .map((row) => ({
      key: `${row.provider} · ${row.model}`,
      costUsd: num(row._sum.costUsd),
      calls: row._count._all,
    }))
    .sort((a, b) => b.costUsd - a.costUsd);
}

export async function getCostByKind(window: CostWindow): Promise<SeriesPoint[]> {
  const rows = await prisma.costLog.groupBy({
    by: ['kind'],
    _sum: { costUsd: true },
    _count: { _all: true },
    where: { createdAt: { gte: window.from, lt: window.to } },
  });
  return rows
    .map((row) => ({ key: row.kind, costUsd: num(row._sum.costUsd), calls: row._count._all }))
    .sort((a, b) => b.costUsd - a.costUsd);
}

// ────────────────────────── per-workspace margin ──────────────────────────

export type WorkspaceEconomics = {
  workspaceId: string;
  name: string;
  domain: string;
  planName: string | null;
  revenueUsd: number;
  aiCostUsd: number;
  teamHours: number;
  teamCostUsd: number;
  grossMarginPct: number | null;
  costRatio: number | null;
  flagged: boolean;
  previousCostUsd: number;
  costTrendPct: number | null;
};

/** Revenue, AI cost and team time per workspace for the current month. */
export async function getWorkspaceEconomics(now: Date = new Date()): Promise<WorkspaceEconomics[]> {
  const monthStart = startOfUtcMonth(now);
  const previousStart = new Date(monthStart);
  previousStart.setUTCMonth(previousStart.getUTCMonth() - 1);

  const [workspaces, revenue, cost, previousCost, time, hourlyRate] = await Promise.all([
    prisma.workspace.findMany({
      select: { id: true, name: true, domain: true, plan: { select: { name: true } } },
    }),
    prisma.payment.groupBy({
      by: ['workspaceId'],
      _sum: { amount: true },
      where: { status: 'SUCCEEDED', createdAt: { gte: monthStart } },
    }),
    prisma.costLog.groupBy({
      by: ['workspaceId'],
      _sum: { costUsd: true },
      where: { createdAt: { gte: monthStart } },
    }),
    prisma.costLog.groupBy({
      by: ['workspaceId'],
      _sum: { costUsd: true },
      where: { createdAt: { gte: previousStart, lt: monthStart } },
    }),
    prisma.task.groupBy({
      by: ['workspaceId'],
      _sum: { timeSpentSec: true },
      where: { updatedAt: { gte: monthStart } },
    }),
    teamHourlyRate(),
  ]);

  const revenueBy = new Map(revenue.map((row) => [row.workspaceId, num(row._sum.amount)]));
  const costBy = new Map(cost.map((row) => [row.workspaceId, num(row._sum.costUsd)]));
  const previousBy = new Map(previousCost.map((row) => [row.workspaceId, num(row._sum.costUsd)]));
  const timeBy = new Map(time.map((row) => [row.workspaceId, row._sum.timeSpentSec ?? 0]));

  return workspaces
    .map((workspace) => {
      const revenueUsd = revenueBy.get(workspace.id) ?? 0;
      const aiCostUsd = costBy.get(workspace.id) ?? 0;
      const teamHours = Math.round(((timeBy.get(workspace.id) ?? 0) / 3600) * 100) / 100;
      const teamCostUsd = roundUsd(teamHours * hourlyRate);
      const totalCost = aiCostUsd + teamCostUsd;
      const previousCostUsd = previousBy.get(workspace.id) ?? 0;

      return {
        workspaceId: workspace.id,
        name: workspace.name,
        domain: workspace.domain,
        planName: workspace.plan?.name ?? null,
        revenueUsd,
        aiCostUsd,
        teamHours,
        teamCostUsd,
        grossMarginPct:
          revenueUsd > 0 ? Math.round(((revenueUsd - totalCost) / revenueUsd) * 100) : null,
        costRatio: revenueUsd > 0 ? aiCostUsd / revenueUsd : null,
        flagged: revenueUsd > 0 && aiCostUsd / revenueUsd > COST_RATIO_FLAG,
        previousCostUsd,
        costTrendPct:
          previousCostUsd > 0
            ? Math.round(((aiCostUsd - previousCostUsd) / previousCostUsd) * 100)
            : null,
      };
    })
    .sort((a, b) => b.aiCostUsd - a.aiCostUsd);
}

export type UserCost = {
  userId: string | null;
  email: string;
  role: string;
  costUsd: number;
  calls: number;
  byKind: Partial<Record<CostKind, number>>;
};

/** Who triggered spend — free checks, regenerations, manual scans. */
export async function getCostByUser(window: CostWindow): Promise<UserCost[]> {
  const rows = await prisma.costLog.groupBy({
    by: ['userId', 'kind'],
    _sum: { costUsd: true },
    _count: { _all: true },
    where: { createdAt: { gte: window.from, lt: window.to } },
  });

  const userIds = [...new Set(rows.map((row) => row.userId).filter((id): id is string => !!id))];
  const users = await prisma.user.findMany({
    where: { id: { in: userIds } },
    select: { id: true, email: true, role: true },
  });
  const userById = new Map(users.map((user) => [user.id, user]));

  const byUser = new Map<string, UserCost>();
  for (const row of rows) {
    const key = row.userId ?? 'system';
    const entry =
      byUser.get(key) ??
      ({
        userId: row.userId,
        email: row.userId ? (userById.get(row.userId)?.email ?? 'deleted user') : 'system / jobs',
        role: row.userId ? (userById.get(row.userId)?.role ?? '—') : 'SYSTEM',
        costUsd: 0,
        calls: 0,
        byKind: {},
      } satisfies UserCost);

    const cost = num(row._sum.costUsd);
    entry.costUsd = roundUsd(entry.costUsd + cost);
    entry.calls += row._count._all;
    entry.byKind[row.kind] = roundUsd((entry.byKind[row.kind] ?? 0) + cost);
    byUser.set(key, entry);
  }

  return [...byUser.values()].sort((a, b) => b.costUsd - a.costUsd);
}

// ──────────────────────────────── funnel ────────────────────────────────

export type Funnel = {
  freeChecks: number;
  verifiedEmails: number;
  audits: number;
  retainers: number;
  checkToEmailPct: number;
  emailToAuditPct: number;
  auditToRetainerPct: number;
  freeCheckSpendUsd: number;
  costPerConvertedUsd: number | null;
};

function pct(numerator: number, denominator: number): number {
  return denominator === 0 ? 0 : Math.round((numerator / denominator) * 1000) / 10;
}

export async function getFunnel(window: CostWindow): Promise<Funnel> {
  const [freeChecks, verifiedEmails, audits, retainers, freeCheckSpend, converted] =
    await Promise.all([
      prisma.lead.count({
        where: { source: 'free-check', createdAt: { gte: window.from, lt: window.to } },
      }),
      prisma.lead.count({
        where: {
          source: 'free-check',
          emailVerifiedAt: { not: null },
          createdAt: { gte: window.from, lt: window.to },
        },
      }),
      prisma.payment.count({
        where: {
          kind: 'one_time',
          status: 'SUCCEEDED',
          createdAt: { gte: window.from, lt: window.to },
        },
      }),
      prisma.subscription.count({
        where: { status: { in: ['ACTIVE', 'TRIALING'] }, createdAt: { gte: window.from, lt: window.to } },
      }),
      prisma.costLog.aggregate({
        _sum: { costUsd: true },
        where: { kind: 'FREE_CHECK', createdAt: { gte: window.from, lt: window.to } },
      }),
      prisma.lead.count({
        where: {
          convertedWorkspaceId: { not: null },
          createdAt: { gte: window.from, lt: window.to },
        },
      }),
    ]);

  const freeCheckSpendUsd = num(freeCheckSpend._sum.costUsd);

  return {
    freeChecks,
    verifiedEmails,
    audits,
    retainers,
    checkToEmailPct: pct(verifiedEmails, freeChecks),
    emailToAuditPct: pct(audits, verifiedEmails),
    auditToRetainerPct: pct(retainers, audits),
    freeCheckSpendUsd,
    costPerConvertedUsd: converted > 0 ? roundUsd(freeCheckSpendUsd / converted) : null,
  };
}

// ──────────────────────────────── alerts ────────────────────────────────

export type AdminAlert = {
  level: 'error' | 'warn' | 'info';
  title: string;
  detail: string;
  href?: string;
};

export async function getAlerts(now: Date = new Date()): Promise<AdminAlert[]> {
  const dayStart = startOfUtcDay(now);
  const alerts: AdminAlert[] = [];

  const [caps, todaySpend, failedWebhooks, failedPayments, unpricedEngines, failedScans] =
    await Promise.all([
      prisma.spendCap.findMany({ where: { workspaceId: null } }),
      prisma.costLog.aggregate({ _sum: { costUsd: true }, where: { createdAt: { gte: dayStart } } }),
      prisma.webhookEvent.count({ where: { error: { not: null }, createdAt: { gte: dayStart } } }),
      prisma.payment.count({ where: { status: 'FAILED', createdAt: { gte: dayStart } } }),
      prisma.engine.findMany({ where: { enabled: true }, select: { provider: true, model: true } }),
      prisma.scanRun.count({ where: { status: 'FAILED', createdAt: { gte: dayStart } } }),
    ]);

  const spentToday = num(todaySpend._sum.costUsd);
  const globalCap = caps.find((cap) => cap.scope === 'GLOBAL_DAILY');

  if (globalCap) {
    const limit = Number(globalCap.limitUsd);
    if (spentToday >= limit) {
      alerts.push({
        level: 'error',
        title: 'Daily spend cap reached',
        detail: `$${spentToday.toFixed(2)} of $${limit.toFixed(2)}. Provider calls are ${globalCap.action === 'BLOCK' ? 'blocked' : 'still running'}.`,
        href: '/admin/caps',
      });
    } else if (limit > 0 && spentToday / limit >= 0.8) {
      alerts.push({
        level: 'warn',
        title: 'Approaching the daily spend cap',
        detail: `$${spentToday.toFixed(2)} of $${limit.toFixed(2)} used today.`,
        href: '/admin/usage',
      });
    }
  }

  if (failedWebhooks > 0) {
    alerts.push({
      level: 'error',
      title: `${failedWebhooks} webhook(s) failed today`,
      detail: 'Replay them once the cause is fixed.',
      href: '/admin/webhooks',
    });
  }
  if (failedPayments > 0) {
    alerts.push({
      level: 'warn',
      title: `${failedPayments} payment(s) failed today`,
      detail: 'Dunning emails are scheduled automatically.',
      href: '/admin/revenue',
    });
  }
  if (failedScans > 0) {
    alerts.push({
      level: 'warn',
      title: `${failedScans} scan(s) failed today`,
      detail: 'Check the job queue for the underlying error.',
      href: '/admin/jobs',
    });
  }

  const prices = await prisma.modelPrice.findMany({
    where: { effectiveTo: null },
    select: { provider: true, model: true },
  });
  const priced = new Set(prices.map((price) => `${price.provider}::${price.model}`));
  const missing = unpricedEngines.filter(
    (engine) => !priced.has(`${engine.provider}::${engine.model}`),
  );
  if (missing.length > 0) {
    alerts.push({
      level: 'warn',
      title: `${missing.length} engine model(s) have no price`,
      detail: `Calls to ${missing.map((m) => m.model).join(', ')} are metered at $0.`,
      href: '/admin/prices',
    });
  }

  return alerts;
}

// ───────────────────────────── client health ─────────────────────────────

export type ClientHealth = 'green' | 'amber' | 'red';

export type ClientRow = {
  workspaceId: string;
  name: string;
  domain: string;
  planName: string | null;
  status: string;
  assignedTo: string | null;
  assignedTeamUserId: string | null;
  score: number | null;
  scoreDelta: number | null;
  pendingApprovals: number;
  paymentStatus: string;
  lastLoginAt: Date | null;
  health: ClientHealth;
  healthReason: string;
};

export async function getClientRows(): Promise<ClientRow[]> {
  const workspaces = await prisma.workspace.findMany({
    orderBy: { createdAt: 'desc' },
    include: {
      plan: { select: { name: true } },
      assignedTeamUser: { select: { id: true, name: true, email: true } },
      memberships: { include: { user: { select: { lastLoginAt: true } } } },
      subscriptions: { orderBy: { createdAt: 'desc' }, take: 1, select: { status: true } },
      scanRuns: {
        where: { status: { in: ['COMPLETED', 'PARTIAL'] } },
        orderBy: { createdAt: 'desc' },
        take: 2,
        select: { score: true },
      },
      _count: { select: { assets: true } },
    },
  });

  const pending = await prisma.asset.groupBy({
    by: ['workspaceId'],
    _count: { _all: true },
    where: { status: 'TEAM_APPROVED' },
  });
  const pendingBy = new Map(pending.map((row) => [row.workspaceId, row._count._all]));

  return workspaces.map((workspace) => {
    const score = workspace.scanRuns[0]?.score ?? null;
    const previous = workspace.scanRuns[1]?.score ?? null;
    const delta = score !== null && previous !== null ? score - previous : null;
    const pendingApprovals = pendingBy.get(workspace.id) ?? 0;
    const paymentStatus = workspace.subscriptions[0]?.status ?? 'NONE';
    const lastLoginAt = workspace.memberships
      .map((membership) => membership.user.lastLoginAt)
      .filter((date): date is Date => date !== null)
      .sort((a, b) => b.getTime() - a.getTime())[0] ?? null;

    let health: ClientHealth = 'green';
    let healthReason = 'Score holding, nothing waiting.';

    if (paymentStatus === 'PAST_DUE' || workspace.status === 'PAST_DUE') {
      health = 'red';
      healthReason = 'Payment is past due.';
    } else if (delta !== null && delta <= -10) {
      health = 'red';
      healthReason = `Score dropped ${Math.abs(delta)} points.`;
    } else if (pendingApprovals >= 3) {
      health = 'amber';
      healthReason = `${pendingApprovals} approvals are stuck with the client.`;
    } else if (delta !== null && delta < 0) {
      health = 'amber';
      healthReason = `Score slipped ${Math.abs(delta)} points.`;
    } else if (score === null) {
      health = 'amber';
      healthReason = 'No completed scan yet.';
    }

    return {
      workspaceId: workspace.id,
      name: workspace.name,
      domain: workspace.domain,
      planName: workspace.plan?.name ?? null,
      status: workspace.status,
      assignedTo: workspace.assignedTeamUser?.name ?? workspace.assignedTeamUser?.email ?? null,
      assignedTeamUserId: workspace.assignedTeamUser?.id ?? null,
      score,
      scoreDelta: delta,
      pendingApprovals,
      paymentStatus,
      lastLoginAt,
      health,
      healthReason,
    };
  });
}

// ───────────────────────────── team workload ─────────────────────────────

export type TeamMemberStats = {
  userId: string;
  name: string;
  email: string;
  openTasks: number;
  doneThisMonth: number;
  hoursThisMonth: number;
  avgMinutesByType: { type: string; minutes: number }[];
  slaBreaches: number;
  workspaces: number;
};

/** A task past its due date and still open counts as an SLA breach. */
export async function getTeamStats(now: Date = new Date()): Promise<TeamMemberStats[]> {
  const monthStart = startOfUtcMonth(now);

  const members = await prisma.user.findMany({
    where: { role: { in: ['TEAM', 'SUPER_ADMIN'] } },
    select: { id: true, name: true, email: true },
    orderBy: { email: 'asc' },
  });

  return Promise.all(
    members.map(async (member) => {
      const [open, done, timed, breaches, workspaces] = await Promise.all([
        prisma.task.count({ where: { assigneeId: member.id, status: { not: 'DONE' } } }),
        prisma.task.count({
          where: { assigneeId: member.id, status: 'DONE', updatedAt: { gte: monthStart } },
        }),
        prisma.task.groupBy({
          by: ['type'],
          _sum: { timeSpentSec: true },
          _count: { _all: true },
          where: { assigneeId: member.id, updatedAt: { gte: monthStart } },
        }),
        prisma.task.count({
          where: { assigneeId: member.id, status: { not: 'DONE' }, dueAt: { lt: now } },
        }),
        prisma.workspace.count({ where: { assignedTeamUserId: member.id } }),
      ]);

      const totalSeconds = timed.reduce((sum, row) => sum + (row._sum.timeSpentSec ?? 0), 0);

      return {
        userId: member.id,
        name: member.name || member.email,
        email: member.email,
        openTasks: open,
        doneThisMonth: done,
        hoursThisMonth: Math.round((totalSeconds / 3600) * 100) / 100,
        avgMinutesByType: timed
          .filter((row) => row._count._all > 0)
          .map((row) => ({
            type: row.type,
            minutes: Math.round((row._sum.timeSpentSec ?? 0) / row._count._all / 60),
          })),
        slaBreaches: breaches,
        workspaces,
      };
    }),
  );
}
