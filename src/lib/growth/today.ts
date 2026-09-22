import { prisma } from '@/lib/db';
import { listChecklist } from '@/lib/checklists';
import { hotLeads } from '@/lib/leads/events';
import { currentPeriods, localDayRange } from './period';

/**
 * Everything that needs a decision today (spec 14.2). Each row links to the
 * page where the action happens, and the same shape feeds the 08:00 digest.
 */

export type TodayRow = { label: string; detail?: string; href: string };
export type TodaySection = { key: string; title: string; rows: TodayRow[] };
export type TodayKpi = { label: string; value: string };

export type TodayData = {
  dateKey: string;
  sections: TodaySection[];
  kpis: TodayKpi[];
  openCount: number;
};

/** Caps whose spend today is at or past 80% of the limit. */
async function spendCapAlerts(
  caps: { id: string; scope: string; limitUsd: unknown; workspaceId: string | null }[],
  start: Date,
  end: Date,
): Promise<TodayRow[]> {
  if (caps.length === 0) return [];
  const spend = await prisma.costLog.groupBy({
    by: ['workspaceId'],
    where: { createdAt: { gte: start, lt: end } },
    _sum: { costUsd: true },
  });
  const globalSpend = spend.reduce((sum, row) => sum + Number(row._sum.costUsd ?? 0), 0);
  const rows: TodayRow[] = [];
  for (const cap of caps) {
    const spent = cap.workspaceId
      ? Number(spend.find((row) => row.workspaceId === cap.workspaceId)?._sum.costUsd ?? 0)
      : globalSpend;
    if (spent >= Number(cap.limitUsd) * 0.8) {
      rows.push({ label: `Spend cap near limit: ${cap.scope}`, detail: `${spent.toFixed(2)} of ${Number(cap.limitUsd).toFixed(2)}`, href: '/admin/caps' });
    }
  }
  return rows;
}

export async function buildToday(now: Date = new Date()): Promise<TodayData> {
  const { dateKey, timeZone } = await currentPeriods(now);
  const { start, end } = localDayRange(dateKey, timeZone);
  const yesterday = localDayRange(new Date(start.getTime() - 3_600_000).toISOString().slice(0, 10), timeZone);
  const in5Days = new Date(now.getTime() + 5 * 86_400_000);

  const [seoList, marketingList, calendar, delivery, deals, failedPayments, integrationErrors, capAlerts, seoCritical, hot] =
    await Promise.all([
      listChecklist('SEO', now),
      listChecklist('MARKETING', now),
      prisma.contentCalendarItem.findMany({
        where: { dueDate: { lte: in5Days }, status: { notIn: ['PUBLISHED'] } },
        orderBy: { dueDate: 'asc' },
        take: 12,
      }),
      prisma.deliveryCheck.findMany({
        where: { status: { in: ['AT_RISK', 'MISSED', 'LEAK'] } },
        orderBy: { createdAt: 'desc' },
        take: 10,
        include: { workspace: { select: { id: true, name: true } } },
      }),
      prisma.deal.findMany({ where: { nextStepAt: { lte: now }, stage: { notIn: ['WON', 'LOST'] } }, orderBy: { nextStepAt: 'asc' }, take: 10 }),
      prisma.subscription.findMany({
        where: { status: { in: ['PAST_DUE'] } },
        take: 10,
        include: { workspace: { select: { id: true, name: true } } },
      }),
      prisma.providerCredential.findMany({ where: { status: 'ERROR' }, take: 10 }),
      prisma.spendCap.findMany({ take: 20 }),
      prisma.seoIssue.findMany({ where: { resolvedAt: null, severity: { in: ['CRITICAL', 'HIGH'] } }, take: 10 }),
      hotLeads(8, now),
    ]);

  const checklistRows: TodayRow[] = [...seoList, ...marketingList]
    .filter((item) => !item.done && (item.frequency === 'DAILY' || item.frequency === 'WEEKLY'))
    .slice(0, 10)
    .map((item) => ({
      label: `${item.tab === 'SEO' ? 'SEO' : 'Marketing'}: ${item.title}`,
      detail: item.detail,
      href: item.tab === 'SEO' ? '/admin/seo/checklist' : '/admin/marketing/checklist',
    }));

  const needs = (status: string) =>
    ({ IDEA: 'needs a brief', BRIEFED: 'needs a draft', DRAFTING: 'needs finishing', REVIEW: 'needs review', SCHEDULED: 'scheduled' })[status] ??
    'needs work';

  const calendarRows: TodayRow[] = calendar.map((item) => ({
    label: item.title,
    detail: `${item.dueDate ? item.dueDate.toISOString().slice(0, 10) : 'no date'} · ${needs(item.status)}`,
    href: `/admin/seo/calendar/${item.id}`,
  }));

  const researchToday = calendar.find((item) => item.status === 'IDEA' && !item.briefMd.trim());

  const sections: TodaySection[] = [
    { key: 'checklists', title: 'Checklists', rows: checklistRows },
    {
      key: 'content',
      title: 'Content calendar',
      rows: researchToday
        ? [{ label: `Research today: ${researchToday.title}`, href: `/admin/seo/calendar/${researchToday.id}` }, ...calendarRows]
        : calendarRows,
    },
    {
      key: 'delivery',
      title: 'Delivery',
      rows: delivery.map((check) => ({
        label: `${check.workspace?.name ?? 'Workspace'}: ${check.metric}`,
        detail: check.status,
        href: '/admin/delivery',
      })),
    },
    {
      key: 'leads',
      title: 'Leads and deals',
      rows: [
        ...hot.map((row) => ({
          label: `${row.lead.businessName} (score ${row.scored.score})`,
          detail: row.scored.reasons.join(' · '),
          href: `/admin/leads/${row.lead.id}`,
        })),
        ...deals.map((deal) => ({
          label: `${deal.title}: ${deal.nextStep || 'next step due'}`,
          detail: deal.stage,
          href: '/admin/pipeline',
        })),
      ],
    },
    {
      key: 'problems',
      title: 'Problems',
      rows: [
        ...failedPayments.map((subscription) => ({
          label: `Payment failing: ${subscription.workspace?.name ?? subscription.workspaceId}`,
          href: '/admin/revenue',
        })),
        ...integrationErrors.map((credential) => ({ label: `Integration error: ${credential.provider}`, href: '/admin/integrations' })),
        ...(await spendCapAlerts(capAlerts, start, end)),
        ...seoCritical.map((issue) => ({ label: `${issue.severity}: ${issue.type}`, detail: issue.url, href: '/admin/seo/audit' })),
      ],
    },
  ];

  const [checksYesterday, leadsYesterday, checkoutsYesterday, paymentsYesterday] = await Promise.all([
    prisma.scanRun.count({ where: { kind: 'FREE', createdAt: { gte: yesterday.start, lt: yesterday.end } } }),
    prisma.lead.count({ where: { createdAt: { gte: yesterday.start, lt: yesterday.end } } }),
    prisma.checkoutSession.count({ where: { createdAt: { gte: yesterday.start, lt: yesterday.end } } }),
    prisma.payment.findMany({
      where: { status: 'SUCCEEDED', createdAt: { gte: yesterday.start, lt: yesterday.end } },
      select: { amount: true, currency: true },
    }),
  ]);

  const kpis: TodayKpi[] = [
    { label: 'Free checks (yesterday)', value: String(checksYesterday) },
    { label: 'Emails captured', value: String(leadsYesterday) },
    { label: 'Checkouts', value: String(checkoutsYesterday) },
    {
      label: 'Payments',
      value: paymentsYesterday.length
        ? `${paymentsYesterday.length} · ${paymentsYesterday.reduce((sum, payment) => sum + Number(payment.amount), 0).toFixed(0)} ${paymentsYesterday[0].currency}`
        : '0',
    },
  ];

  return {
    dateKey,
    sections,
    kpis,
    openCount: sections.reduce((sum, section) => sum + section.rows.length, 0),
  };
}
