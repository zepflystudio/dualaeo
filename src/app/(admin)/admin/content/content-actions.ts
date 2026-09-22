'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { writeAuditLog } from '@/lib/audit';
import { prisma } from '@/lib/db';
import { lintMarkdown, toLintDocument } from '@/lib/content/lint';
import { normalizePath } from '@/lib/content/pages';
import { movePage, publishPage, recordRevision, revalidateContent } from '@/lib/content/publish';
import { renderMarkdown } from '@/lib/content/markdown';
import { canPublish } from '@/lib/seo/brief';
import { parseCsv } from '@/lib/growth/csv';
import { requireRole } from '@/lib/session';

export type ActionResult = { ok: boolean; message: string; data?: unknown };

const pageSchema = z.object({
  id: z.string().optional(),
  type: z.enum([
    'HOME',
    'CORE',
    'SERVICE',
    'TOOL',
    'INDUSTRY',
    'COUNTRY',
    'CITY',
    'INDUSTRY_CITY',
    'GUIDE',
    'BLOG',
    'ALTERNATIVE',
    'REPORT',
    'HUB',
    'LEGAL',
  ]),
  path: z.string().trim().min(1).max(200),
  title: z.string().trim().min(2).max(200),
  metaTitle: z.string().trim().max(60).default(''),
  metaDescription: z.string().trim().max(200).default(''),
  h1: z.string().trim().max(200).default(''),
  summary: z.string().trim().max(400).default(''),
  primaryKeyword: z.string().trim().max(120).default(''),
  secondaryKeywords: z.string().trim().max(500).default(''),
  intent: z.string().trim().max(60).default(''),
  bodyMd: z.string().max(200_000).default(''),
  faq: z.string().max(20_000).default(''),
  schemaTypes: z.string().trim().max(300).default(''),
  canonical: z.string().trim().max(300).default(''),
  authorId: z.string().trim().max(60).default(''),
  scheduledAt: z.string().trim().max(40).default(''),
  humanReviewed: z.boolean().default(false),
  indexable: z.boolean().default(true),
  note: z.string().trim().max(300).default(''),
});

function parseFaq(value: string): { q: string; a: string }[] {
  return value
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const [question, ...rest] = line.split('|');
      return { q: question.trim(), a: rest.join('|').trim() };
    })
    .filter((item) => item.q && item.a);
}

/** Saves a page, lints it and records a revision. Publishing is a separate step. */
export async function savePageAction(input: unknown): Promise<ActionResult> {
  const admin = await requireRole(['SUPER_ADMIN']);
  const parsed = pageSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? 'Check the form.' };

  const data = parsed.data;
  const path = normalizePath(data.path);
  const faq = parseFaq(data.faq);
  const secondaryKeywords = data.secondaryKeywords.split(',').map((value) => value.trim()).filter(Boolean);
  const schemaTypes = data.schemaTypes.split(',').map((value) => value.trim()).filter(Boolean);

  const lint = await lintMarkdown(
    toLintDocument(
      {
        type: data.type,
        slug: path.split('/').filter(Boolean).pop() ?? 'home',
        path,
        status: 'DRAFT',
        metaTitle: data.metaTitle || data.title,
        metaDescription: data.metaDescription,
        h1: data.h1 || data.title,
        primaryKeyword: data.primaryKeyword,
        faq,
      },
      data.bodyMd,
    ),
  );

  const fields = {
    type: data.type,
    slug: path.split('/').filter(Boolean).pop() ?? 'home',
    title: data.title,
    metaTitle: data.metaTitle,
    metaDescription: data.metaDescription,
    h1: data.h1,
    summary: data.summary,
    primaryKeyword: data.primaryKeyword,
    secondaryKeywords,
    intent: data.intent,
    bodyMd: data.bodyMd,
    faq,
    schemaTypes,
    canonical: data.canonical || null,
    authorId: data.authorId || null,
    humanReviewed: data.humanReviewed,
    indexable: data.indexable,
    reviewedById: data.humanReviewed ? admin.id : null,
    scheduledAt: data.scheduledAt ? new Date(data.scheduledAt) : null,
    lintScore: lint.score,
    lintReport: { errors: lint.errors, warns: lint.warns, ran: lint.ran },
    editedInAdmin: true,
  };

  let pageId = data.id ?? '';
  if (pageId) {
    const before = await prisma.contentPage.findUniqueOrThrow({ where: { id: pageId } });
    await recordRevision(pageId, admin.id, data.note || 'Admin edit');
    await prisma.contentPage.update({ where: { id: pageId }, data: fields });
    if (before.path !== path) await movePage(pageId, path);
  } else {
    const created = await prisma.contentPage.create({ data: { ...fields, path, status: 'DRAFT' } });
    pageId = created.id;
  }

  await revalidateContent([path]);
  await writeAuditLog({ actorId: admin.id, action: 'content.save', entity: 'page', entityId: pageId, diff: { path, lint: lint.score } });
  revalidatePath('/admin/content');
  revalidatePath(`/admin/content/${pageId}`);
  return { ok: true, message: `Saved. Lint ${lint.score}/100${lint.pass ? '' : ' (not passing)'}.`, data: { id: pageId, lint } };
}

export async function publishPageAction(input: unknown): Promise<ActionResult> {
  const admin = await requireRole(['SUPER_ADMIN']);
  const parsed = z.object({ id: z.string().min(1) }).safeParse(input);
  if (!parsed.success) return { ok: false, message: 'Invalid page.' };

  const page = await prisma.contentPage.findUniqueOrThrow({ where: { id: parsed.data.id } });
  const gate = canPublish(page);
  if (!gate.ok) return { ok: false, message: gate.reason };

  const result = await publishPage(page.id);
  await writeAuditLog({ actorId: admin.id, action: 'content.publish', entity: 'page', entityId: page.id, diff: { status: result.status } });
  revalidatePath('/admin/content');
  revalidatePath(`/admin/content/${page.id}`);
  return { ok: true, message: `Published as ${result.status}.` };
}

export async function restoreRevisionAction(input: unknown): Promise<ActionResult> {
  const admin = await requireRole(['SUPER_ADMIN']);
  const parsed = z.object({ revisionId: z.string().min(1) }).safeParse(input);
  if (!parsed.success) return { ok: false, message: 'Invalid revision.' };

  const revision = await prisma.contentRevision.findUniqueOrThrow({ where: { id: parsed.data.revisionId } });
  await recordRevision(revision.pageId, admin.id, 'Before restore');
  await prisma.contentPage.update({ where: { id: revision.pageId }, data: { bodyMd: revision.bodyMd, editedInAdmin: true } });
  revalidatePath(`/admin/content/${revision.pageId}`);
  return { ok: true, message: 'Restored.' };
}

export async function previewMarkdownAction(input: unknown): Promise<ActionResult> {
  await requireRole(['SUPER_ADMIN']);
  const parsed = z.object({ markdown: z.string().max(200_000) }).safeParse(input);
  if (!parsed.success) return { ok: false, message: 'Nothing to preview.' };
  return { ok: true, message: 'Rendered.', data: renderMarkdown(parsed.data.markdown) };
}

export async function bulkPageAction(input: unknown): Promise<ActionResult> {
  const admin = await requireRole(['SUPER_ADMIN']);
  const parsed = z.object({ ids: z.array(z.string()).min(1), operation: z.enum(['publish', 'noindex', 'archive']) }).safeParse(input);
  if (!parsed.success) return { ok: false, message: 'Select at least one page.' };

  let done = 0;
  for (const id of parsed.data.ids) {
    const page = await prisma.contentPage.findUnique({ where: { id } });
    if (!page) continue;
    if (parsed.data.operation === 'publish') {
      if (!canPublish(page).ok) continue;
      await publishPage(id);
    } else if (parsed.data.operation === 'noindex') {
      await prisma.contentPage.update({ where: { id }, data: { indexable: false } });
    } else {
      await prisma.contentPage.update({ where: { id }, data: { status: 'ARCHIVED', indexable: false } });
    }
    done++;
  }

  await revalidateContent([]);
  await writeAuditLog({ actorId: admin.id, action: `content.bulk.${parsed.data.operation}`, entity: 'page', entityId: '', diff: { done } });
  revalidatePath('/admin/seo/pages');
  revalidatePath('/admin/content');
  return { ok: true, message: `${done} page(s) updated.` };
}

export async function importKeywordsAction(input: unknown): Promise<ActionResult> {
  await requireRole(['SUPER_ADMIN']);
  const parsed = z.object({ csv: z.string().min(5).max(500_000) }).safeParse(input);
  if (!parsed.success) return { ok: false, message: 'Paste a CSV.' };

  const rows = parseCsv(parsed.data.csv);
  let imported = 0;
  for (const row of rows) {
    const term = (row.keyword ?? row.term ?? '').trim();
    if (!term) continue;
    const marketCode = (row.market || 'US').toUpperCase();
    const targetPath = row.target_path || null;
    const page = targetPath ? await prisma.contentPage.findUnique({ where: { path: targetPath }, select: { id: true } }) : null;
    await prisma.keyword.upsert({
      where: { term_marketCode: { term, marketCode } },
      create: {
        term,
        cluster: row.cluster ?? '',
        intent: row.intent ?? '',
        marketCode,
        estVolume: row.est_monthly_volume ?? '',
        priority: row.priority || 'Medium',
        targetPath,
        targetPageId: page?.id ?? null,
      },
      update: { cluster: row.cluster ?? '', priority: row.priority || 'Medium', targetPath, targetPageId: page?.id ?? null },
    });
    imported++;
  }

  revalidatePath('/admin/seo/keywords');
  return { ok: true, message: `Imported ${imported} keywords.` };
}

export async function saveRedirectAction(input: unknown): Promise<ActionResult> {
  await requireRole(['SUPER_ADMIN']);
  const parsed = z
    .object({
      from: z.string().trim().regex(/^\//, 'From must start with a slash.'),
      to: z.string().trim().min(1),
      code: z.coerce.number().int().refine((value) => [301, 302, 410].includes(value), 'Use 301, 302 or 410.'),
    })
    .safeParse(input);
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? 'Check the form.' };

  const { from, to, code } = parsed.data;
  await prisma.redirect.upsert({
    where: { from: normalizePath(from) },
    create: { from: normalizePath(from), to, code },
    update: { to, code },
  });
  const { clearRoutingTable } = await import('@/lib/seo/routing');
  clearRoutingTable();
  revalidatePath('/admin/seo/redirects');
  return { ok: true, message: 'Saved.' };
}

export async function deleteRedirectAction(input: unknown): Promise<ActionResult> {
  await requireRole(['SUPER_ADMIN']);
  const parsed = z.object({ id: z.string().min(1) }).safeParse(input);
  if (!parsed.success) return { ok: false, message: 'Invalid redirect.' };
  await prisma.redirect.delete({ where: { id: parsed.data.id } });
  const { clearRoutingTable } = await import('@/lib/seo/routing');
  clearRoutingTable();
  revalidatePath('/admin/seo/redirects');
  return { ok: true, message: 'Removed.' };
}

export async function saveAuthorAction(input: unknown): Promise<ActionResult> {
  await requireRole(['SUPER_ADMIN']);
  const parsed = z
    .object({
      userId: z.string().min(1),
      authorSlug: z.string().trim().regex(/^[a-z0-9-]*$/, 'Lowercase letters, numbers and dashes.').max(60),
      jobTitle: z.string().trim().max(120).default(''),
      bio: z.string().trim().max(2000).default(''),
      linkedinUrl: z.string().trim().max(300).default(''),
    })
    .safeParse(input);
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? 'Check the form.' };

  const { userId, authorSlug, ...rest } = parsed.data;
  await prisma.user.update({
    where: { id: userId },
    data: { ...rest, authorSlug: authorSlug || null },
  });
  revalidatePath('/admin/content/authors');
  return { ok: true, message: 'Saved.' };
}
