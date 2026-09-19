import { getSetting, setSetting, clearSettingCache } from '@/lib/settings';
import type { QueueName } from './queues';

export const PAUSED_QUEUES_KEY = 'jobs.pausedQueues';

/**
 * pg-boss 12 has no native queue pause, so a paused queue is a setting the
 * worker honours: it re-queues the job a minute out instead of running it.
 * Nothing is dropped, it just waits.
 */
export async function pausedQueues(): Promise<string[]> {
  const value = await getSetting<string[]>(PAUSED_QUEUES_KEY, []);
  return Array.isArray(value) ? value : [];
}

export async function isQueuePaused(queue: QueueName): Promise<boolean> {
  return (await pausedQueues()).includes(queue);
}

export async function setQueuePaused(queue: QueueName, paused: boolean): Promise<string[]> {
  const current = new Set(await pausedQueues());
  if (paused) current.add(queue);
  else current.delete(queue);

  const next = [...current];
  await setSetting(PAUSED_QUEUES_KEY, next);
  clearSettingCache(PAUSED_QUEUES_KEY);
  return next;
}

/** How long a paused job waits before it is offered again. */
export const PAUSED_RETRY_SECONDS = 60;
