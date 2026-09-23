import 'dotenv/config';
import { closeDb, one, query } from './db';

/**
 * The E2E suite needs the seeded plans, engines and admin user. Failing loudly
 * here beats five confusing test failures later.
 */
export default async function globalSetup(): Promise<void> {
  process.env.AI_MOCK = '1';

  const counts = await one<{ plans: string; engines: string; admins: string }>(
    `select
       (select count(*) from "Plan")::text as plans,
       (select count(*) from "Engine")::text as engines,
       (select count(*) from "User" where role = 'SUPER_ADMIN')::text as admins`,
  );

  if (Number(counts.plans) === 0 || Number(counts.engines) === 0 || Number(counts.admins) === 0) {
    throw new Error('Run `pnpm db:migrate && pnpm db:seed` before the E2E suite.');
  }

  // Every test signs in, and they all share one IP. The sign-in throttle is real
  // and stays real (its own unit tests cover it) — the suite just starts from a
  // clean counter instead of inheriting the last run's.
  await query('delete from "RateLimit"');

  // unstable_cache writes to .next/cache and survives a server restart, so a
  // previous run's prices would still be served. Tests that change data with
  // SQL never call revalidateTag, so the suite starts from a cold cache.
  const { rm } = await import('node:fs/promises');
  await rm('.next/cache/fetch-cache', { recursive: true, force: true }).catch(() => undefined);

  await closeDb();
}
