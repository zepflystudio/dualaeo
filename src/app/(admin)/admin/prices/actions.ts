'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { writeAuditLog } from '@/lib/audit';
import { clearPricingCache } from '@/lib/cost/pricing';
import { prisma } from '@/lib/db';
import { requireRole } from '@/lib/session';

export type ActionResult = { ok: boolean; message: string };

const money = z.coerce.number().min(0).max(1_000_000);

const priceSchema = z.object({
  provider: z.string().trim().min(1).max(60),
  model: z.string().trim().min(1).max(160),
  inputPer1M: money,
  outputPer1M: money,
  perRequest: money,
  per1kRequests: money,
});

/**
 * A price change never edits history: the current row is closed at `now` and a
 * new row takes effect, so past `CostLog` rows stay reconcilable.
 */
export async function upsertModelPriceAction(input: unknown): Promise<ActionResult> {
  const admin = await requireRole(['SUPER_ADMIN']);
  const parsed = priceSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? 'Invalid price.' };
  }

  const { provider, model, ...rates } = parsed.data;
  const now = new Date();

  await prisma.$transaction(async (tx) => {
    await tx.modelPrice.updateMany({
      where: { provider, model, effectiveTo: null },
      data: { effectiveTo: now },
    });
    await tx.modelPrice.create({
      data: { provider, model, ...rates, effectiveFrom: now },
    });
  });

  clearPricingCache();

  await writeAuditLog({
    actorId: admin.id,
    action: 'modelPrice.upsert',
    entity: 'ModelPrice',
    entityId: `${provider}::${model}`,
    diff: rates,
  });

  revalidatePath('/admin/prices');
  return { ok: true, message: `${provider} · ${model} updated.` };
}

const retireSchema = z.object({ id: z.string().min(1) });

export async function retireModelPriceAction(input: unknown): Promise<ActionResult> {
  const admin = await requireRole(['SUPER_ADMIN']);
  const parsed = retireSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: 'Invalid request.' };

  const row = await prisma.modelPrice.findUnique({ where: { id: parsed.data.id } });
  if (!row) return { ok: false, message: 'Price not found.' };
  if (row.effectiveTo) return { ok: false, message: 'Already retired.' };

  await prisma.modelPrice.update({
    where: { id: row.id },
    data: { effectiveTo: new Date() },
  });
  clearPricingCache();

  await writeAuditLog({
    actorId: admin.id,
    action: 'modelPrice.retire',
    entity: 'ModelPrice',
    entityId: row.id,
    diff: { provider: row.provider, model: row.model },
  });

  revalidatePath('/admin/prices');
  return { ok: true, message: `${row.provider} · ${row.model} retired.` };
}
