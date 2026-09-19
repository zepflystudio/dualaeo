import 'dotenv/config';
import { Pool } from 'pg';

/**
 * The E2E suite talks to Postgres with plain SQL rather than through Prisma.
 * Playwright transpiles to CommonJS, and the generated Prisma 7 client is ESM
 * (it uses `import.meta`), so it cannot be required here.
 */
const pool = new Pool({ connectionString: process.env.DATABASE_URL ?? '', max: 3 });

export async function query<T extends Record<string, unknown>>(
  text: string,
  values: unknown[] = [],
): Promise<T[]> {
  const result = await pool.query(text, values);
  return result.rows as T[];
}

export async function one<T extends Record<string, unknown>>(
  text: string,
  values: unknown[] = [],
): Promise<T> {
  const rows = await query<T>(text, values);
  if (rows.length === 0) throw new Error(`No row for: ${text}`);
  return rows[0];
}

export async function maybeOne<T extends Record<string, unknown>>(
  text: string,
  values: unknown[] = [],
): Promise<T | null> {
  const rows = await query<T>(text, values);
  return rows[0] ?? null;
}

export async function closeDb(): Promise<void> {
  await pool.end();
}

/** Ids are text columns, so the suite can mint its own. */
export function newId(prefix: string): string {
  return `${prefix}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
}

export async function countRows(table: string, where: string, values: unknown[]): Promise<number> {
  const row = await one<{ count: string }>(
    `select count(*)::text as count from "${table}" where ${where}`,
    values,
  );
  return Number(row.count);
}
