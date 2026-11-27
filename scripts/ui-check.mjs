// Drives the header, the checker stepper and a tool the way a person would,
// and reports what actually happened. Usage: node scripts/ui-check.mjs [baseUrl]
import { chromium } from '@playwright/test';

const BASE = process.argv[2] ?? 'http://localhost:3000';
const out = [];
const say = (ok, line) => out.push(`${ok ? 'ok  ' : 'FAIL'} ${line}`);

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await context.newPage();

// ── header menus ────────────────────────────────────────────────────────────
await page.goto(`${BASE}/`, { waitUntil: 'networkidle' });

await page.getByRole('button', { name: 'Tools' }).click();
const toolsOpen = await page.getByRole('button', { name: 'Tools' }).getAttribute('aria-expanded');
await page.getByRole('button', { name: 'Solutions' }).click();
const toolsAfter = await page.getByRole('button', { name: 'Tools' }).getAttribute('aria-expanded');
const solutionsOpen = await page.getByRole('button', { name: 'Solutions' }).getAttribute('aria-expanded');
say(toolsOpen === 'true', 'Tools menu opens');
say(toolsAfter === 'false', 'opening Solutions closes Tools (only one open at a time)');
say(solutionsOpen === 'true', 'Solutions menu opens');

await page.mouse.click(700, 700);
const afterOutside = await page.getByRole('button', { name: 'Solutions' }).getAttribute('aria-expanded');
say(afterOutside === 'false', 'clicking outside closes the menu');

await page.getByRole('button', { name: 'Learn' }).click();
await page.keyboard.press('Escape');
const afterEscape = await page.getByRole('button', { name: 'Learn' }).getAttribute('aria-expanded');
say(afterEscape === 'false', 'Escape closes the menu');

// ── signed-out header ───────────────────────────────────────────────────────
say(await page.getByRole('link', { name: 'Sign up free' }).isVisible(), 'signed out: Sign up free shows');

// ── checker stepper, no page reload ─────────────────────────────────────────
await page.goto(`${BASE}/ai-visibility-checker`, { waitUntil: 'networkidle' });
const form = page.getByTestId('free-check-form');
await form.getByLabel('Your website').fill('example.com');
const urlBefore = page.url();
await form.getByRole('button', { name: 'Continue' }).click();
await page.waitForTimeout(400);
const industryVisible = await form.getByLabel('Industry').isVisible().catch(() => false);
say(page.url() === urlBefore, 'Continue does not reload the page');
say(industryVisible, 'step 2 appears in place, with the details fields');

// ── tool gate opens a dialog, not a new page ────────────────────────────────
await page.goto(`${BASE}/tools/ai-readiness-checker?url=example.com`, { waitUntil: 'networkidle' });
const gate = page.getByText('Log in to run this tool');
if (await gate.isVisible().catch(() => false)) {
  const before = page.url();
  await page.getByRole('button', { name: 'Sign up free' }).first().click();
  await page.waitForTimeout(500);
  const dialog = await page.getByRole('dialog').isVisible().catch(() => false);
  say(dialog, 'tool gate opens the sign-up dialog');
  say(page.url() === before, 'the dialog does not navigate away');
} else {
  say(true, 'tool gate not shown (already signed in)');
}

await browser.close();
console.log(out.join('\n'));
process.exitCode = out.some((line) => line.startsWith('FAIL')) ? 1 : 0;
