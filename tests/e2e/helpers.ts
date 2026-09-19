import type { Page } from '@playwright/test';
import { one, query } from './db';

export function uniqueSuffix(): string {
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

/**
 * Signs in through the real magic-link flow: request a link, read the token
 * straight from the Verification table, then follow it.
 */
export async function signInAs(page: Page, email: string, callbackURL = '/app'): Promise<void> {
  // Signing in as someone else means signing out first, exactly as a person would.
  await page.context().clearCookies();

  const response = await page.request.post('/api/auth/sign-in/magic-link', {
    data: { email, callbackURL },
  });
  if (!response.ok()) {
    throw new Error(`Could not request a magic link for ${email}: ${response.status()}`);
  }

  const verification = await one<{ identifier: string }>(
    'select identifier from "Verification" order by "createdAt" desc limit 1',
  );

  await page.goto(
    `/api/auth/magic-link/verify?token=${verification.identifier}&callbackURL=${encodeURIComponent(callbackURL)}`,
  );
}

export async function adminEmail(): Promise<string> {
  const admin = await one<{ email: string }>(
    `select email from "User" where role = 'SUPER_ADMIN' order by "createdAt" asc limit 1`,
  );
  return admin.email;
}

/** Total AI spend in the window, straight from CostLog. */
export async function totalCostSince(days: number): Promise<number> {
  const row = await one<{ total: string }>(
    `select coalesce(sum("costUsd"), 0)::text as total
     from "CostLog"
     where "createdAt" >= now() - ($1 || ' days')::interval`,
    [String(days)],
  );
  return Math.round((Number(row.total) + Number.EPSILON) * 1e6) / 1e6;
}

export async function assetStatus(assetId: string): Promise<string> {
  const row = await one<{ status: string }>('select status from "Asset" where id = $1', [assetId]);
  return row.status;
}

export async function waitForRows<T extends Record<string, unknown>>(
  sql: string,
  values: unknown[],
  predicate: (rows: T[]) => boolean,
  timeoutMs = 60_000,
): Promise<T[]> {
  const deadline = Date.now() + timeoutMs;
  let rows: T[] = [];

  while (Date.now() < deadline) {
    rows = await query<T>(sql, values);
    if (predicate(rows)) return rows;
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
  throw new Error(`Timed out waiting for: ${sql}`);
}
