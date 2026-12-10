import { test as base } from '@playwright/test';
import { expect, menuRow, openMenu, savedBoards } from './fixtures';

/**
 * Boards saved by versions before IndexedDB (in localStorage) are moved into IndexedDB on the
 * first start, and nothing is lost on the way (src/storage/indexedDb.ts).
 */
base('moves boards saved by older versions into IndexedDB', async ({ page }) => {
  await page.addInitScript(() => {
    if (sessionStorage.getItem('e2e-seeded')) return;
    localStorage.clear();
    localStorage.setItem('slate:profile', JSON.stringify({ name: 'Test', role: 'engineer', useCases: [], avatarColor: '#0f766e', defaultCanvasThemeId: 'classic', createdAt: 0, updatedAt: 0 }));
    localStorage.setItem('slate:tour-done', '1');
    const meta = { id: 'legacy-1', name: 'Legacy board', createdAt: 1, updatedAt: Date.now(), elementCount: 0 };
    localStorage.setItem('slate:boards', JSON.stringify([meta]));
    localStorage.setItem('slate:board:legacy-1', JSON.stringify({ id: 'legacy-1', elements: [], viewport: { x: 0, y: 0, zoom: 1 }, code: '' }));
    sessionStorage.setItem('e2e-seeded', '1');
  });
  await page.goto('/');
  await expect(page.locator('.toolbar')).toBeVisible();

  await expect.poll(async () => (await savedBoards(page)).some((b) => b.includes('Legacy board'))).toBe(true);
  expect(await page.evaluate(() => localStorage.getItem('slate:board:legacy-1'))).toBeNull();
  expect(await page.evaluate(() => localStorage.getItem('slate:boards'))).toBeNull();

  // it is still a board you can open, and it stays after a reload
  await page.reload();
  await expect(page.locator('.toolbar')).toBeVisible();
  await openMenu(page);
  await menuRow(page, 'My boards').click();
  await expect(page.getByText('Legacy board')).toBeVisible();
});
