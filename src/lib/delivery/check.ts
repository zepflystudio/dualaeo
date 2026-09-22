import { prisma } from '@/lib/db';
import { allows, getEntitlements, limitOf, textOf, type Entitlements } from '@/lib/entitlements';
import type { DeliveryStatus } from '@/generated/prisma/enums';

/**
 * Delivery Monitor (spec 13.6): are paying customers getting what they paid
 * for? Pure `assess*` functions decide the status; `runDeliveryCheck` gathers
 * the numbers, stores the latest result per workspace × metric and opens a
 * high-priority team task for anything at risk, missed or leaking.
 */

export type DeliveryResult = {
  metric: string;
  expected: number;
  delivered: number;
  status: DeliveryStatus;
  detail: string;
};

const DAY = 24 * 60 * 60 * 1000;

/** "At least one in the last 7 days" promises: weekly scan, Monday brief. */
export function assessWeekly(input: {
  metric: string;
  label: string;
  ageDays: number;
  deliveredLast7: number;
  lastAt: Date | null;
  now: Date;
}): DeliveryResult {
  if (input.ageDays < 7) {
    return { metric: input.metric, expected: 0, delivered: input.deliveredLast7, status: 'ON_TRACK', detail: 'First week; not due yet.' };
  }
  if (input.deliveredLast7 >= 1) {
    return { metric: input.metric, expected: 1, delivered: input.deliveredLast7, status: 'ON_TRACK', detail: `${input.label} delivered this week.` };
  }
  const daysSince = input.lastAt ? (input.now.getTime() - input.lastAt.getTime()) / DAY : Infinity;
  return {
    metric: input.metric,
    expected: 1,
    delivered: 0,
    status: daysSince <= 10 ? 'AT_RISK' : 'MISSED',
    detail: input.lastAt
      ? `No ${input.label.toLowerCase()} for ${Math.floor(daysSince)} days.`
      : `No ${input.label.toLowerCase()} yet.`,
  };
}

/** Monthly allowances pro-rated over the billing period, with one item of grace. */
export function assessProRated(input: {
  metric: string;
  label: string;
  limit: number;
  delivered: number;
  periodStart: Date;
  periodEnd: Date;
  now: Date;
}): DeliveryResult {
  const total = Math.max(1, input.periodEnd.getTime() - input.periodStart.getTime());
  const fraction = Math.min(1, Math.max(0, (input.now.getTime() - input.periodStart.getTime()) / total));
  const expected = Math.max(0, Math.floor(input.limit * fraction) - 1);
  const base = { metric: input.metric, expected, delivered: input.delivered };
  if (input.delivered >= expected) {
    return { ...base, status: 'ON_TRACK', detail: `${input.delivered} of ${input.limit} ${input.label} this period.` };
  }
  return {
    ...base,
    status: fraction < 0.9 ? 'AT_RISK' : 'MISSED',
    detail: `${input.delivered} ${input.label} delivered; ${expected} expected by now (limit ${input.limit}).`,
  };
}

/** Deadline promises: monthly report by day 3, audit within 48 h, first scan within 15 min. */
export function assessDeadline(input: {
  metric: string;
  label: string;
  delivered: boolean;
  deliveredLate?: boolean;
  startedAt: Date;
  deadlineMs: number;
  now: Date;
}): DeliveryResult {
  const base = { metric: input.metric, expected: 1, delivered: input.delivered ? 1 : 0 };
  if (input.delivered && !input.deliveredLate) return { ...base, status: 'ON_TRACK', detail: `${input.label} delivered on time.` };
  if (input.delivered && input.deliveredLate) return { ...base, status: 'MISSED', detail: `${input.label} delivered late.` };
  const elapsed = input.now.getTime() - input.startedAt.getTime();
  if (elapsed <= input.deadlineMs / 2) return { ...base, expected: 0, status: 'ON_TRACK', detail: `${input.label} not due yet.` };
  if (elapsed <= input.deadlineMs) return { ...base, status: 'AT_RISK', detail: `${input.label} due soon.` };
  return { ...base, status: 'MISSED', detail: `${input.label} is overdue.` };
}

/** Paid plan with locked features, or unlocked features with nothing paid. */
export function assessAccess(input: {
  paidPlanKey: string | null;
  entitlements: Entitlements;
  hasOverrides: boolean;
}): DeliveryResult {
  const unlocked = allows(input.entitlements, 'tracked_prompts') && input.entitlements.planKey !== 'free';
  if (input.paidPlanKey) {
    const matches = input.entitlements.planKey === input.paidPlanKey && unlocked;
    return {
      metric: 'access',
      expected: 1,
      delivered: matches ? 1 : 0,
      status: matches ? 'ON_TRACK' : 'MISSED',
      detail: matches ? `Features match ${input.paidPlanKey}.` : `Paid for ${input.paidPlanKey} but features resolve to ${input.entitlements.planKey ?? 'none'}.`,
    };
  }
  if (unlocked && !input.hasOverrides) {
    return { metric: 'access', expected: 0, delivered: 1, status: 'LEAK', detail: `Paid features (${input.entitlements.planKey}) unlocked with no active payment.` };
  }
  return { metric: 'access', expected: 0, delivered: 0, status: 'ON_TRACK', detail: 'Free features only.' };
}

async function lastScan(workspaceId: string) {
  return prisma.scanRun.findFirst({
    where: { workspaceId, status: { in: ['COMPLETED', 'PARTIAL'] }, finishedAt: { not: null } },
    orderBy: { finishedAt: 'desc' },
    select: { finishedAt: true },
  });
}

/** Everything promised to one workspace, measured now. */
export async function assessWorkspace(workspaceId: string, now: Date = new Date()): Promise<DeliveryResult[]> {
  const workspace = await prisma.workspace.findUniqueOrThrow({
    where: { id: workspaceId },
    include: {
      plan: true,
      overrides: { where: { OR: [{ expiresAt: null }, { expiresAt: { gt: now } }] }, select: { id: true } },
      subscriptions: {
        where: { status: { in: ['ACTIVE', 'TRIALING', 'PAST_DUE'] } },
        orderBy: { createdAt: 'desc' },
        take: 1,
        include: { plan: true },
      },
      payments: {
        where: { kind: 'one_time', status: 'SUCCEEDED', createdAt: { gte: new Date(now.getTime() - 14 * DAY) } },
        orderBy: { createdAt: 'desc' },
        take: 1,
      },
    },
  });
  const entitlements = await getEntitlements(workspaceId);
  const subscription = workspace.subscriptions[0] ?? null;
  const auditPayment = workspace.payments[0] ?? null;
  const results: DeliveryResult[] = [];

  const paidPlanKey = subscription?.plan.key ?? (auditPayment && workspace.plan?.kind === 'ONE_TIME' ? workspace.plan.key : null);
  results.push(assessAccess({ paidPlanKey, entitlements, hasOverrides: workspace.overrides.length > 0 }));

  if (subscription) {
    const ageDays = (now.getTime() - subscription.createdAt.getTime()) / DAY;
    const weekAgo = new Date(now.getTime() - 7 * DAY);

    if (textOf(entitlements, 'scan_frequency')?.toLowerCase() === 'weekly') {
      const [recent, last] = await Promise.all([
        prisma.scanRun.count({
          where: { workspaceId, status: { in: ['COMPLETED', 'PARTIAL'] }, finishedAt: { gte: weekAgo } },
        }),
        lastScan(workspaceId),
      ]);
      results.push(assessWeekly({ metric: 'weekly_scan', label: 'Weekly scan', ageDays, deliveredLast7: recent, lastAt: last?.finishedAt ?? null, now }));
    }

    if (allows(entitlements, 'weekly_brief_email')) {
      const [recent, last] = await Promise.all([
        prisma.emailLog.count({ where: { workspaceId, template: 'monday-brief', status: 'SENT', createdAt: { gte: weekAgo } } }),
        prisma.emailLog.findFirst({ where: { workspaceId, template: 'monday-brief', status: 'SENT' }, orderBy: { createdAt: 'desc' } }),
      ]);
      results.push(assessWeekly({ metric: 'weekly_brief_email', label: 'Monday brief', ageDays, deliveredLast7: recent, lastAt: last?.createdAt ?? null, now }));
    }

    const periodStart = subscription.periodStart ?? subscription.createdAt;
    const periodEnd = subscription.periodEnd ?? new Date(periodStart.getTime() + 30 * DAY);
    const allowances: { metric: string; label: string; count: () => Promise<number> }[] = [
      {
        metric: 'content_pieces',
        label: 'content pieces',
        count: () => prisma.asset.count({ where: { workspaceId, type: 'PAGE', status: 'PUBLISHED', publishedAt: { gte: periodStart, lte: now } } }),
      },
      ...(workspace.isLocalBusiness
        ? [
            {
              metric: 'gbp_posts',
              label: 'GBP posts',
              count: () => prisma.asset.count({ where: { workspaceId, type: 'GBP_POST', status: 'PUBLISHED', publishedAt: { gte: periodStart, lte: now } } }),
            },
          ]
        : []),
      {
        metric: 'offsite_tasks',
        label: 'off-site tasks',
        count: () => prisma.task.count({ where: { workspaceId, type: 'OFFSITE', status: 'DONE', updatedAt: { gte: periodStart, lte: now } } }),
      },
    ];
    for (const allowance of allowances) {
      const cap = limitOf(entitlements, allowance.metric);
      // Unlimited or not included: there is no pro-rated promise to measure.
      if (cap === null || cap <= 0) continue;
      results.push(
        assessProRated({ metric: allowance.metric, label: allowance.label, limit: cap, delivered: await allowance.count(), periodStart, periodEnd, now }),
      );
    }

    if (allows(entitlements, 'monthly_report_pdf') && ageDays >= 35) {
      const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
      const sent = await prisma.emailLog.count({ where: { workspaceId, template: 'monthly-report', status: 'SENT', createdAt: { gte: monthStart } } });
      results.push(assessDeadline({ metric: 'monthly_report_pdf', label: 'Monthly report', delivered: sent > 0, startedAt: monthStart, deadlineMs: 3 * DAY, now }));
    }

    if (ageDays <= 7) {
      const first = await prisma.scanRun.findFirst({
        where: { workspaceId, createdAt: { gte: subscription.createdAt } },
        orderBy: { createdAt: 'asc' },
        select: { createdAt: true },
      });
      const deadline = 15 * 60 * 1000;
      results.push(
        assessDeadline({
          metric: 'onboarding',
          label: 'First scan',
          delivered: Boolean(first),
          deliveredLate: first ? first.createdAt.getTime() - subscription.createdAt.getTime() > deadline : false,
          startedAt: subscription.createdAt,
          deadlineMs: deadline,
          now,
        }),
      );
    }
  }

  if (auditPayment && workspace.plan?.kind === 'ONE_TIME') {
    const deadline = 48 * 60 * 60 * 1000;
    const done = await prisma.scanRun.findFirst({
      where: { workspaceId, kind: 'AUDIT', status: { in: ['COMPLETED', 'PARTIAL'] }, finishedAt: { gte: auditPayment.createdAt } },
      orderBy: { finishedAt: 'asc' },
      select: { finishedAt: true },
    });
    results.push(
      assessDeadline({
        metric: 'audit_report_pdf',
        label: 'Audit report',
        delivered: Boolean(done),
        deliveredLate: done?.finishedAt ? done.finishedAt.getTime() - auditPayment.createdAt.getTime() > deadline : false,
        startedAt: auditPayment.createdAt,
        deadlineMs: deadline,
        now,
      }),
    );
  }

  return results;
}

/** Daily job: every paying (or suspiciously unlocked) workspace, stored and escalated. */
export async function runDeliveryCheck(now: Date = new Date()): Promise<{ checked: number; flagged: number }> {
  const workspaces = await prisma.workspace.findMany({
    where: {
      OR: [
        { subscriptions: { some: { status: { in: ['ACTIVE', 'TRIALING', 'PAST_DUE'] } } } },
        { payments: { some: { kind: 'one_time', status: 'SUCCEEDED', createdAt: { gte: new Date(now.getTime() - 14 * DAY) } } } },
        // Leak candidates: a paid plan on the row, whatever the billing says.
        { status: { in: ['ACTIVE', 'TRIAL'] }, plan: { kind: { not: 'FREE' } } },
      ],
    },
    select: { id: true, name: true, assignedTeamUserId: true },
  });

  let flagged = 0;
  for (const workspace of workspaces) {
    const results = await assessWorkspace(workspace.id, now);
    for (const result of results) {
      const previous = await prisma.deliveryCheck.findUnique({
        where: { workspaceId_metric: { workspaceId: workspace.id, metric: result.metric } },
      });
      let taskId = previous?.taskId ?? null;

      if (result.status !== 'ON_TRACK') {
        flagged += 1;
        const open = taskId ? await prisma.task.findFirst({ where: { id: taskId, status: { not: 'DONE' } } }) : null;
        if (!open) {
          const task = await prisma.task.create({
            data: {
              workspaceId: workspace.id,
              type: 'ISSUE',
              title: `Delivery ${result.status.replace('_', ' ').toLowerCase()}: ${result.metric} — ${workspace.name}`,
              priority: result.status === 'AT_RISK' ? 'HIGH' : 'URGENT',
              checklist: [{ label: result.detail, done: false }],
              assigneeId: workspace.assignedTeamUserId,
              dueAt: new Date(now.getTime() + DAY),
            },
          });
          taskId = task.id;
        }
      }

      await prisma.deliveryCheck.upsert({
        where: { workspaceId_metric: { workspaceId: workspace.id, metric: result.metric } },
        create: { workspaceId: workspace.id, ...result, taskId, checkedAt: now },
        update: { ...result, taskId, checkedAt: now },
      });
    }
  }
  return { checked: workspaces.length, flagged };
}
