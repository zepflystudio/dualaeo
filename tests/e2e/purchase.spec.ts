import { expect, test } from '@playwright/test';
import { countRows, one } from './db';
import { signInAs, uniqueSuffix } from './helpers';

/** Flow 2: buying the one-time $297 audit. */
test('a visitor buys the full audit and gets a workspace', async ({ page }) => {
  const suffix = uniqueSuffix();
  const domain = `audit-${suffix}.example.com`;
  const email = `audit-${suffix}@realbusiness.com`;

  await page.goto('/pricing');
  await expect(page.getByRole('heading', { name: 'Straightforward pricing' })).toBeVisible();
  await page.getByRole('link', { name: 'Buy the audit' }).first().click();

  await expect(page).toHaveURL(/\/checkout\?plan=audit/);
  await expect(page.getByRole('heading', { name: 'Full Audit' })).toBeVisible();

  const form = page.getByTestId('checkout-form');
  await form.getByLabel('Work email').fill(email);
  await form.getByLabel('Business name').fill(`Audit Buyer ${suffix}`);
  await form.getByLabel('Website').fill(domain);
  await form.getByLabel('City').fill('Phoenix');
  await form.getByRole('button', { name: /Continue to payment/i }).click();

  await expect(page).toHaveURL(/\/checkout\/success/, { timeout: 30_000 });
  await expect(page.getByRole('heading', { name: 'You are all set' })).toBeVisible();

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
});

/** Flow 3: subscribing to Growth. */
test('a visitor subscribes to Growth and lands in their dashboard', async ({ page }) => {
  const suffix = uniqueSuffix();
  const domain = `growth-${suffix}.example.com`;
  const email = `growth-${suffix}@realbusiness.com`;

  await page.goto('/checkout?plan=growth');
  await expect(page.getByRole('heading', { name: 'Growth' })).toBeVisible();

  const form = page.getByTestId('checkout-form');
  await form.getByLabel('Work email').fill(email);
  await form.getByLabel('Business name').fill(`Growth Buyer ${suffix}`);
  await form.getByLabel('Website').fill(domain);
  await form.getByLabel('City').fill('Charlotte');
  await form.getByRole('button', { name: /Continue to payment/i }).click();

  await expect(page).toHaveURL(/\/checkout\/success/, { timeout: 30_000 });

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

  // The new owner can sign in and see their own billing page.
  await signInAs(page, email, `/app/${workspace.id}`);
  await page.goto(`/app/${workspace.id}/billing`);

  await expect(page.getByRole('heading', { name: 'Billing' })).toBeVisible();
  await expect(page.getByText('Growth').first()).toBeVisible();
});
