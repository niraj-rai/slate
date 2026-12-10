import { test, expect, openMenu, menuRow, drawRectangle, savedBoards } from './fixtures';
import type { Page } from '@playwright/test';
import { readFileSync, writeFileSync } from 'node:fs';

// runs against a production build (the `pwa` project), where the service worker exists

/** Waits until the service worker has installed and controls the page. */
async function waitForServiceWorker(page: Page) {
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
  if (!(await page.evaluate(() => !!navigator.serviceWorker.controller))) {
    await page.reload();
    await expect(page.locator('.toolbar')).toBeVisible();
  }
  expect(await page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
}

const boardCount = async (page: Page) => (await savedBoards(page)).length;

test('has an install manifest with app icons', async ({ app, request }) => {
  const href = await app.locator('link[rel="manifest"]').getAttribute('href');
  const manifest = await (await request.get(href!)).json();
  expect(manifest).toMatchObject({ name: 'Slate', display: 'standalone', start_url: '/' });
  // the brand is written with a dot in the tab title and the app's full name; the short name has none
  expect(manifest.short_name).toBe('Slate');
  await expect(app).toHaveTitle('Slate');
  const sizes = manifest.icons.map((i: { sizes: string; purpose: string }) => `${i.sizes} ${i.purpose}`);
  expect(sizes).toEqual(expect.arrayContaining(['192x192 any', '512x512 any', '512x512 maskable']));
  for (const icon of manifest.icons) expect((await request.get(icon.src)).ok(), icon.src).toBe(true);
  expect((await request.get('/icons/apple-touch-icon.png')).ok()).toBe(true);
});

test('downloads the app for offline use, but not every icon', async ({ request }) => {
  const sw = await (await request.get('/sw.js')).text();
  const precache: string[] = JSON.parse(sw.match(/const PRECACHE = (\[[\s\S]*?\]);/)![1]);
  // a first visit fetches each of these: a few hundred at most, not lucide's ~1,500 icons one by one
  expect(precache.length).toBeLessThan(400);
  expect(precache.some((f) => /\/assets\/(a-arrow-down|alarm-clock|airplay)-/.test(f))).toBe(false);
  expect(precache).toEqual(expect.arrayContaining(['/', '/index.html', '/favicon.svg']));
});

test('opens and keeps working offline', async ({ app, context }) => {
  await waitForServiceWorker(app);
  await context.setOffline(true);
  await app.reload();
  await expect(app.locator('.toolbar')).toBeVisible();
  await expect(app.locator('.offline-badge')).toBeVisible();

  // draw, and it's still there after another offline reload
  await drawRectangle(app);
  await expect(app.locator('.quick-toolbar')).toBeVisible();
  await app.keyboard.press('Escape');
  const saved = async () => (await savedBoards(app)).some((b) => b.includes('"rectangle"'));
  await expect.poll(saved).toBe(true);
  await app.reload();
  await expect(app.locator('.toolbar')).toBeVisible();
  expect(await saved()).toBe(true);

  // pieces loaded on demand are cached too
  await openMenu(app);
  await menuRow(app, 'Templates').click();
  await expect(app.locator('.modal.templates')).toBeVisible();
  await expect(app.locator('.modal.templates .tpl-card').first()).toBeVisible();
  await app.keyboard.press('Escape');

  await context.setOffline(false);
  await expect(app.locator('.offline-badge')).toHaveCount(0);
});

test('offers to install when the browser allows it', async ({ app }) => {
  await openMenu(app);
  await expect(menuRow(app, 'Install app')).toHaveCount(0);
  await app.keyboard.press('Escape');
  // stand-in for the browser's install prompt
  await app.evaluate(() => {
    const e = new Event('beforeinstallprompt', { cancelable: true });
    Object.assign(e, { prompt: async () => void ((window as { prompted?: boolean }).prompted = true), userChoice: Promise.resolve({ outcome: 'accepted' }) });
    window.dispatchEvent(e);
  });
  await openMenu(app);
  await menuRow(app, 'Install app').click();
  await expect.poll(() => app.evaluate(() => (window as { prompted?: boolean }).prompted)).toBe(true);
  await openMenu(app);
  await expect(menuRow(app, 'Install app')).toHaveCount(0);
});

test('the New board shortcut opens a fresh board', async ({ app }) => {
  const before = await boardCount(app);
  await app.goto('/?new');
  await expect(app.locator('.toolbar')).toBeVisible();
  await expect.poll(() => boardCount(app)).toBe(before + 1);
  expect(new URL(app.url()).search).toBe('');
});

test('offers a reload when a new version is ready', async ({ app }) => {
  await waitForServiceWorker(app);
  await expect(app.locator('.update-banner')).toHaveCount(0);
  // pretend a new build was deployed: the preview server serves `dist`, so change its service worker
  const file = 'dist/sw.js';
  const original = readFileSync(file, 'utf8');
  writeFileSync(file, `${original}\n// next build ${Date.now()}`);
  try {
    await app.evaluate(() => navigator.serviceWorker.getRegistration().then((r) => r?.update()));
    await expect(app.locator('.update-banner')).toBeVisible();
  } finally {
    writeFileSync(file, original);
  }
  await app.locator('.update-banner').getByRole('button', { name: 'Reload' }).click();
  await app.waitForLoadState('load');
  await expect(app.locator('.toolbar')).toBeVisible();
  await expect(app.locator('.update-banner')).toHaveCount(0);
  expect(await app.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
});
