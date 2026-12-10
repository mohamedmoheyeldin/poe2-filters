import { defineConfig, devices } from '@playwright/test';

// Accessibility and keyboard checks, run against a local copy of the site (wrangler dev).
// Locally: build the site first (cloud: `node scripts/build-editor.mjs`), then `npm test` here.
const SITE = process.env.SITE ?? 'http://localhost:8788';

export default defineConfig({
  testDir: './tests',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['github'], ['list']] : 'list',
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
    { name: 'phone', use: { ...devices['Pixel 7'] }, testIgnore: /keyboard/ },
  ],
  webServer: {
    command: 'npm --prefix ../cloud run dev:local',
    url: `${SITE}/api/health`,
    reuseExistingServer: true,
    timeout: 120_000,
  },
});
