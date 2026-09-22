import { defineConfig, devices } from '@playwright/test';

const baseURL = process.env.E2E_BASE_URL ?? 'http://localhost:3311';
const port = new URL(baseURL).port || '3311';
const workerPort = process.env.E2E_WORKER_PORT ?? '3312';

/**
 * The E2E suite drives the real app against the real Postgres, with the worker
 * running so queued jobs actually finish. AI_MOCK keeps every provider call
 * deterministic and free.
 */
export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: 1,
  timeout: 180_000,
  expect: { timeout: 15_000 },
  reporter: process.env.CI ? 'github' : [['list']],
  globalSetup: './tests/e2e/global-setup.ts',
  use: {
    baseURL,
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: [
    {
      command: 'pnpm build && pnpm start',
      url: `${baseURL}/api/health`,
      reuseExistingServer: !process.env.CI,
      timeout: 420_000,
      stdout: 'pipe',
      stderr: 'pipe',
      env: { AI_MOCK: '1', APP_URL: baseURL, PORT: port, NODE_ENV: 'production' },
    },
    {
      // Queued work (free check, full audit, publishing) needs the worker. It gets
      // its own health port — probing the app's would just find the web server.
      command: 'pnpm worker',
      url: `http://127.0.0.1:${workerPort}/health`,
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
      stdout: 'pipe',
      stderr: 'pipe',
      env: { AI_MOCK: '1', APP_URL: baseURL, WORKER_HEALTH_PORT: workerPort },
    },
  ],
});
