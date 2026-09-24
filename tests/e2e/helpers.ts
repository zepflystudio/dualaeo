import type { Locator, Page } from '@playwright/test';
import { one, query } from './db';

/**
 * Fills the checkout form. The City field only exists for local industries, so
 * pick one first — exactly what a plumber or a clinic would do.
 */
export async function fillCheckout(
  form: Locator,
  details: { email: string; businessName: string; website: string; city: string },
): Promise<void> {
  await form.getByLabel('Your name').fill(details.businessName);
  await form.getByLabel('Work email').fill(details.email);
  await form.getByLabel('Business name').fill(details.businessName);
  await form.getByLabel('Website').fill(details.website);
  await form.getByLabel('Industry').selectOption({ label: 'Clinic' });
  await form.getByLabel('City').fill(details.city);
  // Billing details, collected at checkout for the invoice.
  await form.getByLabel('Mobile number').fill('+1 5551234567');
  await form.getByLabel('Billing address').fill('1 Test Street, Denver');
}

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

  // Twenty tests signing in from one IP would trip the real sign-in throttle.
  // It stays switched on in the app; the suite just clears its own counter.
  // (tests/unit/free-check.test.ts covers the limiter itself.)
  await query(`delete from "RateLimit" where bucket = 'auth:sign-in'`);

  // Better Auth throttles /sign-in/* on its own (a few requests per 10 seconds).
  // That limiter stays on; the suite waits it out the way a person would.
  let response = await page.request.post('/api/auth/sign-in/magic-link', {
    data: { email, callbackURL },
  });
  for (let attempt = 0; response.status() === 429 && attempt < 3; attempt += 1) {
    const retryAfter = Number(response.headers()['x-retry-after'] ?? 0);
    await page.waitForTimeout((retryAfter > 0 ? retryAfter : 60) * 1000 + 1000);
    response = await page.request.post('/api/auth/sign-in/magic-link', {
      data: { email, callbackURL },
    });
  }
  if (!response.ok()) {
    throw new Error(`Could not request a magic link for ${email}: ${response.status()}`);
  }

  // Scope to this address: checkout also issues a backup sign-in link, so the
  // newest row overall is not always the one we just asked for.
  const verification = await one<{ identifier: string }>(
    `select identifier from "Verification"
     where value::jsonb ->> 'email' = $1
     order by "createdAt" desc limit 1`,
    [email.toLowerCase().trim()],
  );

  await page.goto(
    `/api/auth/magic-link/verify?token=${verification.identifier}&callbackURL=${encodeURIComponent(callbackURL)}`,
  );
}

/**
 * Better Auth rate-limits its own endpoints, and a whole suite signing in from
 * one IP trips that. The limiter stays on; the page just waits it out, then
 * reloads, the way a person would.
 */
export async function settleOnUrl(page: Page, pattern: RegExp, timeoutMs = 90_000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (pattern.test(page.url())) return;
    const body = await page.textContent('body').catch(() => '');
    if (body && /too many requests/i.test(body)) {
      await page.waitForTimeout(11_000);
      await page.reload();
      continue;
    }
    await page.waitForTimeout(500);
  }
  throw new Error(`Never reached ${pattern}. Last URL: ${page.url()}`);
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
