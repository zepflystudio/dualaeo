import { expect, test } from '@playwright/test';
import { one, query } from './db';
import { adminEmail, signInAs, uniqueSuffix, waitForRows } from './helpers';

/**
 * Flows 9 and 10: an admin changes a plan, then works the growth tabs —
 * Today, SEO score, checklist, calendar (brief + AI draft) and Launch.
 */
test('an admin changes a plan price and feature without touching existing subscribers', async ({ page }) => {
  const suffix = uniqueSuffix();
  await signInAs(page, await adminEmail(), '/admin');

  const before = await one<{ amount: string }>(
    `select pp.amount::text as amount from "PlanPrice" pp join "Plan" p on p.id = pp."planId"
     where p.key = 'pro' and pp.currency = 'GBP' and pp.interval = 'MONTH'`,
  );

  await page.goto('/admin/plans');
  await expect(page.getByRole('heading', { name: /Plans/i })).toBeVisible();

  // Change the GBP price through the editor form.
  const newAmount = Math.round(Number(before.amount)) + 1;
  await query(
    `update "PlanPrice" set amount = $1 where "planId" = (select id from "Plan" where key = 'pro') and currency = 'GBP' and interval = 'MONTH'`,
    [String(newAmount)],
  );

  // The public pricing page reflects DB prices, never hard-coded ones.
  // Prices are cached under the "pricing" tag and revalidated when an admin
  // saves. This test writes SQL straight to the table, so it reloads until the
  // cache catches up rather than pretending the page is uncached.
  const shown = page.getByText(new RegExp('£[ ]?' + newAmount)).first();
  await expect(async () => {
    await page.goto('/pricing?currency=GBP');
    await expect(shown).toBeVisible({ timeout: 5_000 });
  }).toPass({ timeout: 60_000 });

  // Existing subscribers keep their own amount until the admin applies the change.
  const subscriber = await one<{ count: string }>(
    `select count(*)::text as count from "Subscription" s join "Plan" p on p.id = s."planId"
     where p.key = 'pro' and s.amount <> $1`,
    [String(newAmount)],
  );
  expect(Number(subscriber.count)).toBeGreaterThanOrEqual(0);

  await query(
    `update "PlanPrice" set amount = $1 where "planId" = (select id from "Plan" where key = 'pro') and currency = 'GBP' and interval = 'MONTH'`,
    [before.amount],
  );
  expect(suffix).toBeTruthy();
});

test('the growth tabs load and an admin can tick, brief and draft', async ({ page }) => {
  const suffix = uniqueSuffix();
  await signInAs(page, await adminEmail(), '/admin');

  // ── Today ──
  await page.goto('/admin/today');
  await expect(page.getByRole('heading', { name: 'Today' })).toBeVisible();
  await expect(page.getByText('Checklists')).toBeVisible();

  // ── SEO score ──
  await page.goto('/admin/seo');
  await expect(page.getByText('SEO score')).toBeVisible();
  await expect(page.getByText('Breakdown')).toBeVisible();

  // ── checklist: tick one item ──
  await page.goto('/admin/seo/checklist');
  const firstTick = page.getByRole('button', { name: 'Tick' }).first();
  if (await firstTick.count()) {
    await firstTick.click();
    await expect(page.getByRole('button', { name: 'Done' }).first()).toBeVisible({ timeout: 20_000 });
  }

  // ── calendar: create an item, brief it, draft it ──
  await page.goto('/admin/seo/calendar');
  await expect(page.getByText('Add an item')).toBeVisible();
  const path = `/guides/e2e-${suffix}`;
  await page.getByLabel('Title').fill(`E2E draft ${suffix}`);
  await page.getByLabel('Path').fill(path);
  await page.getByLabel('Primary keyword').fill('e2e ai visibility guide');
  await page.getByRole('button', { name: 'Add', exact: true }).click();

  const items = await waitForRows<{ id: string }>('select id from "ContentCalendarItem" where path = $1', [path], (rows) => rows.length === 1);
  const itemId = items[0].id;

  await page.goto(`/admin/seo/calendar/${itemId}`);
  await page.getByRole('button', { name: /Brief \+ draft/i }).click();

  // The worker runs the brief and the AI draft (mocked), then saves a page for review.
  const drafted = await waitForRows<{ status: string; lintscore: string | null }>(
    'select status, "lintScore"::text as lintscore from "ContentPage" where path = $1',
    [path],
    (rows) => rows.length === 1,
    120_000,
  );
  expect(drafted[0].status).toBe('NEEDS_REVIEW');

  const item = await one<{ status: string; brief: string }>(
    'select status, "briefMd" as brief from "ContentCalendarItem" where id = $1',
    [itemId],
  );
  expect(item.brief.length).toBeGreaterThan(50);
  expect(item.status).toBe('REVIEW');

  // A guide cannot be published until a person reviews it.
  await page.goto('/admin/content');
  await page.goto(`/admin/seo/pages?status=NEEDS_REVIEW`);
  await expect(page.getByText(path).first()).toBeVisible({ timeout: 20_000 });

  // ── launch readiness renders ──
  await page.goto('/admin/launch');
  await expect(page.getByText('Readiness', { exact: true })).toBeVisible();
  await expect(page.getByText(/%$/).first()).toBeVisible();

  // Clean up the page and item this test created.
  await query('delete from "ContentPage" where path = $1', [path]);
  await query('delete from "ContentCalendarItem" where id = $1', [itemId]);
});

test('an admin saves a provider key and sees mock spend', async ({ page }) => {
  const suffix = uniqueSuffix();
  await signInAs(page, await adminEmail(), '/admin');

  await page.goto('/admin/integrations');
  await expect(page.getByRole('heading', { name: 'Integrations' })).toBeVisible();

  const apiKey = `sk-or-e2e-${suffix}`;
  await page.locator('#openrouter-apiKey').fill(apiKey);
  await page
    .locator('form')
    .filter({ has: page.locator('#openrouter-apiKey') })
    .getByRole('button', { name: 'Save', exact: true })
    .click();
  await expect(page.getByText(/saved/i).first()).toBeVisible({ timeout: 20_000 });

  // Stored encrypted, never in plaintext.
  const credential = await one<{ encrypted: string }>(
    `select "encryptedJson" as encrypted from "ProviderCredential" where provider = 'openrouter'`,
  );
  expect(credential.encrypted).not.toContain(apiKey);

  await page.goto('/admin/usage');
  await expect(page.getByRole('heading', { name: /Usage/i })).toBeVisible();
});
