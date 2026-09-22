import type { Job } from 'pg-boss';
import { disconnectPrisma } from '@/lib/db';
import { getBoss, stopBoss } from './boss';
import { isQueuePaused, PAUSED_RETRY_SECONDS } from './pause';
import { processors } from './processors';
import { QUEUES, SCHEDULES, type JobPayloads, type QueueName } from './queues';

/**
 * Boots the worker process: registers one handler per queue, then installs the
 * cron schedules. Safe to run more than once — pg-boss coordinates through
 * Postgres, so several worker instances share the load.
 */
export async function startWorker(): Promise<void> {
  const boss = await getBoss();

  for (const queue of Object.values(QUEUES) as QueueName[]) {
    const handler = processors[queue] as (data: unknown, jobId: string) => Promise<unknown>;

    await boss.work(queue, { batchSize: 1 }, async (jobs: Job<JobPayloads[QueueName]>[]) => {
      for (const job of jobs) {
        // A paused queue defers its work rather than dropping it.
        if (await isQueuePaused(queue)) {
          await boss.send(queue, job.data as object, { startAfter: PAUSED_RETRY_SECONDS });
          console.log(`[worker] ${queue} is paused — deferred ${job.id}`);
          continue;
        }

        const startedAt = Date.now();
        try {
          const output = await handler(job.data, job.id);
          console.log(`[worker] ${queue} ok in ${Date.now() - startedAt}ms`, output ?? '');
        } catch (error) {
          console.error(`[worker] ${queue} failed`, error);
          throw error;
        }
      }
    });
  }

  for (const schedule of SCHEDULES) {
    await boss.schedule(schedule.queue, schedule.cron, {}, { tz: 'UTC' });
  }

  // One unmistakable line to look for in the Railway logs.
  console.log(
    `worker ready — ${Object.keys(QUEUES).length} queues, ${SCHEDULES.length} cron schedules`,
  );

  installShutdownHandlers();
}

let shutdownInstalled = false;

function installShutdownHandlers(): void {
  if (shutdownInstalled) return;
  shutdownInstalled = true;

  const shutdown = async (signal: string) => {
    console.log(`[worker] ${signal} — draining jobs`);
    try {
      await stopBoss();
      await disconnectPrisma();
    } finally {
      process.exit(0);
    }
  };

  process.on('SIGTERM', () => void shutdown('SIGTERM'));
  process.on('SIGINT', () => void shutdown('SIGINT'));
}
