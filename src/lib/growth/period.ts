import { getSiteSettings } from '@/lib/site-settings';
import type { ChecklistFrequency } from '@/generated/prisma/enums';

/** Local calendar helpers for the growth tabs, in the site's timezone. */

export function localParts(date: Date, timeZone: string): { year: number; month: number; day: number; hour: number } {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    hour12: false,
  }).formatToParts(date);
  const get = (type: string) => Number(parts.find((part) => part.type === type)?.value ?? 0);
  return { year: get('year'), month: get('month'), day: get('day'), hour: get('hour') };
}

export function localDateKey(date: Date, timeZone: string): string {
  const { year, month, day } = localParts(date, timeZone);
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/** ISO week key, e.g. 2026-W39. */
export function isoWeekKey(dateKey: string): string {
  const date = new Date(`${dateKey}T00:00:00Z`);
  const day = date.getUTCDay() || 7;
  date.setUTCDate(date.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(date.getUTCFullYear(), 0, 1));
  const week = Math.ceil(((date.getTime() - yearStart.getTime()) / 86_400_000 + 1) / 7);
  return `${date.getUTCFullYear()}-W${String(week).padStart(2, '0')}`;
}

export function periodKey(frequency: ChecklistFrequency, dateKey: string): string {
  switch (frequency) {
    case 'DAILY':
      return `d:${dateKey}`;
    case 'WEEKLY':
      return `w:${isoWeekKey(dateKey)}`;
    case 'MONTHLY':
      return `m:${dateKey.slice(0, 7)}`;
    default:
      return 'launch';
  }
}

export async function siteTimezone(): Promise<string> {
  const settings = await getSiteSettings().catch(() => null);
  return settings?.timezone || 'UTC';
}

/** Today's local date key plus the period keys every frequency maps to. */
export async function currentPeriods(now: Date = new Date()): Promise<{
  timeZone: string;
  dateKey: string;
  keys: Record<ChecklistFrequency, string>;
}> {
  const timeZone = await siteTimezone();
  const dateKey = localDateKey(now, timeZone);
  return {
    timeZone,
    dateKey,
    keys: {
      DAILY: periodKey('DAILY', dateKey),
      WEEKLY: periodKey('WEEKLY', dateKey),
      MONTHLY: periodKey('MONTHLY', dateKey),
      LAUNCH: 'launch',
    },
  };
}

/** UTC range covering a local date, for "what happened today" queries. */
export function localDayRange(dateKey: string, timeZone: string): { start: Date; end: Date } {
  // Good enough for reporting: find the instant whose local date flips.
  const guess = new Date(`${dateKey}T12:00:00Z`);
  let start = new Date(guess);
  for (let i = 0; i < 36; i++) {
    const back = new Date(start.getTime() - 3_600_000);
    if (localDateKey(back, timeZone) !== dateKey) break;
    start = back;
  }
  let end = new Date(guess);
  for (let i = 0; i < 36; i++) {
    const forward = new Date(end.getTime() + 3_600_000);
    if (localDateKey(forward, timeZone) !== dateKey) break;
    end = forward;
  }
  return { start, end: new Date(end.getTime() + 3_600_000) };
}
