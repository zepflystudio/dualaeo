'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { enqueue } from '@/jobs/boss';
import { QUEUES } from '@/jobs/queues';
import { transitionAsset } from '@/lib/assets/transition';
import { writeAuditLog } from '@/lib/audit';
import { prisma } from '@/lib/db';
import { autoApproveUnlocked } from '@/lib/dashboard/queries';
import { requireUser } from '@/lib/session';
import { resolveWorkspaceAccess } from '@/lib/workspace';

export type ApprovalResult = { ok: boolean; message: string };

const approveSchema = z.object({ assetId: z.string().min(1) });
const changesSchema = z.object({
  assetId: z.string().min(1),
  note: z.string().trim().min(3, 'Tell us what to change.').max(2000),
});

/** Client approval is the last gate before we publish. */
export async function clientApproveAction(input: unknown): Promise<ApprovalResult> {
  const user = await requireUser();
  const parsed = approveSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: 'Invalid request.' };

  const asset = await prisma.asset.findUnique({ where: { id: parsed.data.assetId } });
  if (!asset) return { ok: false, message: 'That item no longer exists.' };

  const ctx = await resolveWorkspaceAccess({ id: user.id, role: user.role }, asset.workspaceId);

  try {
    await transitionAsset({
      assetId: asset.id,
      to: 'CLIENT_APPROVED',
      actor: { id: user.id, role: ctx.isStaff ? 'SUPER_ADMIN' : 'CLIENT' },
    });
  } catch (error) {
    return {
      ok: false,
      message: error instanceof Error ? error.message : 'Could not approve that item.',
    };
  }

  await enqueue(QUEUES.publishAsset, { assetId: asset.id }, { singletonKey: `publish:${asset.id}` });
  await closeReviewTasks(asset.id);

  revalidatePath(`/app/${asset.workspaceId}/approvals`);
  return { ok: true, message: 'Approved — we publish it next.' };
}

export async function clientRequestChangesAction(input: unknown): Promise<ApprovalResult> {
  const user = await requireUser();
  const parsed = changesSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? 'Invalid request.' };
  }

  const asset = await prisma.asset.findUnique({ where: { id: parsed.data.assetId } });
  if (!asset) return { ok: false, message: 'That item no longer exists.' };

  const ctx = await resolveWorkspaceAccess({ id: user.id, role: user.role }, asset.workspaceId);

  try {
    await transitionAsset({
      assetId: asset.id,
      to: 'CHANGES_REQUESTED',
      actor: { id: user.id, role: ctx.isStaff ? 'SUPER_ADMIN' : 'CLIENT' },
      note: parsed.data.note,
    });
  } catch (error) {
    return {
      ok: false,
      message: error instanceof Error ? error.message : 'Could not send that back.',
    };
  }

  // Put it back in the team's queue with the client's note attached.
  const workspace = await prisma.workspace.findUniqueOrThrow({
    where: { id: asset.workspaceId },
    select: { assignedTeamUserId: true },
  });
  await prisma.task.create({
    data: {
      workspaceId: asset.workspaceId,
      assetId: asset.id,
      type: 'REVIEW',
      title: `Changes requested: ${asset.title}`,
      priority: 'HIGH',
      checklist: [{ label: parsed.data.note, done: false }],
      assigneeId: workspace.assignedTeamUserId,
    },
  });

  revalidatePath(`/app/${asset.workspaceId}/approvals`);
  return { ok: true, message: 'Sent back to our team with your note.' };
}

const autoApproveSchema = z.object({
  workspaceId: z.string().min(1),
  enabled: z.boolean(),
});

/** Only offered once the workspace is 90 days old. */
export async function setAutoApproveAction(input: unknown): Promise<ApprovalResult> {
  const user = await requireUser();
  const parsed = autoApproveSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: 'Invalid request.' };

  const ctx = await resolveWorkspaceAccess({ id: user.id, role: user.role }, parsed.data.workspaceId);

  if (parsed.data.enabled && !autoApproveUnlocked(ctx.workspace.createdAt)) {
    return { ok: false, message: 'Auto-approve unlocks after 90 days with us.' };
  }

  await prisma.workspace.update({
    where: { id: ctx.workspace.id },
    data: { autoApprove: parsed.data.enabled },
  });

  await writeAuditLog({
    actorId: user.id,
    action: 'workspace.auto_approve',
    entity: 'Workspace',
    entityId: ctx.workspace.id,
    diff: { enabled: parsed.data.enabled },
  });

  revalidatePath(`/app/${ctx.workspace.id}/approvals`);
  return {
    ok: true,
    message: parsed.data.enabled
      ? 'Auto-approve is on. We publish once our team has reviewed.'
      : 'Auto-approve is off. Nothing publishes without you.',
  };
}

async function closeReviewTasks(assetId: string): Promise<void> {
  await prisma.task.updateMany({
    where: { assetId, type: 'REVIEW', status: { not: 'DONE' } },
    data: { status: 'DONE' },
  });
}
