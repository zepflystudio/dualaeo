'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { startImpersonation, stopImpersonation } from '@/lib/admin/impersonation';
import { writeAuditLog } from '@/lib/audit';
import { prisma } from '@/lib/db';
import { getActingAdmin, requireRole } from '@/lib/session';

export type ClientActionResult = { ok: boolean; message: string };

const assignSchema = z.object({
  workspaceId: z.string().min(1),
  teamUserId: z.string().trim(),
});

export async function assignTeamMemberAction(input: unknown): Promise<ClientActionResult> {
  const admin = await requireRole(['SUPER_ADMIN']);
  const parsed = assignSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: 'Invalid request.' };

  const teamUserId = parsed.data.teamUserId || null;
  if (teamUserId) {
    const member = await prisma.user.findFirst({
      where: { id: teamUserId, role: { in: ['TEAM', 'SUPER_ADMIN'] } },
    });
    if (!member) return { ok: false, message: 'That user is not on the team.' };
  }

  await prisma.workspace.update({
    where: { id: parsed.data.workspaceId },
    data: { assignedTeamUserId: teamUserId },
  });

  await writeAuditLog({
    actorId: admin.id,
    action: 'workspace.assign',
    entity: 'Workspace',
    entityId: parsed.data.workspaceId,
    diff: { teamUserId },
  });

  revalidatePath('/admin/clients');
  return { ok: true, message: teamUserId ? 'Assigned.' : 'Unassigned.' };
}

const planSchema = z.object({
  workspaceId: z.string().min(1),
  planId: z.string().trim(),
});

export async function changeWorkspacePlanAction(input: unknown): Promise<ClientActionResult> {
  const admin = await requireRole(['SUPER_ADMIN']);
  const parsed = planSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: 'Invalid request.' };

  const planId = parsed.data.planId || null;
  if (planId) {
    const plan = await prisma.plan.findUnique({ where: { id: planId } });
    if (!plan) return { ok: false, message: 'Plan not found.' };
  }

  const before = await prisma.workspace.findUnique({
    where: { id: parsed.data.workspaceId },
    select: { planId: true },
  });

  await prisma.workspace.update({
    where: { id: parsed.data.workspaceId },
    data: { planId },
  });

  await writeAuditLog({
    actorId: admin.id,
    action: 'workspace.change_plan',
    entity: 'Workspace',
    entityId: parsed.data.workspaceId,
    diff: { from: before?.planId ?? null, to: planId },
  });

  revalidatePath('/admin/clients');
  return { ok: true, message: 'Plan changed. Billing is unchanged — adjust the gateway separately.' };
}

const statusSchema = z.object({
  workspaceId: z.string().min(1),
  status: z.enum(['TRIAL', 'ACTIVE', 'PAST_DUE', 'PAUSED', 'CANCELLED']),
});

export async function setWorkspaceStatusAction(input: unknown): Promise<ClientActionResult> {
  const admin = await requireRole(['SUPER_ADMIN']);
  const parsed = statusSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: 'Invalid request.' };

  await prisma.workspace.update({
    where: { id: parsed.data.workspaceId },
    data: { status: parsed.data.status },
  });

  await writeAuditLog({
    actorId: admin.id,
    action: 'workspace.status',
    entity: 'Workspace',
    entityId: parsed.data.workspaceId,
    diff: { status: parsed.data.status },
  });

  revalidatePath('/admin/clients');
  return { ok: true, message: `Workspace set to ${parsed.data.status.toLowerCase()}.` };
}

const impersonateSchema = z.object({ workspaceId: z.string().min(1) });

/**
 * Impersonation is always audited and always visible — the app shell shows a
 * banner for the whole session, and the ticket expires after an hour.
 */
export async function impersonateAction(input: unknown): Promise<ClientActionResult> {
  const admin = await requireRole(['SUPER_ADMIN']);
  const parsed = impersonateSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: 'Invalid request.' };

  const membership = await prisma.membership.findFirst({
    where: { workspaceId: parsed.data.workspaceId },
    orderBy: { role: 'asc' },
    include: { user: { select: { id: true, email: true } } },
  });
  if (!membership) return { ok: false, message: 'That workspace has no client user to act as.' };

  await startImpersonation({ targetUserId: membership.user.id, actorId: admin.id });

  await writeAuditLog({
    actorId: admin.id,
    action: 'admin.impersonate.start',
    entity: 'User',
    entityId: membership.user.id,
    diff: { workspaceId: parsed.data.workspaceId, email: membership.user.email },
  });

  return { ok: true, message: `Acting as ${membership.user.email}.` };
}

export async function stopImpersonatingAction(): Promise<void> {
  const admin = await getActingAdmin();
  await stopImpersonation();

  if (admin) {
    await writeAuditLog({
      actorId: admin.id,
      action: 'admin.impersonate.stop',
      entity: 'User',
      entityId: admin.id,
      diff: {},
    });
  }

  redirect('/admin/clients');
}
