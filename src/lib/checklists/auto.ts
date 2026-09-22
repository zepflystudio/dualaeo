import { prisma } from '@/lib/db';
import { localDayRange } from '@/lib/growth/period';

/**
 * Auto-check functions for `ChecklistTemplate.autoCheckKey` (spec 14.4).
 * An unknown key stays a manual tick, which is the safe default.
 */

export type AutoContext = { dateKey: string; timeZone: string; now: Date };

type AutoCheck = (ctx: AutoContext) => Promise<boolean>;

function weekStart(now: Date): Date {
  const date = new Date(now);
  const day = date.getUTCDay() || 7;
  date.setUTCDate(date.getUTCDate() - day + 1);
  date.setUTCHours(0, 0, 0, 0);
  return date;
}

const CHECKS: Record<string, AutoCheck> = {
  'seo.no_open_critical': async () =>
    (await prisma.seoIssue.count({ where: { resolvedAt: null, severity: 'CRITICAL' } })) === 0,

  'seo.no_orphans': async () => (await prisma.seoIssue.count({ where: { resolvedAt: null, type: 'orphan' } })) === 0,

  'seo.psi_ok': async ({ now }) => {
    const since = new Date(now.getTime() - 31 * 86_400_000);
    const rows = await prisma.psiResult.findMany({ where: { createdAt: { gte: since }, strategy: 'mobile' } });
    return rows.length > 0 && rows.every((row) => row.performance >= 90);
  },

  'seo.seed_scans_this_week': async ({ now }) =>
    (await prisma.scanRun.count({ where: { kind: 'SEED', createdAt: { gte: weekStart(now) } } })) > 0,

  'gsc.no_new_errors': async () => (await prisma.seoIssue.count({ where: { resolvedAt: null, type: { startsWith: 'gsc.' } } })) === 0,

  'indexnow.pinged_today': async ({ dateKey, timeZone }) => {
    const { start, end } = localDayRange(dateKey, timeZone);
    return (
      (await prisma.indexNowPing.count({ where: { ok: true, createdAt: { gte: start, lt: end } } })) > 0
    );
  },

  'content.today_item_advanced': async ({ dateKey, timeZone }) => {
    const { start, end } = localDayRange(dateKey, timeZone);
    return (
      (await prisma.contentCalendarItem.count({
        where: { updatedAt: { gte: start, lt: end }, status: { not: 'IDEA' } },
      })) > 0
    );
  },

  'content.brief_ready_plus5': async ({ now }) => {
    const target = new Date(now.getTime() + 5 * 86_400_000);
    const due = await prisma.contentCalendarItem.findMany({
      where: { dueDate: { lte: target, gte: now }, status: { in: ['IDEA'] } },
      select: { briefMd: true },
    });
    return due.every((item) => item.briefMd.trim().length > 0);
  },

  'content.published_this_week>=2': async ({ now }) =>
    (await prisma.contentPage.count({ where: { status: 'PUBLISHED', publishedAt: { gte: weekStart(now) } } })) >= 2,

  'content.refreshed_this_week>=1': async ({ now }) => {
    const since = weekStart(now);
    return (
      (await prisma.contentRevision.count({ where: { createdAt: { gte: since } } })) >= 1
    );
  },

  'marketing.directories_live>=15': async () => (await prisma.directory.count({ where: { status: 'LIVE' } })) >= 15,

  'launch.search_consoles_ok': async () => {
    const providers = await prisma.providerCredential.findMany({
      where: { provider: { in: ['gsc', 'bing', 'indexnow'] }, status: 'CONNECTED' },
      select: { provider: true },
    });
    return providers.length === 3;
  },

  'leads.hot_followed_today': async ({ dateKey, timeZone }) => {
    const { start, end } = localDayRange(dateKey, timeZone);
    return (
      (await prisma.deal.count({ where: { updatedAt: { gte: start, lt: end }, stage: { not: 'NEW' } } })) > 0
    );
  },
};

export function hasAutoCheck(key: string | null | undefined): boolean {
  return Boolean(key && key in CHECKS);
}

export async function runAutoCheck(key: string, ctx: AutoContext): Promise<boolean | null> {
  const check = CHECKS[key];
  if (!check) return null;
  try {
    return await check(ctx);
  } catch {
    return null;
  }
}
