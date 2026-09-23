import { expect, test } from '@playwright/test';

/** Flow 2: every free tool returns a result without an account. */
const TOOLS = [
  { path: '/tools/ai-crawler-checker', field: 'Website', value: 'example.com', expect: /GPTBot|crawler/i },
  { path: '/tools/ai-readiness-checker', field: 'Website', value: 'example.com', expect: /score|readiness/i },
  { path: '/tools/llms-txt-generator', field: 'Website', value: 'example.com', expect: /llms\.txt|# /i },
  { path: '/tools/schema-generator', field: 'Business name', value: 'Northside Plumbing', expect: /@context|schema\.org/i },
  { path: '/tools/ai-overview-checker', field: 'Search', value: 'roof repair cost', expect: /AI Overview|sources|no overview/i },
];

for (const tool of TOOLS) {
  test(`free tool ${tool.path} returns a result`, async ({ page }) => {
    await page.goto(tool.path);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

    const form = page.locator('form').filter({ has: page.getByLabel(tool.field, { exact: false }) }).first();
    await form.getByLabel(tool.field, { exact: false }).first().fill(tool.value);
    await form.getByRole('button').first().click();

    // Scope to the page body: the header nav lists the tools by name too.
    await expect(page.locator('main').getByText(tool.expect).first()).toBeVisible({ timeout: 45_000 });
  });
}

test('tool pages are indexable and carry structured data', async ({ page }) => {
  await page.goto('/tools/ai-crawler-checker');
  const robots = await page.locator('meta[name="robots"]').count();
  if (robots) {
    expect(await page.locator('meta[name="robots"]').getAttribute('content')).not.toContain('noindex');
  }
  await expect(page.locator('link[rel="canonical"]')).toHaveCount(1);
  expect(await page.locator('script[type="application/ld+json"]').count()).toBeGreaterThan(0);
});
