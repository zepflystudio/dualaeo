import { prisma } from '@/lib/db';
import { currentPeriods, isoWeekKey, periodKey } from '@/lib/growth/period';
import { hasAutoCheck, runAutoCheck } from './auto';
import type { ChecklistFrequency, GrowthTab } from '@/generated/prisma/enums';

export type ChecklistItem = {
  id: string;
  tab: GrowthTab;
  frequency: ChecklistFrequency;
  title: string;
  detail: string;
  autoCheckKey: string | null;
  auto: boolean;
  done: boolean;
  note: string;
  periodKey: string;
};

/**
 * The checklist for a tab in the current period, with auto-checks resolved
 * (spec 14.4). Auto items are recorded as runs so the streak counts them.
 */
export async function listChecklist(tab: GrowthTab, now: Date = new Date()): Promise<ChecklistItem[]> {
  const { keys, dateKey, timeZone } = await currentPeriods(now);
  const templates = await prisma.checklistTemplate.findMany({
    where: { tab, active: true },
    orderBy: [{ frequency: 'asc' }, { order: 'asc' }],
  });
  const runs = await prisma.checklistRun.findMany({
    where: { templateId: { in: templates.map((template) => template.id) }, periodKey: { in: Object.values(keys) } },
  });

  const items: ChecklistItem[] = [];
  for (const template of templates) {
    const key = keys[template.frequency];
    const run = runs.find((entry) => entry.templateId === template.id && entry.periodKey === key);
    let done = run?.done ?? false;
    let auto = run?.auto ?? false;

    if (!done && hasAutoCheck(template.autoCheckKey)) {
      const result = await runAutoCheck(template.autoCheckKey as string, { dateKey, timeZone, now });
      if (result) {
        await prisma.checklistRun.upsert({
          where: { templateId_periodKey: { templateId: template.id, periodKey: key } },
          create: { templateId: template.id, periodKey: key, done: true, auto: true },
          update: { done: true, auto: true },
        });
        done = true;
        auto = true;
      }
    }

    items.push({
      id: template.id,
      tab: template.tab,
      frequency: template.frequency,
      title: template.title,
      detail: template.detail,
      autoCheckKey: template.autoCheckKey,
      auto,
      done,
      note: run?.note ?? '',
      periodKey: key,
    });
  }
  return items;
}

export async function setChecklistItem(input: {
  templateId: string;
  done: boolean;
  userId?: string | null;
  note?: string;
  now?: Date;
}): Promise<void> {
  const template = await prisma.checklistTemplate.findUniqueOrThrow({ where: { id: input.templateId } });
  const { keys } = await currentPeriods(input.now ?? new Date());
  const key = keys[template.frequency];
  await prisma.checklistRun.upsert({
    where: { templateId_periodKey: { templateId: input.templateId, periodKey: key } },
    create: { templateId: input.templateId, periodKey: key, done: input.done, doneById: input.userId ?? null, note: input.note ?? '' },
    update: { done: input.done, doneById: input.userId ?? null, note: input.note ?? '', auto: false },
  });
}

/** Consecutive days where every daily item for the tab was ticked. */
export async function dailyStreak(tab: GrowthTab, now: Date = new Date()): Promise<number> {
  const templates = await prisma.checklistTemplate.findMany({ where: { tab, active: true, frequency: 'DAILY' }, select: { id: true } });
  if (templates.length === 0) return 0;

  const { timeZone } = await currentPeriods(now);
  const runs = await prisma.checklistRun.findMany({
    where: { templateId: { in: templates.map((template) => template.id) }, done: true, periodKey: { startsWith: 'd:' } },
    select: { templateId: true, periodKey: true },
  });
  const byDay = new Map<string, Set<string>>();
  for (const run of runs) {
    const day = run.periodKey.slice(2);
    const set = byDay.get(day) ?? new Set<string>();
    set.add(run.templateId);
    byDay.set(day, set);
  }

  let streak = 0;
  for (let offset = 0; offset < 365; offset++) {
    const date = new Date(now.getTime() - offset * 86_400_000);
    const dayKey = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);
    const done = byDay.get(dayKey)?.size ?? 0;
    if (done >= templates.length) streak++;
    else if (offset > 0) break;
    else continue; // today may still be in progress
  }
  return streak;
}

/** Weekly and monthly history for the checklist tab. */
export async function checklistHistory(tab: GrowthTab, weeks = 8): Promise<{ label: string; done: number; total: number }[]> {
  const templates = await prisma.checklistTemplate.findMany({ where: { tab, active: true }, select: { id: true, frequency: true } });
  const total = templates.filter((template) => template.frequency === 'DAILY' || template.frequency === 'WEEKLY').length;
  const now = new Date();
  const out: { label: string; done: number; total: number }[] = [];

  for (let index = 0; index < weeks; index++) {
    const date = new Date(now.getTime() - index * 7 * 86_400_000);
    const dateKey = date.toISOString().slice(0, 10);
    const week = isoWeekKey(dateKey);
    const done = await prisma.checklistRun.count({
      where: {
        done: true,
        templateId: { in: templates.map((template) => template.id) },
        OR: [{ periodKey: periodKey('WEEKLY', dateKey) }, { periodKey: { startsWith: `d:${dateKey.slice(0, 8)}` } }],
      },
    });
    out.push({ label: week, done, total: total * 7 });
  }
  return out.reverse();
}
