import { expect, test } from '@playwright/test';
import { one } from './db';
import { adminEmail, signInAs, totalCostSince, uniqueSuffix } from './helpers';

/** Flow 5: an admin changes a provider key and sees the cost dashboard. */
test('an admin saves a provider key, tests it, and reads the cost dashboard', async ({ page }) => {
  const suffix = uniqueSuffix();
  const email = await adminEmail();
  await signInAs(page, email, '/admin');

  // ── change a provider key ──
  await page.goto('/admin/integrations');
  await expect(page.getByRole('heading', { name: 'Integrations' })).toBeVisible();
  await expect(page.getByText('AI_MOCK is on')).toBeVisible();

  const apiKey = `sk-or-e2e-${suffix}`;
  await page.locator('#openrouter-apiKey').fill(apiKey);
  await page
    .locator('form')
    .filter({ has: page.locator('#openrouter-apiKey') })
    .getByRole('button', { name: 'Save', exact: true })
    .click();
  await expect(page.getByText('OpenRouter saved.')).toBeVisible({ timeout: 20_000 });

  // It is stored encrypted, never as plaintext.
  const credential = await one<{ encryptedJson: string | null }>(
    'select "encryptedJson" from "ProviderCredential" where provider = $1',
    ['openrouter'],
  );
  expect(credential.encryptedJson).not.toContain(apiKey);
  expect(credential.encryptedJson?.startsWith('v1:')).toBe(true);

  // ── test the connection ──
  await page
    .locator('form')
    .filter({ has: page.locator('#openrouter-apiKey') })
    .getByRole('button', { name: 'Test connection' })
    .click();
  await expect(page.getByText(/OpenRouter: Mock OK/i)).toBeVisible({ timeout: 20_000 });

  // The change is on the audit trail, with the secret redacted.
  const entry = await one<{ diff: unknown }>(
    `select diff from "AuditLog"
     where action = 'provider.save' and "entityId" = 'openrouter'
     order by "createdAt" desc limit 1`,
  );
  expect(JSON.stringify(entry.diff)).not.toContain(apiKey);
  expect(JSON.stringify(entry.diff)).toContain('«changed»');

  // ── the cost dashboard reconciles with CostLog ──
  await page.goto('/admin/usage?days=90');
  await expect(page.getByRole('heading', { name: 'Usage & cost' })).toBeVisible();
  await expect(page.getByText('Spend by day')).toBeVisible();
  await expect(page.getByText('Per workspace — this month')).toBeVisible();

  const total = await totalCostSince(90);
  expect(total).toBeGreaterThan(0);

  const shown = await page
    .locator('p')
    .filter({ hasText: /^\$[\d,]+\.\d{2}$/ })
    .first()
    .textContent();
  expect(shown).toBe(
    new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(total),
  );

  // CSV export works and carries a header row.
  const csv = await page.request.get('/api/admin/export/cost-logs?days=90');
  expect(csv.status()).toBe(200);
  expect(await csv.text()).toContain('provider,model,kind');
});
