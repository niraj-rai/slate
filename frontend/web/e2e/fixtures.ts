import { test as base, expect, type Page } from '@playwright/test';

/** Signed-in-ish returning user: a saved profile and the tour already seen, so no welcome flow. */
const PROFILE = {
  name: 'Test',
  role: 'engineer',
  useCases: [],
  avatarColor: '#0f766e',
  defaultCanvasThemeId: 'classic',
  createdAt: 0,
  updatedAt: 0,
};

export const test = base.extend<{ app: Page }>({
  app: async ({ page }, provide) => {
    await page.addInitScript((profile) => {
      if (sessionStorage.getItem('e2e-seeded')) return; // keep what the test changed across reloads
      localStorage.clear();
      localStorage.setItem('slate:profile', JSON.stringify(profile));
      localStorage.setItem('slate:tour-done', '1');
      sessionStorage.setItem('e2e-seeded', '1');
    }, PROFILE);
    await page.goto('/');
    await appReady(page);
    await provide(page);
  },
});

export { expect };

/**
 * Waits until the board can be used. A page counts as loaded while the app still shows its loading
 * screen: keys pressed then are heard, but there is no canvas yet for the mouse to draw on.
 */
export async function appReady(page: Page) {
  await expect(page.locator('.canvas-container')).toBeVisible();
  await expect(page.locator('.toolbar')).toBeVisible();
}

/** Reloads the page and waits until the board can be used again. */
export async function reloadApp(page: Page) {
  await page.reload();
  await appReady(page);
}

/**
 * Copies the selection with the keyboard and waits until it is on the clipboard: the app writes it
 * there asynchronously, so a paste pressed straight away could get what was there before.
 */
export async function copySelected(page: Page) {
  const before = `nothing copied yet ${Math.random()}`;
  await page.evaluate((text) => navigator.clipboard.writeText(text), before);
  await page.keyboard.press('ControlOrMeta+c');
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText()), { message: 'the selection was copied' }).not.toBe(before);
}

/** What the assistant is called: in full, and where there is little room (src/brand/index.ts). */
export const ASSISTANT = 'Assist';
export const ASSISTANT_SHORT = 'Assist';

/** True for the touch projects (tablet and phone). */
export const isTouch = (page: Page) => page.evaluate(() => matchMedia('(pointer: coarse)').matches);

/** Opens the main menu. */
export async function openMenu(page: Page) {
  await page.locator('.main-menu > button').click();
  await expect(page.locator('.main-dropdown')).toBeVisible();
}

/** Picks a top-level entry or group in the main menu by its label. */
export function menuRow(page: Page, label: string) {
  return page.locator('.main-dropdown .menu-item').filter({ hasText: new RegExp(`^${label}`) }).first();
}

/** Draws a rectangle by dragging on empty canvas, and waits until it is on the board. */
export async function drawRectangle(page: Page) {
  await appReady(page);
  const shapes = page.locator('.scene [data-id]');
  const before = await shapes.count();
  await page.keyboard.press('r');
  const vp = page.viewportSize()!;
  const x = vp.width / 2 - 60;
  const y = vp.height / 2 - 40;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 60, y + 40, { steps: 4 });
  await page.mouse.move(x + 120, y + 80, { steps: 4 });
  await page.mouse.up();
  await expect(shapes).toHaveCount(before + 1);
}

/**
 * The boards this browser has saved, read straight from IndexedDB (src/storage/indexedDb.ts),
 * each as its JSON text, so a test can check what was really stored.
 */
export const savedBoards = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<string[]>((resolve, reject) => {
        const open = indexedDB.open('slate');
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const db = open.result;
          if (!db.objectStoreNames.contains('boards')) return resolve([]);
          const all = db.transaction('boards').objectStore('boards').getAll();
          all.onsuccess = () => resolve(all.result.map((r: unknown) => JSON.stringify(r)));
          all.onerror = () => reject(all.error);
        };
      }),
  );
