import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

/**
 * Spec 15.2: no serious accessibility violations on the pages a buyer sees,
 * and the marketing pages keep the structure AI crawlers need.
 */
const PAGES = ['/', '/pricing', '/ai-visibility-checker', '/checkout/starter'];

for (const path of PAGES) {
  test(`no serious accessibility violations on ${path}`, async ({ page }) => {
    await page.goto(path);
    await page.waitForLoadState('domcontentloaded');

    const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
    const serious = results.violations.filter((violation) => violation.impact === 'serious' || violation.impact === 'critical');

    expect(
      serious.map((violation) => `${violation.id}: ${violation.nodes.length} node(s) — ${violation.help}`),
      `axe found serious violations on ${path}`,
    ).toEqual([]);
  });
}

test('marketing templates carry the structure crawlers need', async ({ page }) => {
  for (const path of ['/', '/ai-seo-for/dentists', '/guides/how-to-rank-in-chatgpt']) {
    await page.goto(path);
    await expect(page.locator('h1')).toHaveCount(1);
    await expect(page.locator('link[rel="canonical"]')).toHaveCount(1);
    await expect(page.locator('meta[name="description"]')).toHaveCount(1);
    expect(await page.locator('script[type="application/ld+json"]').count()).toBeGreaterThan(0);
    await expect(page.locator('main')).toHaveCount(1);
  }
});

test('the checker form works without JavaScript', async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto('/ai-visibility-checker');

  const form = page.getByTestId('free-check-form');
  await expect(form).toBeVisible();
  // Step one asks for the website and nothing else.
  await expect(form.getByLabel('Your website')).toBeVisible();
  // The form posts to a server action, so it submits with scripts disabled.
  await expect(form.locator('button[type="submit"]')).toBeVisible();
  // The rest of the fields are revealed by the noscript stylesheet, not duplicated.
  await expect(form.getByLabel('Industry')).toBeVisible();
  await context.close();
});
