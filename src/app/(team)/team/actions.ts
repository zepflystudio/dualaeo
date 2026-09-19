'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { enqueue } from '@/jobs/boss';
import { QUEUES } from '@/jobs/queues';
import { transitionAsset } from '@/lib/assets/transition';
import { writeAuditLog } from '@/lib/audit';
import { prisma } from '@/lib/db';
import { appUrl } from '@/lib/env';
import { sendTemplate } from '@/lib/email';
import { requireRole } from '@/lib/session';
import { assertTeamAccess, readChecklist } from '@/lib/team/tasks';

export type TeamActionResult = { ok: boolean; message: string };

async function staff() {
  const user = await requireRole(['TEAM', 'SUPER_ADMIN']);
  return { user, isAdmin: user.role === 'SUPER_ADMIN' };
}

// ───────────────────────────── task timer ─────────────────────────────

const taskSchema = z.object({ taskId: z.string().min(1) });

/** Only one timer runs at a time per person — starting one stops the others. */
export async function startTimerAction(input: unknown): Promise<TeamActionResult> {
  const { user, isAdmin } = await staff();
  const parsed = taskSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: 'Invalid request.' };

  const task = await prisma.task.findUnique({ where: { id: parsed.data.taskId } });
  if (!task) return { ok: false, message: 'Task not found.' };
  await assertTeamAccess({ userId: user.id, isAdmin, workspaceId: task.workspaceId });

  await stopRunningTimers(user.id);

  await prisma.task.update({
    where: { id: task.id },
    data: {
      timerStartedAt: new Date(),
      assigneeId: task.assigneeId ?? user.id,
      status: task.status === 'TODO' ? 'IN_PROGRESS' : task.status,
    },
  });

  revalidatePath('/team');
  return { ok: true, message: 'Timer running.' };
}

export async function stopTimerAction(input: unknown): Promise<TeamActionResult> {
  const { user, isAdmin } = await staff();
  const parsed = taskSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: 'Invalid request.' };

  const task = await prisma.task.findUnique({ where: { id: parsed.data.taskId } });
  if (!task) return { ok: false, message: 'Task not found.' };
  await assertTeamAccess({ userId: user.id, isAdmin, workspaceId: task.workspaceId });
  if (!task.timerStartedAt) return { ok: true, message: 'Timer was not running.' };

  const elapsed = Math.max(0, Math.floor((Date.now() - task.timerStartedAt.getTime()) / 1000));
  await prisma.task.update({
    where: { id: task.id },
    data: { timerStartedAt: null, timeSpentSec: { increment: elapsed } },
  });

  revalidatePath('/team');
  return { ok: true, message: `Logged ${Math.round(elapsed / 60)} minute(s).` };
}

async function stopRunningTimers(userId: string): Promise<void> {
  const running = await prisma.task.findMany({
    where: { assigneeId: userId, timerStartedAt: { not: null } },
  });
  for (const task of running) {
    const elapsed = Math.max(0, Math.floor((Date.now() - task.timerStartedAt!.getTime()) / 1000));
    await prisma.task.update({
      where: { id: task.id },
      data: { timerStartedAt: null, timeSpentSec: { increment: elapsed } },
    });
  }
}

// ───────────────────────────── task state ─────────────────────────────

const statusSchema = z.object({
  taskId: z.string().min(1),
  status: z.enum(['TODO', 'IN_PROGRESS', 'BLOCKED', 'DONE']),
});

export async function setTaskStatusAction(input: unknown): Promise<TeamActionResult> {
  const { user, isAdmin } = await staff();
  const parsed = statusSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: 'Invalid request.' };

  const task = await prisma.task.findUnique({ where: { id: parsed.data.taskId } });
  if (!task) return { ok: false, message: 'Task not found.' };
  await assertTeamAccess({ userId: user.id, isAdmin, workspaceId: task.workspaceId });

  // Closing a task always stops its timer, so time is never silently lost.
  const elapsed = task.timerStartedAt
    ? Math.max(0, Math.floor((Date.now() - task.timerStartedAt.getTime()) / 1000))
    : 0;

  await prisma.task.update({
    where: { id: task.id },
    data: {
      status: parsed.data.status,
      assigneeId: task.assigneeId ?? user.id,
      ...(elapsed > 0
        ? { timerStartedAt: null, timeSpentSec: { increment: elapsed } }
        : parsed.data.status === 'DONE'
          ? { timerStartedAt: null }
          : {}),
    },
  });

  revalidatePath('/team');
  return { ok: true, message: `Task ${parsed.data.status.toLowerCase().replace('_', ' ')}.` };
}

const checklistSchema = z.object({
  taskId: z.string().min(1),
  index: z.number().int().min(0).max(50),
  done: z.boolean(),
});

export async function toggleChecklistAction(input: unknown): Promise<TeamActionResult> {
  const { user, isAdmin } = await staff();
  const parsed = checklistSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: 'Invalid request.' };

  const task = await prisma.task.findUnique({ where: { id: parsed.data.taskId } });
  if (!task) return { ok: false, message: 'Task not found.' };
  await assertTeamAccess({ userId: user.id, isAdmin, workspaceId: task.workspaceId });

  const checklist = readChecklist(task.checklist);
  if (!checklist[parsed.data.index]) return { ok: false, message: 'No such checklist item.' };
  checklist[parsed.data.index].done = parsed.data.done;

  await prisma.task.update({
    where: { id: task.id },
    data: { checklist, assigneeId: task.assigneeId ?? user.id },
  });

  revalidatePath('/team');
  return { ok: true, message: 'Checklist updated.' };
}

// ───────────────────────────── asset review ─────────────────────────────

const reviewSchema = z.object({
  assetId: z.string().min(1),
  content: z.string().max(200_000).optional(),
});

/**
 * Team approval hands the draft to the client — unless the workspace has
 * auto-approve on, in which case it goes straight to publishing.
 */
export async function teamApproveAction(input: unknown): Promise<TeamActionResult> {
  const { user, isAdmin } = await staff();
  const parsed = reviewSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: 'Invalid request.' };

  const asset = await prisma.asset.findUnique({
    where: { id: parsed.data.assetId },
    include: { workspace: { select: { id: true, autoApprove: true, assignedTeamUserId: true } } },
  });
  if (!asset) return { ok: false, message: 'Asset not found.' };
  await assertTeamAccess({ userId: user.id, isAdmin, workspaceId: asset.workspaceId });

  if (parsed.data.content !== undefined && parsed.data.content !== asset.content) {
    await prisma.asset.update({
      where: { id: asset.id },
      data: { content: parsed.data.content },
    });
  }

  try {
    await transitionAsset({
      assetId: asset.id,
      to: 'TEAM_APPROVED',
      actor: { id: user.id, role: user.role },
    });
  } catch (error) {
    return {
      ok: false,
      message: error instanceof Error ? error.message : 'Could not approve that draft.',
    };
  }

  await prisma.task.updateMany({
    where: { assetId: asset.id, type: 'REVIEW', status: { not: 'DONE' } },
    data: { status: 'DONE', timerStartedAt: null },
  });

  if (asset.workspace.autoApprove) {
    await transitionAsset({
      assetId: asset.id,
      to: 'CLIENT_APPROVED',
      actor: { id: user.id, role: 'SUPER_ADMIN' },
      note: 'Auto-approved by the client’s standing permission.',
    });
    await enqueue(QUEUES.publishAsset, { assetId: asset.id }, { singletonKey: `publish:${asset.id}` });
    revalidatePath('/team');
    return { ok: true, message: 'Approved and queued for publishing (client auto-approve is on).' };
  }

  await notifyClient(asset.workspaceId, asset.title);
  revalidatePath('/team');
  return { ok: true, message: 'Approved — the client has been asked to sign off.' };
}

const changesSchema = z.object({
  assetId: z.string().min(1),
  note: z.string().trim().min(3, 'Say what needs to change.').max(2000),
});

export async function teamRequestChangesAction(input: unknown): Promise<TeamActionResult> {
  const { user, isAdmin } = await staff();
  const parsed = changesSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? 'Invalid request.' };
  }

  const asset = await prisma.asset.findUnique({ where: { id: parsed.data.assetId } });
  if (!asset) return { ok: false, message: 'Asset not found.' };
  await assertTeamAccess({ userId: user.id, isAdmin, workspaceId: asset.workspaceId });

  try {
    await transitionAsset({
      assetId: asset.id,
      to: 'CHANGES_REQUESTED',
      actor: { id: user.id, role: user.role },
      note: parsed.data.note,
    });
  } catch (error) {
    return {
      ok: false,
      message: error instanceof Error ? error.message : 'Could not send that back.',
    };
  }

  revalidatePath('/team');
  return { ok: true, message: 'Sent back to draft with your note.' };
}

const saveSchema = z.object({
  assetId: z.string().min(1),
  content: z.string().min(1, 'The draft cannot be empty.').max(200_000),
  title: z.string().trim().min(2).max(200).optional(),
});

export async function saveAssetAction(input: unknown): Promise<TeamActionResult> {
  const { user, isAdmin } = await staff();
  const parsed = saveSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? 'Invalid request.' };
  }

  const asset = await prisma.asset.findUnique({ where: { id: parsed.data.assetId } });
  if (!asset) return { ok: false, message: 'Asset not found.' };
  await assertTeamAccess({ userId: user.id, isAdmin, workspaceId: asset.workspaceId });

  if (asset.status === 'PUBLISHED') {
    return { ok: false, message: 'That asset is already live — request changes first.' };
  }

  await prisma.asset.update({
    where: { id: asset.id },
    data: { content: parsed.data.content, title: parsed.data.title ?? asset.title },
  });

  await writeAuditLog({
    actorId: user.id,
    action: 'asset.edit',
    entity: 'Asset',
    entityId: asset.id,
    diff: { lengthBefore: asset.content.length, lengthAfter: parsed.data.content.length },
  });

  revalidatePath('/team');
  return { ok: true, message: 'Draft saved.' };
}

/** Rebuilds the draft from the latest scan, discarding manual edits. */
export async function regenerateAssetAction(input: unknown): Promise<TeamActionResult> {
  const { user, isAdmin } = await staff();
  const parsed = z.object({ assetId: z.string().min(1) }).safeParse(input);
  if (!parsed.success) return { ok: false, message: 'Invalid request.' };

  const asset = await prisma.asset.findUnique({ where: { id: parsed.data.assetId } });
  if (!asset) return { ok: false, message: 'Asset not found.' };
  await assertTeamAccess({ userId: user.id, isAdmin, workspaceId: asset.workspaceId });

  const { regenerateAsset } = await import('@/lib/assets/regenerate');
  const result = await regenerateAsset(asset.id);
  if (!result.ok) return { ok: false, message: result.message };

  await writeAuditLog({
    actorId: user.id,
    action: 'asset.regenerate',
    entity: 'Asset',
    entityId: asset.id,
    diff: { type: asset.type },
  });

  revalidatePath('/team');
  return { ok: true, message: 'Redrafted from the latest scan.' };
}

// ───────────────────────────── client notes ─────────────────────────────

const noteSchema = z.object({
  workspaceId: z.string().min(1),
  body: z.string().trim().min(2, 'Write something first.').max(4000),
});

export async function addWorkspaceNoteAction(input: unknown): Promise<TeamActionResult> {
  const { user, isAdmin } = await staff();
  const parsed = noteSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? 'Invalid request.' };
  }
  await assertTeamAccess({ userId: user.id, isAdmin, workspaceId: parsed.data.workspaceId });

  await prisma.workspaceNote.create({
    data: { workspaceId: parsed.data.workspaceId, authorId: user.id, body: parsed.data.body },
  });

  revalidatePath(`/team/clients/${parsed.data.workspaceId}`);
  return { ok: true, message: 'Note added.' };
}

async function notifyClient(workspaceId: string, title: string): Promise<void> {
  const workspace = await prisma.workspace.findUnique({
    where: { id: workspaceId },
    include: { memberships: { include: { user: { select: { email: true } } } } },
  });
  if (!workspace) return;

  const waiting = await prisma.asset.count({
    where: { workspaceId, status: 'TEAM_APPROVED' },
  });

  for (const membership of workspace.memberships) {
    await sendTemplate({
      to: membership.user.email,
      template: 'approval-needed',
      workspaceId,
      payload: {
        businessName: workspace.name,
        title,
        count: waiting,
        approvalsUrl: `${appUrl()}/app/${workspaceId}/approvals`,
      },
    });
  }
}
