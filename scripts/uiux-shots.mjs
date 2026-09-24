// One screenshot pass at two widths, plus the checks that matter more than
// taste: horizontal scroll, clipped text and tap targets under 44px.
// Usage: node scripts/uiux-shots.mjs [baseUrl]
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from '@playwright/test';

const BASE = process.argv[2] ?? process.env.UIUX_BASE_URL ?? 'http://localhost:3000';
const OUT = '.uiux';
const PATHS = ['/', '/pricing', '/ai-visibility-checker', '/ai-seo-for/dentists', '/tools/ai-crawler-checker', '/services/ai-seo-audit', '/about', '/login'];
const SIZES = [
  { name: 'mobile', width: 390, height: 844 },
  { name: 'desktop', width: 1440, height: 900 },
];

/** Runs in the page: the problems a screenshot alone would not prove. */
function audit() {
  const doc = document.documentElement;
  const overflow = Math.max(0, doc.scrollWidth - doc.clientWidth);

  const wide = [...document.querySelectorAll('body *')]
    .filter((el) => {
      const box = el.getBoundingClientRect();
      return box.width > 0 && box.right > doc.clientWidth + 1;
    })
    .slice(0, 8)
    .map((el) => `${el.tagName.toLowerCase()}.${String(el.className || '').split(' ')[0]}`);

  const small = [...document.querySelectorAll('a[href], button, input, select, summary')]
    .filter((el) => {
      const box = el.getBoundingClientRect();
      if (box.width === 0 || box.height === 0) return false;
      const style = getComputedStyle(el);
      if (style.position === 'fixed' && style.visibility === 'hidden') return false;
      // The footer is a dense link index: 36px there, 44px everywhere else.
      const inFooter = el.closest('footer') !== null;
      return box.height < (inFooter ? 36 : 44) && el.closest('nav, header, footer, form') !== null;
    })
    .slice(0, 12)
    .map((el) => `${el.tagName.toLowerCase()} "${(el.textContent || '').trim().slice(0, 28)}" ${Math.round(el.getBoundingClientRect().height)}px`);

  const clipped = [...document.querySelectorAll('p, h1, h2, h3, li, span, a')]
    .filter((el) => el.scrollWidth > el.clientWidth + 2 && getComputedStyle(el).overflow !== 'visible')
    .slice(0, 8)
    .map((el) => `${el.tagName.toLowerCase()} "${(el.textContent || '').trim().slice(0, 28)}"`);

  return {
    overflow,
    wide,
    small,
    clipped,
    checkerForms: document.querySelectorAll('[data-testid="free-check-form"]').length,
    h1: document.querySelectorAll('h1').length,
  };
}

const browser = await chromium.launch();
const report = [];

for (const size of SIZES) {
  const context = await browser.newContext({ viewport: { width: size.width, height: size.height } });
  const page = await context.newPage();
  for (const path of PATHS) {
    const file = `${OUT}/${path === '/' ? 'home' : path.replace(/^\//, '').replace(/\//g, '-')}-${size.name}.png`;
    await mkdir(OUT, { recursive: true });
    let status = 0;
    try {
      const response = await page.goto(`${BASE}${path}`, { waitUntil: 'networkidle', timeout: 45_000 });
      status = response?.status() ?? 0;
    } catch (error) {
      report.push({ path, size: size.name, error: String(error).slice(0, 120) });
      continue;
    }
    await page.screenshot({ path: file, fullPage: true });
    const found = await page.evaluate(audit);
    report.push({ path, size: size.name, status, file, ...found });
  }
  await context.close();
}

await browser.close();
await writeFile(`${OUT}/report.json`, JSON.stringify(report, null, 2));

for (const row of report) {
  const problems = [
    row.error ? `ERROR ${row.error}` : null,
    row.status && row.status >= 400 ? `status ${row.status}` : null,
    row.overflow > 0 ? `h-scroll ${row.overflow}px [${(row.wide ?? []).join(', ')}]` : null,
    (row.clipped ?? []).length ? `clipped: ${row.clipped.join(' | ')}` : null,
    (row.small ?? []).length ? `tap<44: ${row.small.join(' | ')}` : null,
    row.checkerForms > 1 ? `${row.checkerForms} checker forms` : null,
    row.h1 !== 1 && row.status === 200 ? `${row.h1} h1` : null,
  ].filter(Boolean);
  console.log(`${problems.length ? 'FAIL' : 'ok  '} ${row.size.padEnd(7)} ${row.path} ${problems.join(' · ')}`);
}
