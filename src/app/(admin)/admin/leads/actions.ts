'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { writeAuditLog } from '@/lib/audit';
import { prisma } from '@/lib/db';
import { requireRole } from '@/lib/session';

export type LeadActionResult = { ok: boolean; message: string };

const hotSchema = z.object({ leadId: z.string().min(1), hot: z.boolean() });

/** "Hot" is stored on the lead's utm blob so it needs no extra column. */
export async function markLeadHotAction(input: unknown): Promise<LeadActionResult> {
  const admin = await requireRole(['SUPER_ADMIN']);
  const parsed = hotSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: 'Invalid request.' };

  const lead = await prisma.lead.findUnique({ where: { id: parsed.data.leadId } });
  if (!lead) return { ok: false, message: 'Lead not found.' };

  const utm = (typeof lead.utm === 'object' && lead.utm !== null ? lead.utm : {}) as Record<
    string,
    unknown
  >;

  await prisma.lead.update({
    where: { id: lead.id },
    data: { utm: { ...utm, hot: parsed.data.hot } },
  });

  await writeAuditLog({
    actorId: admin.id,
    action: 'lead.mark_hot',
    entity: 'Lead',
    entityId: lead.id,
    diff: { hot: parsed.data.hot },
  });

  revalidatePath('/admin/leads');
  return { ok: true, message: parsed.data.hot ? 'Marked hot.' : 'Unmarked.' };
}
