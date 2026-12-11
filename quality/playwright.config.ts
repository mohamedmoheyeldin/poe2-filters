import { defineConfig, devices } from '@playwright/test';

// Accessibility, keyboard and end-to-end (UI and API) tests, run against a local copy of the site (wrangler dev).
// Locally: build the site first (cloud: `node scripts/build-editor.mjs`), then `npm test` here.
const SITE = process.env.SITE ?? 'http://localhost:8788';

export default defineConfig({
  testDir: './tests',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  // On GitHub: notes on the changed lines, the log, a short table on the run's summary page
  // (summary-reporter.ts) and the full HTML report, kept as a file of the run.
  reporter: process.env.CI
    ? [['github'], ['list'], ['./summary-reporter.ts'], ['html', { open: 'never', outputFolder: 'playwright-report' }], ['json', { outputFile: 'totals.json' }]]
    : 'list',
  timeout: 60_000,
  use: {
    baseURL: SITE,
    // The site's CSP blocks injected scripts, which is how axe gets into the page.
    bypassCSP: true,
    trace: 'off',
    launchOptions: process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {},
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 } } },
    // The API tests use no screen: once is enough.
    { name: 'phone', use: { ...devices['Pixel 7'] }, testIgnore: /keyboard|api\.spec/ },
  ],
  webServer: {
    command: 'npm --prefix ../cloud run dev:local',
    url: `${SITE}/api/health`,
    reuseExistingServer: true,
    timeout: 120_000,
  },
});
