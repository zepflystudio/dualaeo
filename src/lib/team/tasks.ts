import { prisma } from '@/lib/db';
import { PRIORITY_ORDER, readChecklist, type QueueTask } from './task-types';
import type { TaskType } from '@/generated/prisma/enums';

export * from './task-types';

/**
 * Team members see only the workspaces assigned to them (plus unassigned work);
 * a SUPER_ADMIN sees everything. Never returns cost data.
 */
export async function listQueue(input: {
  userId: string;
  isAdmin: boolean;
  types?: TaskType[];
  includeDone?: boolean;
}): Promise<QueueTask[]> {
  const workspaceFilter = input.isAdmin
    ? {}
    : {
        workspace: {
          OR: [{ assignedTeamUserId: input.userId }, { assignedTeamUserId: null }],
        },
      };

  const tasks = await prisma.task.findMany({
    where: {
      ...workspaceFilter,
      ...(input.types ? { type: { in: input.types } } : {}),
      ...(input.includeDone ? {} : { status: { not: 'DONE' } }),
    },
    orderBy: [{ priority: 'asc' }, { dueAt: 'asc' }, { createdAt: 'asc' }],
    take: 200,
    include: { workspace: { select: { name: true } } },
  });

  const now = Date.now();

  return tasks
    .map((task) => ({
      id: task.id,
      title: task.title,
      type: task.type,
      status: task.status,
      priority: task.priority,
      workspaceId: task.workspaceId,
      workspaceName: task.workspace.name,
      assetId: task.assetId,
      dueAt: task.dueAt,
      overdue: Boolean(task.dueAt && task.dueAt.getTime() < now && task.status !== 'DONE'),
      timeSpentSec: task.timeSpentSec,
      runningSince: task.timerStartedAt,
      checklist: readChecklist(task.checklist),
    }))
    .sort((a, b) => {
      if (a.overdue !== b.overdue) return a.overdue ? -1 : 1;
      const byPriority = PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority];
      if (byPriority !== 0) return byPriority;
      return (a.dueAt?.getTime() ?? Infinity) - (b.dueAt?.getTime() ?? Infinity);
    });
}

/** Staff may only touch tasks in workspaces assigned to them. */
export async function assertTeamAccess(input: {
  userId: string;
  isAdmin: boolean;
  workspaceId: string;
}): Promise<void> {
  if (input.isAdmin) return;
  const workspace = await prisma.workspace.findUnique({
    where: { id: input.workspaceId },
    select: { assignedTeamUserId: true },
  });
  if (!workspace) throw new Error('Workspace not found.');
  if (workspace.assignedTeamUserId && workspace.assignedTeamUserId !== input.userId) {
    throw new Error('That client is assigned to someone else.');
  }
}
