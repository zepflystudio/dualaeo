import { chromium } from '@playwright/test';
import fs from 'node:fs';
const base = 'https://rankinaiseo.com';
const out = process.env.SHOT_DIR;
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
for (const spec of (process.env.SHOT_PAGES ?? '/').split(',')) {
  const [path, y] = spec.split('@');
  const res = await page.goto(base + path, { waitUntil: 'networkidle', timeout: 90000 }).catch(() => null);
  if (!res || !res.ok()) { console.log(path, res ? res.status() : 'failed'); continue; }
  if (y) await page.evaluate((n) => window.scrollTo(0, Number(n)), y);
  await page.waitForTimeout(600);
  const name = ((path === '/' ? 'home' : path.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '')) + (y ? `-${y}` : '')) + '.png';
  await page.screenshot({ path: `${out}/${name}` });
  console.log('shot', name);
}
await browser.close();
