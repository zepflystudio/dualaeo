import 'dotenv/config';
import { defineConfig } from 'prisma/config';

// `prisma generate` (postinstall, Docker build) never connects, so it must not
// need DATABASE_URL. Commands that do connect (migrate, studio) fail with
// Prisma's own "no database URL" error when it is missing at run time.
export default defineConfig({
  schema: 'prisma/schema.prisma',
  datasource: { url: process.env.DATABASE_URL ?? '' },
  migrations: { path: 'prisma/migrations', seed: 'tsx prisma/seed.ts' },
});
