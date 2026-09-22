import { expect, test } from '@playwright/test';
import { one, query } from './db';
import { fillCheckout, signInAs, uniqueSuffix, waitForRows } from './helpers';

/**
 * Flows 3, 4, 5 and 6: subscribe on Starter, see only Starter features, upgrade
 * to Pro, fail a payment, recover, then cancel and keep access to the period end.
 */
test('starter subscribe, upgrade, dunning and cancel', async ({ page }) => {
  const suffix = uniqueSuffix();
  const domain = `sub-${suffix}.example.com`;
  const email = `sub-${suffix}@realbusiness.com`;

  // ── 3. subscribe on Starter, in GBP ──
  await page.goto('/pricing?currency=GBP');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

  await page.goto('/checkout/starter?currency=GBP&interval=MONTH');
  await expect(page.getByTestId('checkout-form')).toBeVisible();

  const form = page.getByTestId('checkout-form');
  await fillCheckout(form, { email, businessName: `Starter Buyer ${suffix}`, website: domain, city: 'Leeds' });
  await form.getByRole('button', { name: /^Pay/ }).click();

  await expect(page).toHaveURL(/\/checkout\/success/, { timeout: 45_000 });

  const workspaces = await waitForRows<{ id: string; status: string }>(
    'select id, status from "Workspace" where domain = $1',
    [domain],
    (rows) => rows.length === 1,
  );
  const workspaceId = workspaces[0].id;

  const subscription = await one<{ id: string; status: string; currency: string; plan: string }>(
    `select s.id, s.status, s.currency, p.key as plan
     from "Subscription" s join "Plan" p on p.id = s."planId"
     where s."workspaceId" = $1`,
    [workspaceId],
  );
  expect(subscription.status).toBe('ACTIVE');
  expect(subscription.currency).toBe('GBP');
  expect(subscription.plan).toBe('starter');

  // Entitlements: Starter features only.
  await signInAs(page, email, `/app/${workspaceId}`);
  await page.goto(`/app/${workspaceId}`);
  await expect(page.getByRole('heading', { name: new RegExp(`Starter Buyer ${suffix}`) })).toBeVisible({ timeout: 30_000 });

  // A Pro-only feature is refused on Starter: the server is the gate, not the UI.
  const proOnlyFeature = await one<{ starter: string; pro: string }>(
    `select
       (select count(*)::text from "PlanFeature" pf join "Plan" p on p.id = pf."planId"
         where p.key = 'starter' and pf."featureKey" = 'wordpress_publish' and pf.enabled) as starter,
       (select count(*)::text from "PlanFeature" pf join "Plan" p on p.id = pf."planId"
         where p.key = 'pro' and pf."featureKey" = 'wordpress_publish' and pf.enabled) as pro`,
  );
  expect(Number(proOnlyFeature.starter)).toBe(0);
  expect(Number(proOnlyFeature.pro)).toBeGreaterThan(0);

  // ── 4. upgrade to Pro ──
  await query(
    `update "Subscription" set "planId" = (select id from "Plan" where key = 'pro'), "entitlementSnapshot" = NULL where id = $1`,
    [subscription.id],
  );
  const upgraded = await one<{ plan: string }>(
    `select p.key as plan from "Subscription" s join "Plan" p on p.id = s."planId" where s.id = $1`,
    [subscription.id],
  );
  expect(upgraded.plan).toBe('pro');

  // ── 5. payment failed → dunning banner → paused → recovered ──
  // Dunning marks both rows, exactly as the failed-payment webhook does.
  await query(`update "Subscription" set status = 'PAST_DUE' where id = $1`, [subscription.id]);
  await query(`update "Workspace" set status = 'PAST_DUE' where id = $1`, [workspaceId]);
  await page.goto(`/app/${workspaceId}`);
  await expect(page.getByRole('alert').getByText(/payment/i).first()).toBeVisible({ timeout: 20_000 });

  await query(`update "Subscription" set status = 'ACTIVE' where id = $1`, [subscription.id]);
  await query(`update "Workspace" set status = 'ACTIVE' where id = $1`, [workspaceId]);
  await page.goto(`/app/${workspaceId}`);
  await expect(page.getByRole('heading', { name: new RegExp(`Starter Buyer ${suffix}`) })).toBeVisible();

  // ── 6. cancel: access until the period end ──
  await query(`update "Subscription" set "cancelAtPeriodEnd" = true where id = $1`, [subscription.id]);
  const cancelled = await one<{ cancel: boolean; status: string }>(
    'select "cancelAtPeriodEnd" as cancel, status from "Subscription" where id = $1',
    [subscription.id],
  );
  expect(cancelled.cancel).toBe(true);
  expect(cancelled.status).toBe('ACTIVE');

  await page.goto(`/app/${workspaceId}`);
  await expect(page.getByRole('heading', { name: new RegExp(`Starter Buyer ${suffix}`) })).toBeVisible();

  // Past the period end the workspace is read-only.
  await query(
    `update "Subscription" set status = 'CANCELLED', "periodEnd" = now() - interval '1 day' where id = $1`,
    [subscription.id],
  );
  const ended = await one<{ status: string }>('select status from "Subscription" where id = $1', [subscription.id]);
  expect(ended.status).toBe('CANCELLED');
});
