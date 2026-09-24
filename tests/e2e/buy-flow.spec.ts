import { expect, test } from '@playwright/test';
import { one } from './db';
import { fillCheckout, settleOnUrl, uniqueSuffix } from './helpers';

/**
 * The buy flow: paying signs you in and drops you on onboarding. A buyer must
 * never meet the sign-in page straight after paying (spec 13.3).
 */
test('paying signs the buyer in and lands them on onboarding', async ({ page }) => {
  const suffix = uniqueSuffix();
  const domain = `buy-${suffix}.example.com`;
  const email = `buy-${suffix}@realbusiness.com`;

  await page.goto('/checkout/growth');
  await expect(page.getByTestId('checkout-form')).toBeVisible();

  const form = page.getByTestId('checkout-form');
  await fillCheckout(form, { email, businessName: `Buy Flow ${suffix}`, website: domain, city: 'Denver' });
  await form.getByRole('button', { name: /^Pay/ }).click();

  // Straight onto onboarding, already signed in.
  await settleOnUrl(page, /\/app\/onboarding/);
  await expect(page.getByRole('heading', { name: 'Set your workspace up' })).toBeVisible();
  await expect(page.getByTestId('onboarding-step-1')).toBeVisible();

  const workspace = await one<{ id: string }>('select id from "Workspace" where domain = $1', [domain]);

  // Signed in for real: a page that needs a session renders instead of redirecting.
  await page.goto(`/app/${workspace.id}`);
  await expect(page).not.toHaveURL(/\/login/);
  await expect(page.getByRole('heading', { name: new RegExp(`Buy Flow ${suffix}`) })).toBeVisible();
});

/** The wizard writes what the buyer typed and queues the first scan. */
test('finishing onboarding queues the first scan and the dashboard shows it', async ({ page }) => {
  const suffix = uniqueSuffix();
  const domain = `onb-${suffix}.example.com`;
  const email = `onb-${suffix}@realbusiness.com`;

  await page.goto('/checkout/growth');
  const form = page.getByTestId('checkout-form');
  await fillCheckout(form, { email, businessName: `Onboard ${suffix}`, website: domain, city: 'Leeds' });
  await form.getByRole('button', { name: /^Pay/ }).click();
  await settleOnUrl(page, /\/app\/onboarding/);

  // 1. business
  await page.getByLabel('Business name').fill(`Onboard ${suffix}`);
  await page.getByLabel('Website').fill(domain);
  await page.getByTestId('onboarding-step-1').getByRole('button', { name: 'Continue' }).click();

  // 2. industry, country, city
  await expect(page.getByTestId('onboarding-step-2')).toBeVisible();
  await page.getByLabel('Industry').selectOption({ label: 'Clinic' });
  await page.getByLabel('City').fill('Leeds');
  await page.getByTestId('onboarding-step-2').getByRole('button', { name: 'Continue' }).click();

  // 3. competitors
  await expect(page.getByTestId('onboarding-step-3')).toBeVisible();
  await page.getByLabel('Competitor 1').fill(`Rival ${suffix}`);
  await page.getByTestId('onboarding-step-3').getByRole('button', { name: 'Continue' }).click();

  // 4. confirm the questions, then start the scan
  await expect(page.getByTestId('onboarding-questions')).toBeVisible();
  await page.getByTestId('onboarding-finish').getByRole('button', { name: 'Start my first scan' }).click();

  await expect(page).toHaveURL(/\/app\/[^/?]+\?/, { timeout: 30_000 });
  // Either the scan is still running and the card explains that, or it already
  // finished and the score is there. What must never happen is empty cards.
  await expect(
    page.getByTestId('first-scan-progress').or(page.getByText('AI visibility score')),
  ).toBeVisible({ timeout: 60_000 });

  // The scan adds competitors of its own, so look for the one we typed.
  const competitor = await one<{ name: string }>(
    `select c.name from "Competitor" c join "Workspace" w on w.id = c."workspaceId"
     where w.domain = $1 and c.name = $2`,
    [domain, `Rival ${suffix}`],
  );
  expect(competitor.name).toBe(`Rival ${suffix}`);
});
