import { expect, test } from '@playwright/test';
import { countRows, one } from './db';
import { fillCheckout, settleOnUrl, signInAs, uniqueSuffix, waitForRows } from './helpers';

/** Flow 2: buying the one-time $297 audit. */
test('a visitor buys the full audit and gets a workspace', async ({ page }) => {
  const suffix = uniqueSuffix();
  const domain = `audit-${suffix}.example.com`;
  const email = `audit-${suffix}@realbusiness.com`;

  await page.goto('/pricing');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await page.getByRole('link', { name: 'Buy the audit' }).first().click();

  await expect(page).toHaveURL(/\/checkout\/audit/);
  await expect(page.getByTestId('checkout-form')).toBeVisible();

  const form = page.getByTestId('checkout-form');
  await fillCheckout(form, { email, businessName: `Audit Buyer ${suffix}`, website: domain, city: 'Phoenix' });
  await form.getByRole('button', { name: /^Pay/ }).click();

  // Paying signs the buyer in and drops them on onboarding (spec 13.3).
  await settleOnUrl(page, /\/app\/onboarding/);

  const workspace = await one<{ id: string; status: string }>(
    'select id, status from "Workspace" where domain = $1',
    [domain],
  );
  expect(workspace.status).toBe('ACTIVE');

  const payment = await one<{ kind: string; status: string; amount: string }>(
    'select kind, status, amount::text from "Payment" where "workspaceId" = $1',
    [workspace.id],
  );
  expect(payment.kind).toBe('one_time');
  expect(payment.status).toBe('SUCCEEDED');
  expect(Number(payment.amount)).toBe(297);

  // A one-time audit does not create a subscription.
  expect(await countRows('Subscription', '"workspaceId" = $1', [workspace.id])).toBe(0);

  // The full-audit job runs and the report becomes visible in the dashboard.
  const audit = await waitForRows<{ id: string; status: string; score: string | null }>(
    `select id, status, score::text as score from "ScanRun" where "workspaceId" = $1 and kind = 'AUDIT'`,
    [workspace.id],
    (rows) => rows.length === 1 && ['COMPLETED', 'PARTIAL'].includes(rows[0].status),
    120_000,
  );
  expect(Number(audit[0].score)).toBeGreaterThanOrEqual(0);

  await signInAs(page, email, `/app/${workspace.id}`);
  await page.goto(`/app/${workspace.id}`);
  await expect(page.getByRole('heading', { name: new RegExp(`Audit Buyer ${suffix}`) })).toBeVisible({ timeout: 30_000 });

  // The audit fee is credited automatically when a done-for-you plan starts
  // within 30 days; that path is covered by the payments unit tests.
});

/** Flow 3: subscribing to Growth. */
test('a visitor subscribes to Growth and lands in their dashboard', async ({ page }) => {
  const suffix = uniqueSuffix();
  const domain = `growth-${suffix}.example.com`;
  const email = `growth-${suffix}@realbusiness.com`;

  await page.goto('/checkout/growth');
  await expect(page.getByTestId('checkout-form')).toBeVisible();

  const form = page.getByTestId('checkout-form');
  await fillCheckout(form, { email, businessName: `Growth Buyer ${suffix}`, website: domain, city: 'Charlotte' });
  await form.getByRole('button', { name: /^Pay/ }).click();

  await settleOnUrl(page, /\/app\/onboarding/);

  const workspace = await one<{ id: string; planKey: string }>(
    `select w.id, p.key as "planKey"
     from "Workspace" w join "Plan" p on p.id = w."planId"
     where w.domain = $1`,
    [domain],
  );
  expect(workspace.planKey).toBe('growth');

  const subscription = await one<{ status: string; amount: string }>(
    'select status, amount::text from "Subscription" where "workspaceId" = $1',
    [workspace.id],
  );
  expect(subscription.status).toBe('ACTIVE');
  expect(Number(subscription.amount)).toBe(997);
  expect(await countRows('Membership', '"workspaceId" = $1', [workspace.id])).toBe(1);

  // Paying already signed them in, so they walk straight to their billing page.
  await page.goto(`/app/${workspace.id}/billing`);
  await expect(page.getByRole('heading', { name: 'Billing', exact: true })).toBeVisible();
  await expect(page.getByText('Growth').first()).toBeVisible();
});
