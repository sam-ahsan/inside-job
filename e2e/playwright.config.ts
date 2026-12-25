import { defineConfig, devices } from '@playwright/test';

const PORT = Number(process.env.E2E_PORT ?? 8798);

export default defineConfig({
  testDir: './tests',
  timeout: 60_000,
  // Every test makes its own room, so they can run side by side.
  fullyParallel: true,
  workers: 2,
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    ...devices['Desktop Chrome'],
    baseURL: `http://127.0.0.1:${PORT}`,
    trace: 'retain-on-failure',
    actionTimeout: 5_000,
  },
  webServer: {
    command: `pnpm build && pnpm --filter @inside-job/server exec wrangler dev --port ${PORT} --var TIMER_SCALE:0.1`,
    url: `http://127.0.0.1:${PORT}/api/health`,
    reuseExistingServer: false,
    timeout: 120_000,
    cwd: '..',
  },
});
