import type { TaskPriority, TaskStatus, TaskType } from '@/generated/prisma/enums';

/**
 * Task shapes and pure helpers. Kept free of database imports so client
 * components can use them without pulling Prisma into the browser bundle.
 */

export type ChecklistItem = { label: string; done: boolean };

export function readChecklist(value: unknown): ChecklistItem[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    if (!item || typeof item !== 'object') return [];
    const record = item as Record<string, unknown>;
    if (typeof record.label !== 'string') return [];
    return [{ label: record.label, done: Boolean(record.done) }];
  });
}

export const PRIORITY_ORDER: Record<TaskPriority, number> = {
  URGENT: 0,
  HIGH: 1,
  NORMAL: 2,
  LOW: 3,
};

export type QueueTask = {
  id: string;
  title: string;
  type: TaskType;
  status: TaskStatus;
  priority: TaskPriority;
  workspaceId: string;
  workspaceName: string;
  assetId: string | null;
  dueAt: Date | null;
  overdue: boolean;
  timeSpentSec: number;
  runningSince: Date | null;
  checklist: ChecklistItem[];
};

/** Dates cross the server/client boundary as ISO strings. */
export type SerializableTask = Omit<QueueTask, 'dueAt' | 'runningSince'> & {
  dueAt: string | null;
  runningSince: string | null;
};

export function serializeTasks(tasks: QueueTask[]): SerializableTask[] {
  return tasks.map((task) => ({
    ...task,
    dueAt: task.dueAt?.toISOString() ?? null,
    runningSince: task.runningSince?.toISOString() ?? null,
  }));
}

export function formatDuration(seconds: number): string {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  if (hours > 0) return `${hours}h ${minutes}m`;
  if (minutes > 0) return `${minutes}m`;
  return `${seconds}s`;
}

/** Elapsed time including a timer that is still running. */
export function effectiveSeconds(task: Pick<QueueTask, 'timeSpentSec' | 'runningSince'>): number {
  if (!task.runningSince) return task.timeSpentSec;
  return task.timeSpentSec + Math.floor((Date.now() - task.runningSince.getTime()) / 1000);
}

export const TASK_TYPE_LABEL: Record<TaskType, string> = {
  REVIEW: 'Review',
  OFFSITE: 'Off-site',
  CONNECT: 'Connection',
  SUPPORT: 'Support',
  ISSUE: 'Issue',
};
