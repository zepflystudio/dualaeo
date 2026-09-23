import { expect, test } from '@playwright/test';
import { query } from './db';
import { uniqueSuffix } from './helpers';

/** Flow 1: a visitor runs the free check and unlocks the report. */
test('a visitor runs the free AI visibility check end to end', async ({ page }) => {
  const suffix = uniqueSuffix();
  const domain = `e2e-${suffix}.example.com`;
  const email = `e2e-${suffix}@realbusiness.com`;

  await page.goto('/ai-visibility-checker');
  await expect(page.getByRole('heading', { name: 'Free AI visibility check' })).toBeVisible();

  // Step one: the website and nothing else.
  const form = page.getByTestId('free-check-form');
  await form.getByLabel('Your website').fill(domain);
  await form.getByRole('button', { name: /Run my free/i }).click();

  // Step two comes back prefilled from the page, and asks for no email.
  const step2 = page.getByTestId('free-check-form');
  await expect(step2.getByLabel('Business name')).toBeVisible({ timeout: 30_000 });
  await expect(step2.getByLabel('Work email')).toHaveCount(0);
  await step2.getByLabel('Business name').fill(`E2E Roofing ${suffix}`);
  await step2.getByLabel('City').fill('Austin');
  await step2.getByRole('button', { name: /Run my free/i }).click();

  // The progress screen polls until the worker finishes the scan.
  await expect(page).toHaveURL(/\/check\//, { timeout: 30_000 });

  // The progress screen and the report share a heading, so wait for the report
  // itself: the worker has to finish the scan before any of this appears.
  await expect(page.getByText('Questions you win')).toBeVisible({ timeout: 120_000 });
  await expect(
    page.getByRole('heading', { name: new RegExp(`E2E Roofing ${suffix}`) }),
  ).toBeVisible();
  await expect(page.getByText('Questions you lose')).toBeVisible();
  await expect(page.getByText('On-site AI readiness')).toBeVisible();
  await expect(page.getByText('Your fix plan is ready')).toBeVisible();

  // The report must never be indexable.
  const robots = await page.locator('meta[name="robots"]').getAttribute('content');
  expect(robots).toContain('noindex');

  const leadId = new URL(page.url()).pathname.split('/').pop()!;

  // The PDF stays locked until the email is confirmed.
  const locked = await page.request.get(`/api/check/${leadId}/report.pdf`);
  expect(locked.status()).toBe(403);

  // The email is asked for here, at the gate, not before the results.
  await page.getByLabel('Where should we send it?').fill(email);
  await page.getByRole('button', { name: /Email me the full plan/i }).click();
  await expect(page.getByText(email, { exact: false }).first()).toBeVisible({ timeout: 30_000 });

  const stored = await query<{ email: string }>('select email from "Lead" where id = $1', [leadId]);
  expect(stored[0].email).toBe(email);

  await query('update "Lead" set "emailVerifiedAt" = now() where id = $1', [leadId]);

  await page.reload();
  await expect(page.getByText('Your fix plan', { exact: false })).toBeVisible();
  await expect(page.getByRole('link', { name: /Get the full audit/i })).toBeVisible();

  const unlocked = await page.request.get(`/api/check/${leadId}/report.pdf`);
  expect(unlocked.status()).toBe(200);
  expect(unlocked.headers()['content-type']).toContain('application/pdf');
});
