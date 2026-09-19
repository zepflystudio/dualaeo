import 'dotenv/config';
import { closeDb, one } from './db';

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

  await closeDb();
}
