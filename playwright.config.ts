import { defineConfig, devices } from '@playwright/test';

const PORT = Number(process.env.PORT) || 4173;
const BASE_URL = `http://127.0.0.1:${PORT}`;
const isCI = Boolean(process.env.CI);

export default defineConfig({
  testDir: './tests',

  // Every test is independent (own page, own mock instance), so run them in parallel.
  fullyParallel: true,
  forbidOnly: isCI, // a stray test.only must never silently skip the suite in CI
  retries: isCI ? 1 : 0, // one retry in CI so a flake yields a trace instead of a red build
  workers: isCI ? 2 : undefined,

  timeout: 15_000,
  expect: { timeout: 5_000 },

  reporter: [
    // Console: inline GitHub annotations in CI, readable list locally.
    [isCI ? 'github' : 'list'],
    // Rich HTML report with steps, traces and screenshots -> `npm run report`.
    ['html', { outputFolder: 'playwright-report', open: 'never' }],
    // Machine-readable results for any dashboard / test-management tool.
    ['junit', { outputFile: 'test-results/junit.xml' }],
  ],

  use: {
    baseURL: BASE_URL,
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
  },

  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'firefox', use: { ...devices['Desktop Firefox'] } },
    { name: 'webkit', use: { ...devices['Desktop Safari'] } },
  ],

  // Serves app/dummy-messaging-app.html over http so the relative /api/* calls resolve
  // against a real origin that page.route() can intercept.
  webServer: {
    command: 'node scripts/serve-app.js',
    url: BASE_URL,
    reuseExistingServer: !isCI,
    env: { PORT: String(PORT) },
    stdout: 'ignore',
  },
});
