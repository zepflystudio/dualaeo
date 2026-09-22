'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { writeAuditLog } from '@/lib/audit';
import { prisma } from '@/lib/db';
import { requireRole } from '@/lib/session';

export type PlanActionResult = { ok: boolean; message: string };

const engineSchema = z.object({
  engineId: z.string().min(1),
  displayName: z.string().trim().min(2).max(80),
  provider: z.string().trim().min(2).max(40),
  model: z.string().trim().min(2).max(160),
  weight: z.coerce.number().int().min(0).max(10),
  sortOrder: z.coerce.number().int().min(0).max(100),
  enabled: z.boolean(),
  supportsCitations: z.boolean(),
});

export async function updateEngineAction(input: unknown): Promise<PlanActionResult> {
  const admin = await requireRole(['SUPER_ADMIN']);
  const parsed = engineSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? 'Check the engine fields.' };
  }

  const { engineId, ...data } = parsed.data;
  const before = await prisma.engine.findUnique({ where: { id: engineId } });
  if (!before) return { ok: false, message: 'Engine not found.' };

  await prisma.engine.update({ where: { id: engineId }, data });

  await writeAuditLog({
    actorId: admin.id,
    action: 'engine.update',
    entity: 'Engine',
    entityId: engineId,
    diff: { from: { model: before.model, enabled: before.enabled, weight: before.weight }, to: data },
  });

  revalidatePath('/admin/engines');
  return { ok: true, message: `${data.displayName} saved.` };
}

export async function toggleEngineAction(input: unknown): Promise<PlanActionResult> {
  const admin = await requireRole(['SUPER_ADMIN']);
  const parsed = z.object({ engineId: z.string().min(1), enabled: z.boolean() }).safeParse(input);
  if (!parsed.success) return { ok: false, message: 'Invalid request.' };

  const engine = await prisma.engine.update({
    where: { id: parsed.data.engineId },
    data: { enabled: parsed.data.enabled },
  });

  await writeAuditLog({
    actorId: admin.id,
    action: 'engine.toggle',
    entity: 'Engine',
    entityId: engine.id,
    diff: { enabled: parsed.data.enabled },
  });

  revalidatePath('/admin/engines');
  return {
    ok: true,
    message: `${engine.displayName} ${parsed.data.enabled ? 'enabled' : 'disabled'}.`,
  };
}
