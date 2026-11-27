'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { setChecklistItem } from '@/lib/checklists';
import { writeAuditLog } from '@/lib/audit';
import { prisma } from '@/lib/db';
import { enqueue } from '@/jobs/boss';
import { QUEUES } from '@/jobs/queues';
import { seedGrowth } from '@/lib/growth/seed';
import { ensureManualLaunchItems } from '@/lib/growth/launch';
import { importProspects, exportProspects, lightScanProspect, setOutboundSettings, suppress } from '@/lib/marketing/prospects';
import { generateText } from '@/lib/ai/text';
import { getSetting, setSetting } from '@/lib/settings';
import { requireRole } from '@/lib/session';

export type ActionResult = { ok: boolean; message: string; data?: unknown };

/** Ticks or unticks a checklist item for the current period. */
export async function toggleChecklistAction(input: unknown): Promise<ActionResult> {
  const admin = await requireRole(['SUPER_ADMIN']);
  const parsed = z.object({ templateId: z.string().min(1), done: z.boolean(), note: z.string().max(500).optional() }).safeParse(input);
  if (!parsed.success) return { ok: false, message: 'Invalid item.' };

  await setChecklistItem({ templateId: parsed.data.templateId, done: parsed.data.done, userId: admin.id, note: parsed.data.note });
  revalidatePath('/admin/seo/checklist');
  revalidatePath('/admin/marketing');
  revalidatePath('/admin/today');
  revalidatePath('/admin/launch');
  return { ok: true, message: parsed.data.done ? 'Ticked.' : 'Unticked.' };
}

/** Re-runs the playbook seeds (idempotent). */
export async function seedGrowthAction(): Promise<ActionResult> {
  const admin = await requireRole(['SUPER_ADMIN']);
  const counts = await seedGrowth();
  await ensureManualLaunchItems();
  await writeAuditLog({ actorId: admin.id, action: 'growth.seed', entity: 'growth', entityId: 'playbooks', diff: counts });
  revalidatePath('/admin/seo/checklist');
  revalidatePath('/admin/marketing');
  return { ok: true, message: `Seeded: ${Object.entries(counts).map(([key, value]) => `${key} ${value}`).join(', ')}` };
}

const calendarSchema = z.object({
  id: z.string().optional(),
  title: z.string().trim().min(3).max(160),
  type: z.enum(['HOME', 'CORE', 'SERVICE', 'TOOL', 'INDUSTRY', 'COUNTRY', 'CITY', 'INDUSTRY_CITY', 'GUIDE', 'BLOG', 'ALTERNATIVE', 'REPORT', 'HUB', 'LEGAL']),
  path: z.string().trim().regex(/^\/[a-z0-9/-]*$/, 'Path must start with a slash.'),
  primaryKeyword: z.string().trim().max(120).default(''),
  angle: z.string().trim().max(500).default(''),
  dueDate: z.string().trim().optional(),
  status: z.enum(['IDEA', 'BRIEFED', 'DRAFTING', 'REVIEW', 'SCHEDULED', 'PUBLISHED']).optional(),
});

export async function saveCalendarItemAction(input: unknown): Promise<ActionResult> {
  await requireRole(['SUPER_ADMIN']);
  const parsed = calendarSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? 'Check the form.' };

  const { id, dueDate, ...rest } = parsed.data;
  const data = {
    ...rest,
    slug: rest.path.split('/').filter(Boolean).pop() ?? '',
    dueDate: dueDate ? new Date(dueDate) : null,
  };
  if (id) await prisma.contentCalendarItem.update({ where: { id }, data });
  else await prisma.contentCalendarItem.create({ data });

  revalidatePath('/admin/seo/calendar');
  return { ok: true, message: 'Saved.' };
}

export async function deleteCalendarItemAction(input: unknown): Promise<ActionResult> {
  await requireRole(['SUPER_ADMIN']);
  const parsed = z.object({ id: z.string().min(1) }).safeParse(input);
  if (!parsed.success) return { ok: false, message: 'Invalid item.' };
  await prisma.contentCalendarItem.delete({ where: { id: parsed.data.id } });
  revalidatePath('/admin/seo/calendar');
  return { ok: true, message: 'Removed.' };
}

/** Queues Research & brief, optionally followed by an AI draft. */
export async function briefCalendarItemAction(input: unknown): Promise<ActionResult> {
  const admin = await requireRole(['SUPER_ADMIN']);
  const parsed = z.object({ itemId: z.string().min(1), draft: z.boolean().default(false) }).safeParse(input);
  if (!parsed.success) return { ok: false, message: 'Invalid item.' };

  await enqueue(
    QUEUES.seoBrief,
    { itemId: parsed.data.itemId, userId: admin.id, draft: parsed.data.draft },
    { singletonKey: `brief:${parsed.data.itemId}:${parsed.data.draft ? 'draft' : 'brief'}` },
  );
  revalidatePath(`/admin/seo/calendar/${parsed.data.itemId}`);
  return { ok: true, message: parsed.data.draft ? 'Brief and draft queued.' : 'Brief queued.' };
}

/** Runs a growth job now (audit, opportunities, GSC sync, backlinks, nurture). */
export async function runGrowthJobAction(input: unknown): Promise<ActionResult> {
  const admin = await requireRole(['SUPER_ADMIN']);
  const parsed = z
    .object({ queue: z.enum(['seo-audit', 'seo-opportunities', 'gsc-sync', 'pagespeed', 'backlink-verify', 'lead-nurture', 'daily-digest']) })
    .safeParse(input);
  if (!parsed.success) return { ok: false, message: 'Unknown job.' };

  await enqueue(parsed.data.queue, {} as never, { singletonKey: `manual:${parsed.data.queue}:${Date.now()}` });
  await writeAuditLog({ actorId: admin.id, action: 'growth.job', entity: 'job', entityId: parsed.data.queue });
  return { ok: true, message: `${parsed.data.queue} queued.` };
}

// ───────────────────────────── marketing ─────────────────────────────

export async function saveMarketingTaskAction(input: unknown): Promise<ActionResult> {
  await requireRole(['SUPER_ADMIN']);
  const parsed = z
    .object({
      id: z.string().optional(),
      title: z.string().trim().min(3).max(200),
      channel: z.string().trim().max(60).default(''),
      status: z.enum(['TODO', 'DOING', 'DONE', 'SKIPPED']).default('TODO'),
      dueDate: z.string().trim().optional(),
      link: z.string().trim().max(400).default(''),
      notes: z.string().trim().max(2000).default(''),
    })
    .safeParse(input);
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? 'Check the form.' };

  const { id, dueDate, ...rest } = parsed.data;
  const data = { ...rest, dueDate: dueDate ? new Date(dueDate) : null };
  if (id) await prisma.marketingTask.update({ where: { id }, data });
  else await prisma.marketingTask.create({ data });
  revalidatePath('/admin/marketing/tasks');
  return { ok: true, message: 'Saved.' };
}

export async function saveDirectoryAction(input: unknown): Promise<ActionResult> {
  await requireRole(['SUPER_ADMIN']);
  const parsed = z
    .object({
      id: z.string().min(1),
      status: z.enum(['NOT_STARTED', 'SUBMITTED', 'LIVE', 'REJECTED']),
      listingUrl: z.string().trim().max(400).default(''),
      uniqueDescription: z.string().trim().max(2000).default(''),
      notes: z.string().trim().max(2000).optional(),
    })
    .safeParse(input);
  if (!parsed.success) return { ok: false, message: 'Check the form.' };

  const { id, status, ...rest } = parsed.data;
  await prisma.directory.update({
    where: { id },
    data: { ...rest, status, submittedAt: status === 'NOT_STARTED' ? null : new Date() },
  });
  revalidatePath('/admin/marketing/directories');
  return { ok: true, message: 'Saved.' };
}

/** Writes a unique listing description with the cheap model and our writing rules. */
export async function describeDirectoryAction(input: unknown): Promise<ActionResult> {
  const admin = await requireRole(['SUPER_ADMIN']);
  const parsed = z.object({ id: z.string().min(1) }).safeParse(input);
  if (!parsed.success) return { ok: false, message: 'Invalid directory.' };

  const directory = await prisma.directory.findUniqueOrThrow({ where: { id: parsed.data.id } });
  const rules = await getSetting<string>('writing_rules', '');
  const site = await prisma.siteSetting.findUnique({ where: { id: 'default' } });
  const brand = site?.brandName ?? 'BrandStudio360';

  const result = await generateText({
    kind: 'CONTENT',
    attribution: { userId: admin.id },
    maxTokens: 400,
    mock: `${brand} checks whether ChatGPT, Perplexity and Google's AI answers recommend a business, shows who they name instead, and fixes what stops them. Free check, no account needed.`,
    system: rules || 'Write plainly. No hype, no invented facts.',
    prompt: [
      `Write a listing description for ${brand} on ${directory.name} (${directory.category}).`,
      'Two or three sentences, plain language, no superlatives, no invented numbers.',
      'It must be different from any generic boilerplate: mention what the free check does and who it is for.',
    ].join('\n'),
  });

  await prisma.directory.update({ where: { id: directory.id }, data: { uniqueDescription: result.text.trim() } });
  revalidatePath('/admin/marketing/directories');
  return { ok: true, message: 'Description written.' };
}

export async function saveBacklinkAction(input: unknown): Promise<ActionResult> {
  await requireRole(['SUPER_ADMIN']);
  const parsed = z
    .object({
      sourceUrl: z.url(),
      targetPath: z.string().trim().default('/'),
      anchor: z.string().trim().max(200).default(''),
      type: z.string().trim().max(60).default(''),
    })
    .safeParse(input);
  if (!parsed.success) return { ok: false, message: 'Enter a valid source URL.' };

  const { sourceUrl, targetPath, ...rest } = parsed.data;
  await prisma.backlink.upsert({
    where: { sourceUrl_targetPath: { sourceUrl, targetPath } },
    create: { sourceUrl, targetPath, ...rest },
    update: rest,
  });
  revalidatePath('/admin/marketing/backlinks');
  return { ok: true, message: 'Saved.' };
}

export async function saveUtmLinkAction(input: unknown): Promise<ActionResult> {
  const admin = await requireRole(['SUPER_ADMIN']);
  const parsed = z
    .object({
      name: z.string().trim().min(2).max(120),
      url: z.url(),
      source: z.string().trim().min(1).max(60),
      medium: z.string().trim().min(1).max(60),
      campaign: z.string().trim().min(1).max(60),
      content: z.string().trim().max(60).default(''),
      term: z.string().trim().max(60).default(''),
    })
    .safeParse(input);
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? 'Check the form.' };

  await prisma.utmLink.create({ data: { ...parsed.data, createdById: admin.id } });
  revalidatePath('/admin/marketing/utm');
  return { ok: true, message: 'Saved.' };
}

export async function importProspectsAction(input: unknown): Promise<ActionResult> {
  await requireRole(['SUPER_ADMIN']);
  const parsed = z.object({ csv: z.string().min(10).max(500_000), source: z.string().trim().max(60).default('import') }).safeParse(input);
  if (!parsed.success) return { ok: false, message: 'Paste a CSV with business, website, email columns.' };

  const result = await importProspects(parsed.data.csv, parsed.data.source);
  revalidatePath('/admin/marketing/prospects');
  return { ok: true, message: `Imported ${result.imported}, skipped ${result.skipped}.` };
}

export async function scanProspectAction(input: unknown): Promise<ActionResult> {
  await requireRole(['SUPER_ADMIN']);
  const parsed = z.object({ id: z.string().min(1) }).safeParse(input);
  if (!parsed.success) return { ok: false, message: 'Invalid prospect.' };
  const result = await lightScanProspect(parsed.data.id);
  revalidatePath('/admin/marketing/prospects');
  return { ok: true, message: 'Light scan queued.', data: result };
}

export async function exportProspectsAction(): Promise<ActionResult> {
  await requireRole(['SUPER_ADMIN']);
  const csv = await exportProspects();
  revalidatePath('/admin/marketing/prospects');
  return { ok: true, message: 'Exported.', data: csv };
}

export async function suppressProspectAction(input: unknown): Promise<ActionResult> {
  await requireRole(['SUPER_ADMIN']);
  const parsed = z.object({ email: z.email(), reason: z.string().trim().max(200).default('opt-out') }).safeParse(input);
  if (!parsed.success) return { ok: false, message: 'Enter a valid email.' };
  await suppress(parsed.data.email, parsed.data.reason);
  revalidatePath('/admin/marketing/prospects');
  return { ok: true, message: 'Suppressed.' };
}

export async function saveOutboundSettingsAction(input: unknown): Promise<ActionResult> {
  await requireRole(['SUPER_ADMIN']);
  const parsed = z.object({ markets: z.record(z.string(), z.boolean()), note: z.string().max(1000).default('') }).safeParse(input);
  if (!parsed.success) return { ok: false, message: 'Invalid settings.' };
  await setOutboundSettings(parsed.data);
  revalidatePath('/admin/marketing/prospects');
  return { ok: true, message: 'Saved.' };
}

// ───────────────────────────── pipeline ─────────────────────────────

export async function saveDealAction(input: unknown): Promise<ActionResult> {
  const admin = await requireRole(['SUPER_ADMIN']);
  const parsed = z
    .object({
      id: z.string().optional(),
      title: z.string().trim().min(2).max(160),
      leadId: z.string().trim().optional(),
      stage: z.enum(['NEW', 'CONTACTED', 'CALL_BOOKED', 'PROPOSAL', 'WON', 'LOST']).default('NEW'),
      planSlug: z.string().trim().max(40).default(''),
      value: z.coerce.number().min(0).max(1_000_000).optional(),
      currency: z.string().trim().length(3).default('USD'),
      nextStep: z.string().trim().max(200).default(''),
      nextStepAt: z.string().trim().optional(),
      lostReason: z.string().trim().max(200).default(''),
      notes: z.string().trim().max(4000).default(''),
    })
    .safeParse(input);
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? 'Check the form.' };

  const { id, nextStepAt, value, leadId, ...rest } = parsed.data;
  const data = {
    ...rest,
    ownerId: admin.id,
    leadId: leadId || null,
    value: value ?? null,
    nextStepAt: nextStepAt ? new Date(nextStepAt) : null,
  };
  if (id) await prisma.deal.update({ where: { id }, data });
  else await prisma.deal.create({ data });
  revalidatePath('/admin/pipeline');
  return { ok: true, message: 'Saved.' };
}

export async function stopNurtureAction(input: unknown): Promise<ActionResult> {
  await requireRole(['SUPER_ADMIN']);
  const parsed = z.object({ leadId: z.string().min(1), reason: z.string().trim().max(200).default('replied') }).safeParse(input);
  if (!parsed.success) return { ok: false, message: 'Invalid lead.' };
  const { stopNurture } = await import('@/lib/leads/nurture');
  await stopNurture(parsed.data.leadId, parsed.data.reason);
  revalidatePath('/admin/pipeline');
  return { ok: true, message: 'Nurture stopped.' };
}

// ───────────────────────────── goals ─────────────────────────────

export async function saveGoalAction(input: unknown): Promise<ActionResult> {
  await requireRole(['SUPER_ADMIN']);
  const parsed = z
    .object({
      id: z.string().optional(),
      metric: z.enum(['MRR', 'ACTIVE_SUBS', 'FREE_CHECKS_WEEK', 'PAGES_PUBLISHED', 'DIRECTORIES_LIVE', 'BACKLINKS_LIVE', 'GSC_CLICKS']),
      target: z.coerce.number().min(0).max(10_000_000),
      periodStart: z.string().min(4),
      periodEnd: z.string().min(4),
    })
    .safeParse(input);
  if (!parsed.success) return { ok: false, message: 'Check the form.' };

  const { id, metric, target, periodStart, periodEnd } = parsed.data;
  const data = { metric, target, periodStart: new Date(periodStart), periodEnd: new Date(periodEnd) };
  if (id) await prisma.goal.update({ where: { id }, data });
  else
    await prisma.goal.upsert({
      where: { metric_periodStart: { metric, periodStart: data.periodStart } },
      create: data,
      update: { target, periodEnd: data.periodEnd },
    });
  revalidatePath('/admin/goals');
  return { ok: true, message: 'Saved.' };
}

// ───────────────────────────── settings ─────────────────────────────

export async function saveEditableDocAction(input: unknown): Promise<ActionResult> {
  const admin = await requireRole(['SUPER_ADMIN']);
  const parsed = z
    .object({ key: z.enum(['writing_rules', 'seo_playbook', 'marketing_playbook', 'banned_phrases']), value: z.string().max(200_000) })
    .safeParse(input);
  if (!parsed.success) return { ok: false, message: 'Invalid document.' };

  await setSetting(parsed.data.key, parsed.data.value);
  await writeAuditLog({ actorId: admin.id, action: 'settings.doc', entity: 'setting', entityId: parsed.data.key });
  revalidatePath('/admin/settings');
  revalidatePath('/admin/seo/playbook');
  revalidatePath('/admin/marketing/playbook');
  return { ok: true, message: 'Saved.' };
}
