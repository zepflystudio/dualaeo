import 'dotenv/config';
import { describe } from 'vitest';

/**
 * Integration tests need the real Postgres from `docker compose up postgres`.
 * They are skipped (not silently passed) when DATABASE_URL is absent.
 */
export const describeDb = process.env.DATABASE_URL ? describe : describe.skip;

export function uniqueSuffix(): string {
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
}
