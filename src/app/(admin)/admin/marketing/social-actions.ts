'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { writeAuditLog } from '@/lib/audit';
import { prisma } from '@/lib/db';
import { requireRole } from '@/lib/session';

export type ActionResult = { ok: boolean; message: string };

/** Home-page reviews. Nothing here is seeded: an admin types a real one or none shows. */
const testimonialSchema = z.object({
  id: z.string().trim().max(60).optional(),
  quote: z.string().trim().min(10, 'Write the review.').max(600),
  authorName: z.string().trim().min(2, 'Who said it?').max(120),
  authorRole: z.string().trim().max(120).optional(),
  company: z.string().trim().max(120).optional(),
  sourceUrl: z.string().trim().max(300).optional(),
  rating: z.coerce.number().int().min(1).max(5).optional(),
  published: z.boolean().optional(),
  sortOrder: z.coerce.number().int().min(0).max(999).optional(),
});

export async function saveTestimonialAction(input: unknown): Promise<ActionResult> {
  const admin = await requireRole(['SUPER_ADMIN']);
  const parsed = testimonialSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? 'Check the form.' };

  const { id, ...data } = parsed.data;
  const values = {
    quote: data.quote,
    authorName: data.authorName,
    authorRole: data.authorRole ?? '',
    company: data.company ?? '',
    sourceUrl: data.sourceUrl || null,
    rating: data.rating ?? null,
    published: data.published ?? false,
    sortOrder: data.sortOrder ?? 0,
  };

  if (id) await prisma.testimonial.update({ where: { id }, data: values });
  else await prisma.testimonial.create({ data: values });

  await writeAuditLog({ actorId: admin.id, action: 'marketing.testimonial', entity: 'Testimonial', entityId: id ?? '' });
  revalidatePath('/admin/marketing/social');
  revalidatePath('/', 'layout');
  return { ok: true, message: 'Saved.' };
}

export async function deleteTestimonialAction(id: string): Promise<ActionResult> {
  await requireRole(['SUPER_ADMIN']);
  await prisma.testimonial.delete({ where: { id } });
  revalidatePath('/admin/marketing/social');
  revalidatePath('/', 'layout');
  return { ok: true, message: 'Deleted.' };
}

const partnerSchema = z.object({
  id: z.string().trim().max(60).optional(),
  name: z.string().trim().min(1, 'Name the company.').max(120),
  logoUrl: z.string().trim().max(300).optional(),
  url: z.string().trim().max(300).optional(),
  kind: z.enum(['partner', 'integration', 'press']).optional(),
  published: z.boolean().optional(),
  sortOrder: z.coerce.number().int().min(0).max(999).optional(),
});

export async function savePartnerAction(input: unknown): Promise<ActionResult> {
  const admin = await requireRole(['SUPER_ADMIN']);
  const parsed = partnerSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? 'Check the form.' };

  const { id, ...data } = parsed.data;
  const values = {
    name: data.name,
    logoUrl: data.logoUrl ?? '',
    url: data.url ?? '',
    kind: data.kind ?? 'partner',
    published: data.published ?? false,
    sortOrder: data.sortOrder ?? 0,
  };

  if (id) await prisma.partner.update({ where: { id }, data: values });
  else await prisma.partner.create({ data: values });

  await writeAuditLog({ actorId: admin.id, action: 'marketing.partner', entity: 'Partner', entityId: id ?? '' });
  revalidatePath('/admin/marketing/social');
  revalidatePath('/', 'layout');
  return { ok: true, message: 'Saved.' };
}

export async function deletePartnerAction(id: string): Promise<ActionResult> {
  await requireRole(['SUPER_ADMIN']);
  await prisma.partner.delete({ where: { id } });
  revalidatePath('/admin/marketing/social');
  revalidatePath('/', 'layout');
  return { ok: true, message: 'Deleted.' };
}

const ideaSchema = z.object({
  id: z.string().trim().max(60).optional(),
  title: z.string().trim().min(3, 'Name the idea.').max(200),
  detail: z.string().trim().max(2000).optional(),
  category: z.enum(['content', 'seo', 'ads', 'partnerships', 'product', 'general']).optional(),
  status: z.enum(['TODO', 'DOING', 'DONE']).optional(),
  impact: z.coerce.number().int().min(1).max(5).optional(),
});

export async function saveIdeaAction(input: unknown): Promise<ActionResult> {
  const admin = await requireRole(['SUPER_ADMIN']);
  const parsed = ideaSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? 'Check the form.' };

  const { id, ...data } = parsed.data;
  const values = {
    title: data.title,
    detail: data.detail ?? '',
    category: data.category ?? 'general',
    status: data.status ?? 'TODO',
    impact: data.impact ?? 3,
  };

  if (id) await prisma.marketingIdea.update({ where: { id }, data: values });
  else await prisma.marketingIdea.create({ data: values });

  await writeAuditLog({ actorId: admin.id, action: 'marketing.idea', entity: 'MarketingIdea', entityId: id ?? '' });
  revalidatePath('/admin/marketing/ideas');
  return { ok: true, message: 'Saved.' };
}

export async function setIdeaStatusAction(id: string, status: 'TODO' | 'DOING' | 'DONE'): Promise<ActionResult> {
  await requireRole(['SUPER_ADMIN']);
  await prisma.marketingIdea.update({ where: { id }, data: { status } });
  revalidatePath('/admin/marketing/ideas');
  return { ok: true, message: 'Updated.' };
}

export async function deleteIdeaAction(id: string): Promise<ActionResult> {
  await requireRole(['SUPER_ADMIN']);
  await prisma.marketingIdea.delete({ where: { id } });
  revalidatePath('/admin/marketing/ideas');
  return { ok: true, message: 'Deleted.' };
}
