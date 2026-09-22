#!/usr/bin/env node
/**
 * Performance budget check (spec 11.7): `pnpm perf [paths...]` against a
 * running build (PERF_URL, default http://localhost:3000). Measures LCP, CLS
 * and JS weight with Playwright on a throttled mobile profile, and runs
 * Lighthouse too when the `lighthouse` package is installed. Exits 1 on a miss.
 */
import { chromium, devices } from '@playwright/test';

const BASE = process.env.PERF_URL ?? 'http://localhost:3000';
const PATHS = process.argv.slice(2).length ? process.argv.slice(2) : ['/', '/ai-seo-for/dentists', '/guides/geo-vs-aeo-vs-seo'];
const BUDGET = { lcpMs: 2500, cls: 0.1, jsKb: 180, lighthouseMobile: 90 };

async function measure(browser, path) {
  const context = await browser.newContext({ ...devices['Pixel 7'] });
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  // Roughly Lighthouse's "slow 4G" + 4× CPU slowdown.
  await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: (1.6 * 1024 * 1024) / 8, uploadThroughput: (750 * 1024) / 8 });
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });

  let jsBytes = 0;
  page.on('response', async (response) => {
    if (response.request().resourceType() !== 'script') return;
    const length = Number(response.headers()['content-length'] ?? 0);
    jsBytes += length || (await response.body().catch(() => Buffer.alloc(0))).length;
  });

  await page.addInitScript(() => {
    window.__perf = { lcp: 0, cls: 0 };
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) window.__perf.lcp = entry.startTime;
    }).observe({ type: 'largest-contentful-paint', buffered: true });
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) if (!entry.hadRecentInput) window.__perf.cls += entry.value;
    }).observe({ type: 'layout-shift', buffered: true });
  });

  const response = await page.goto(`${BASE}${path}`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(500);
  const metrics = await page.evaluate(() => window.__perf);
  await context.close();
  return { path, status: response?.status() ?? 0, lcpMs: Math.round(metrics.lcp), cls: Number(metrics.cls.toFixed(3)), jsKb: Math.round(jsBytes / 1024) };
}

async function lighthouseScore(path) {
  let lighthouse;
  try {
    ({ default: lighthouse } = await import('lighthouse'));
  } catch {
    return null;
  }
  const { launch } = await import('chrome-launcher');
  const chrome = await launch({ chromeFlags: ['--headless=new'] });
  try {
    const result = await lighthouse(`${BASE}${path}`, { port: chrome.port, onlyCategories: ['performance'], formFactor: 'mobile' });
    return Math.round((result?.lhr.categories.performance.score ?? 0) * 100);
  } finally {
    await chrome.kill();
  }
}

const browser = await chromium.launch();
const failures = [];
for (const path of PATHS) {
  const result = await measure(browser, path);
  const score = await lighthouseScore(path);
  const misses = [];
  if (result.status !== 200) misses.push(`status ${result.status}`);
  if (result.lcpMs > BUDGET.lcpMs) misses.push(`LCP ${result.lcpMs}ms > ${BUDGET.lcpMs}ms`);
  if (result.cls > BUDGET.cls) misses.push(`CLS ${result.cls} > ${BUDGET.cls}`);
  if (result.jsKb > BUDGET.jsKb) misses.push(`JS ${result.jsKb}KB > ${BUDGET.jsKb}KB`);
  if (score !== null && score < BUDGET.lighthouseMobile) misses.push(`Lighthouse ${score} < ${BUDGET.lighthouseMobile}`);
  console.log(`${misses.length ? 'FAIL' : 'ok  '} ${path}  LCP ${result.lcpMs}ms  CLS ${result.cls}  JS ${result.jsKb}KB${score === null ? '' : `  LH ${score}`}${misses.length ? `  (${misses.join('; ')})` : ''}`);
  if (misses.length) failures.push(path);
}
await browser.close();
process.exit(failures.length ? 1 : 0);
