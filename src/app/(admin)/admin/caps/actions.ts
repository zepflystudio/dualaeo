'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { writeAuditLog } from '@/lib/audit';
import { prisma } from '@/lib/db';
import { requireRole } from '@/lib/session';

export type ActionResult = { ok: boolean; message: string };

const capSchema = z.object({
  scope: z.enum(['GLOBAL_DAILY', 'FREE_CHECK_DAILY', 'TOOLS_DAILY', 'SEED_SCAN', 'WORKSPACE_MONTHLY']),
  workspaceId: z.string().trim().optional().default(''),
  limitUsd: z.coerce.number().min(0).max(1_000_000),
  action: z.enum(['BLOCK', 'ALERT']),
});

export async function saveSpendCapAction(input: unknown): Promise<ActionResult> {
  const admin = await requireRole(['SUPER_ADMIN']);
  const parsed = capSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? 'Invalid spend cap.' };
  }

  const { scope, limitUsd, action } = parsed.data;
  const workspaceId = parsed.data.workspaceId || null;

  if (scope === 'WORKSPACE_MONTHLY' && !workspaceId) {
    return { ok: false, message: 'A workspace monthly cap needs a workspace.' };
  }
  if (scope !== 'WORKSPACE_MONTHLY' && workspaceId) {
    return { ok: false, message: 'Platform-wide caps cannot target a workspace.' };
  }
  if (workspaceId) {
    const exists = await prisma.workspace.count({ where: { id: workspaceId } });
    if (exists === 0) return { ok: false, message: 'Workspace not found.' };
  }

  // Postgres treats NULLs as distinct, so a platform-wide cap cannot be reached
  // through the (scope, workspaceId) unique — look it up explicitly.
  const existing = await prisma.spendCap.findFirst({ where: { scope, workspaceId } });
  if (existing) {
    await prisma.spendCap.update({ where: { id: existing.id }, data: { limitUsd, action } });
  } else {
    await prisma.spendCap.create({ data: { scope, workspaceId, limitUsd, action } });
  }

  await writeAuditLog({
    actorId: admin.id,
    action: 'spendCap.save',
    entity: 'SpendCap',
    entityId: existing?.id ?? `${scope}:${workspaceId ?? 'global'}`,
    diff: { scope, workspaceId, limitUsd, action },
  });

  revalidatePath('/admin/caps');
  return { ok: true, message: 'Spend cap saved.' };
}

export async function deleteSpendCapAction(input: unknown): Promise<ActionResult> {
  const admin = await requireRole(['SUPER_ADMIN']);
  const parsed = z.object({ id: z.string().min(1) }).safeParse(input);
  if (!parsed.success) return { ok: false, message: 'Invalid request.' };

  const cap = await prisma.spendCap.findUnique({ where: { id: parsed.data.id } });
  if (!cap) return { ok: false, message: 'Spend cap not found.' };

  await prisma.spendCap.delete({ where: { id: cap.id } });

  await writeAuditLog({
    actorId: admin.id,
    action: 'spendCap.delete',
    entity: 'SpendCap',
    entityId: cap.id,
    diff: { scope: cap.scope, workspaceId: cap.workspaceId },
  });

  revalidatePath('/admin/caps');
  return { ok: true, message: 'Spend cap removed.' };
}
