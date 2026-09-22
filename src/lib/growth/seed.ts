import fs from 'node:fs/promises';
import path from 'node:path';
import { prisma } from '@/lib/db';
import { setSetting } from '@/lib/settings';
import { getSiteSettings } from '@/lib/site-settings';
import { parseCsv, parseMarkdownTable } from './csv';
import type { ChecklistFrequency, ContentType, GrowthTab } from '@/generated/prisma/enums';

/**
 * Seeds the growth tabs from `docs/playbooks/*` (spec 14, playbooks/README).
 * Idempotent: every row upserts on its natural key, so rerunning is safe and
 * admin edits to status fields are kept.
 */

const DOCS = path.join(process.cwd(), 'docs');

async function readDoc(relative: string): Promise<string | null> {
  try {
    return await fs.readFile(path.join(DOCS, relative), 'utf8');
  } catch {
    return null;
  }
}

function addDays(from: Date, days: number): Date {
  const date = new Date(from);
  date.setUTCDate(date.getUTCDate() + days);
  return date;
}

function parseNumber(value: string): number {
  return Number(value.replace(/[^0-9.]/g, '')) || 0;
}

export async function seedGrowth(): Promise<Record<string, number>> {
  const counts: Record<string, number> = {};
  const settings = await getSiteSettings().catch(() => null);
  const launchDate = settings?.launchDate ?? new Date();

  // Editable docs, used by the playbook tabs and the AI draft prompt.
  for (const [key, file] of [
    ['seo_playbook', 'playbooks/SEO_PLAYBOOK.md'],
    ['marketing_playbook', 'playbooks/MARKETING_PLAYBOOK.md'],
    ['writing_rules', 'content/WRITING_RULES.md'],
    ['banned_phrases', 'content/banned-phrases.txt'],
  ] as const) {
    const text = await readDoc(file);
    if (text === null) continue;
    const existing = await prisma.appSetting.findUnique({ where: { key } });
    if (!existing) await setSetting(key, text);
    counts[key] = 1;
  }

  const checklists = await readDoc('playbooks/checklists.csv');
  if (checklists) {
    const rows = parseCsv(checklists);
    let order = 0;
    for (const row of rows) {
      const tab = row.tab?.toUpperCase() as GrowthTab;
      const frequency = row.frequency?.toUpperCase() as ChecklistFrequency;
      if (!tab || !frequency || !row.title) continue;
      await prisma.checklistTemplate.upsert({
        where: { tab_title: { tab, title: row.title } },
        create: {
          tab,
          frequency,
          title: row.title,
          detail: row.detail ?? '',
          autoCheckKey: row.auto_check_key || null,
          order: order++,
        },
        update: { frequency, detail: row.detail ?? '', autoCheckKey: row.auto_check_key || null, order: order++ },
      });
    }
    counts.checklistTemplates = rows.length;
  }

  const calendar = await readDoc('playbooks/content-calendar.csv');
  if (calendar) {
    const rows = parseCsv(calendar);
    for (const row of rows) {
      const type = row.type?.toUpperCase() as ContentType;
      if (!type || !row.title) continue;
      const dayOffset = Number(row.day_offset) || 0;
      const slug = (row.path ?? '').split('/').filter(Boolean).pop() ?? '';
      const existing = await prisma.contentCalendarItem.findFirst({ where: { title: row.title } });
      const data = {
        type,
        slug,
        path: row.path ?? '',
        title: row.title,
        primaryKeyword: row.primary_keyword ?? '',
        angle: row.angle ?? '',
        dayOffset,
        dueDate: addDays(launchDate, dayOffset),
      };
      if (existing) await prisma.contentCalendarItem.update({ where: { id: existing.id }, data: { ...data, status: existing.status } });
      else await prisma.contentCalendarItem.create({ data });
    }
    counts.calendarItems = rows.length;
  }

  const keywords = await readDoc('playbooks/keywords.csv');
  if (keywords) {
    const rows = parseCsv(keywords);
    for (const row of rows) {
      if (!row.keyword) continue;
      const marketCode = (row.market || 'US').toUpperCase();
      const targetPath = row.target_path || null;
      const page = targetPath ? await prisma.contentPage.findUnique({ where: { path: targetPath }, select: { id: true } }) : null;
      await prisma.keyword.upsert({
        where: { term_marketCode: { term: row.keyword, marketCode } },
        create: {
          term: row.keyword,
          cluster: row.cluster ?? '',
          intent: row.intent ?? '',
          marketCode,
          estVolume: row.est_monthly_volume ?? '',
          priority: row.priority || 'Medium',
          targetPath,
          targetPageId: page?.id ?? null,
          notes: row.data_quality ?? '',
        },
        update: {
          cluster: row.cluster ?? '',
          intent: row.intent ?? '',
          estVolume: row.est_monthly_volume ?? '',
          priority: row.priority || 'Medium',
          targetPath,
          targetPageId: page?.id ?? null,
        },
      });
    }
    counts.keywords = rows.length;
  }

  const directories = await readDoc('playbooks/directories.csv');
  if (directories) {
    const rows = parseCsv(directories);
    for (const row of rows) {
      if (!row.name) continue;
      await prisma.directory.upsert({
        where: { name: row.name },
        create: {
          name: row.name,
          url: row.url ?? '',
          category: row.category ?? '',
          pricing: row.pricing ?? '',
          notes: [row.priority ? `Priority: ${row.priority}` : '', row.notes ?? ''].filter(Boolean).join(' · '),
        },
        update: { url: row.url ?? '', category: row.category ?? '', pricing: row.pricing ?? '' },
      });
    }
    counts.directories = rows.length;
  }

  const marketing = await readDoc('playbooks/MARKETING_PLAYBOOK.md');
  if (marketing) {
    const tasks = parseMarkdownTable(marketing, '90-day plan');
    for (const row of tasks) {
      const title = row.Task;
      if (!title) continue;
      const week = Number(row.Week) || 0;
      await prisma.marketingTask.upsert({
        where: { title },
        create: {
          title,
          channel: row.Channel ?? '',
          tags: (row.Tags ?? '').split(',').map((tag) => tag.trim()).filter(Boolean),
          dueDate: addDays(launchDate, week * 7),
        },
        update: { channel: row.Channel ?? '', dueDate: addDays(launchDate, week * 7) },
      });
    }
    counts.marketingTasks = tasks.length;

    const goals = parseMarkdownTable(marketing, 'Goals seed');
    const metrics: [string, 'MRR' | 'ACTIVE_SUBS' | 'FREE_CHECKS_WEEK' | 'DIRECTORIES_LIVE' | 'BACKLINKS_LIVE'][] = [
      ['MRR (USD)', 'MRR'],
      ['Paying subs', 'ACTIVE_SUBS'],
      ['Free checks / week', 'FREE_CHECKS_WEEK'],
      ['Directories live', 'DIRECTORIES_LIVE'],
      ['Backlinks live', 'BACKLINKS_LIVE'],
    ];
    let created = 0;
    for (const row of goals) {
      const month = Number(row.Month);
      if (!month) continue;
      const periodStart = new Date(Date.UTC(launchDate.getUTCFullYear(), launchDate.getUTCMonth() + month - 1, 1));
      const periodEnd = new Date(Date.UTC(periodStart.getUTCFullYear(), periodStart.getUTCMonth() + 1, 0));
      for (const [column, metric] of metrics) {
        const target = parseNumber(row[column] ?? '');
        if (!target) continue;
        await prisma.goal.upsert({
          where: { metric_periodStart: { metric, periodStart } },
          create: { metric, target, periodStart, periodEnd },
          update: {},
        });
        created++;
      }
    }
    counts.goals = created;
  }

  return counts;
}
