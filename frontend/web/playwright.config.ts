import { defineConfig, devices } from '@playwright/test';

// ports can be moved (PW_PORT, PW_PREVIEW_PORT) when something else already uses these
const PORT = Number(process.env.PW_PORT) || 5180;
const PREVIEW_PORT = Number(process.env.PW_PREVIEW_PORT) || PORT + 1; // a production build, for the installable app and offline tests

// every test may use the clipboard, as a person's browser allows; without this a copy is refused.
// WebKit has no permission for writing: it never asks
const CLIPBOARD = { permissions: ['clipboard-read', 'clipboard-write'] };
const WEBKIT_CLIPBOARD = { permissions: ['clipboard-read'] };

/**
 * Browser tests in Chrome's engine and in Safari's (WebKit) on a desktop, and on a phone-sized screen.
 * `npm run test:e2e` starts its own servers; `npx playwright install chromium webkit` fetches the browsers.
 * Run one engine with `--project=chromium` or `--project=webkit`.
 */
export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  // tests tagged @server need a signed-in account, which Slate doesn't have
  grepInvert: /@server/,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  // a whole run takes 15–23 minutes in CI: one that hangs fails here and still writes its report
  globalTimeout: process.env.CI ? 40 * 60_000 : undefined,
  // as in Canvas: the first diagram a test draws loads the icon sets, which can outlast the defaults
  timeout: 60_000,
  expect: { timeout: 15_000 },
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    // the service worker only exists in production builds
    { name: 'pwa', testMatch: /pwa\.spec\.ts/, use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 }, baseURL: `http://localhost:${PREVIEW_PORT}` } },
    { name: 'chromium', testIgnore: /pwa\.spec\.ts/, use: { ...CLIPBOARD, ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } } },
    { name: 'webkit', testIgnore: /pwa\.spec\.ts/, use: { ...WEBKIT_CLIPBOARD, ...devices['Desktop Safari'], viewport: { width: 1440, height: 900 } } },
    // the tests' touch steps are written for Chrome's touch emulation, as in Canvas
    { name: 'phone', testIgnore: /pwa\.spec\.ts/, use: { ...CLIPBOARD, ...devices['Desktop Chrome'], viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true, deviceScaleFactor: 3 } },
  ],
  webServer: [
    {
      // no server behind the app: it runs as it does on GitHub Pages, all in the browser
      command: `npx vite --port ${PORT} --strictPort`,
      url: `http://localhost:${PORT}`,
      reuseExistingServer: !process.env.CI,
      timeout: 60_000,
    },
    {
      command: `npx vite build && npx vite preview --port ${PREVIEW_PORT} --strictPort`,
      url: `http://localhost:${PREVIEW_PORT}`,
      reuseExistingServer: !process.env.CI,
      timeout: 180_000,
    },
  ],
});
