import { prisma } from '@/lib/db';
import { sendTemplate } from '@/lib/email';
import { appUrl } from '@/lib/env';
import { getSetting, setSetting } from '@/lib/settings';
import { localParts, siteTimezone } from './period';
import { buildToday } from './today';

/**
 * The 08:00 daily digest (spec 14.2). The job runs hourly and this function
 * decides whether it is 08:00 where the business is, and whether today's
 * digest has already gone out.
 */
export async function sendDailyDigest(now: Date = new Date()): Promise<{ sent: number; skipped: string }> {
  const timeZone = await siteTimezone();
  const { hour, year, month, day } = localParts(now, timeZone);
  const dateKey = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;

  if (hour !== 8) return { sent: 0, skipped: `local hour is ${hour}` };
  const last = await getSetting<string>('daily_digest_sent', '');
  if (last === dateKey) return { sent: 0, skipped: 'already sent today' };

  const admins = await prisma.user.findMany({ where: { role: 'SUPER_ADMIN' }, select: { email: true } });
  if (admins.length === 0) return { sent: 0, skipped: 'no super admins' };

  const today = await buildToday(now);
  const dateLabel = new Intl.DateTimeFormat('en-GB', { timeZone, dateStyle: 'long' }).format(now);

  for (const admin of admins) {
    await sendTemplate({
      to: admin.email,
      template: 'daily-digest',
      payload: {
        dateLabel,
        sections: today.sections.map((section) => ({
          title: section.title,
          items: section.rows.slice(0, 6).map((row) => (row.detail ? `${row.label} — ${row.detail}` : row.label)),
        })),
        kpis: today.kpis.map((kpi) => ({ label: kpi.label, value: kpi.value })),
        todayUrl: `${appUrl()}/admin/today`,
      },
    });
  }

  await setSetting('daily_digest_sent', dateKey);
  return { sent: admins.length, skipped: '' };
}
