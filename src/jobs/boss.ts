import { PgBoss } from 'pg-boss';
import { requireEnv } from '@/lib/env';
import { QUEUES, QUEUE_OPTIONS, type JobPayloads, type QueueName } from './queues';

const globalForBoss = globalThis as unknown as { __aeoBoss?: PgBoss; __aeoBossReady?: Promise<PgBoss> };

/**
 * pg-boss runs on the same Postgres as the app (schema `pgboss`) — there is no
 * Redis anywhere in this system.
 */
async function create(): Promise<PgBoss> {
  const boss = new PgBoss({
    connectionString: requireEnv('DATABASE_URL'),
    schema: 'pgboss',
    max: 4,
  });
  boss.on('error', (error: unknown) => console.error('[pg-boss]', error));
  await boss.start();

  for (const queue of Object.values(QUEUES)) {
    await boss.createQueue(queue);
  }
  return boss;
}

export async function getBoss(): Promise<PgBoss> {
  if (!globalForBoss.__aeoBossReady) {
    globalForBoss.__aeoBossReady = create().then((boss) => {
      globalForBoss.__aeoBoss = boss;
      return boss;
    });
  }
  return globalForBoss.__aeoBossReady;
}

export async function stopBoss(): Promise<void> {
  const boss = globalForBoss.__aeoBoss;
  globalForBoss.__aeoBoss = undefined;
  globalForBoss.__aeoBossReady = undefined;
  if (boss) await boss.stop({ graceful: true, close: true });
}

/** Type-safe enqueue. `singletonKey` makes a job idempotent per entity. */
export async function enqueue<Q extends QueueName>(
  queue: Q,
  data: JobPayloads[Q],
  options: { singletonKey?: string; startAfter?: number | Date; priority?: number } = {},
): Promise<string | null> {
  const boss = await getBoss();
  return boss.send(queue, data as object, {
    ...(QUEUE_OPTIONS[queue] ?? { retryLimit: 2, retryDelay: 30, retryBackoff: true }),
    ...options,
  });
}
