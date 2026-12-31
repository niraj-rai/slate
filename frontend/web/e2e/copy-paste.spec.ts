import type { Page } from '@playwright/test';
import { test, expect, drawRectangle } from './fixtures';

/**
 * Copying shapes where the browser refuses the clipboard API: the copy still reaches the clipboard,
 * so a paste gets the shapes and not what was copied before them.
 */

const shapes = (page: Page) => page.locator('.scene [data-id]');

/** Something copied earlier, elsewhere; then the browser stops allowing the clipboard API. */
async function olderCopyThenRefuse(page: Page) {
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.evaluate(() => navigator.clipboard.writeText('copied earlier'));
  await page.context().clearPermissions();
  expect(await page.evaluate(() => navigator.clipboard.writeText('x').then(() => 'allowed', () => 'refused'))).toBe('refused');
}

async function cutFromMenu(page: Page) {
  const box = (await shapes(page).boundingBox())!;
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2, { button: 'right' });
  await page.getByRole('menuitem', { name: /^Cut/ }).click();
}

test.beforeEach(({ browserName }) => {
  test.skip(browserName !== 'chromium', 'clipboard permissions are Chromium-only');
});

test('copy and paste with the keyboard', async ({ app }) => {
  await olderCopyThenRefuse(app);
  await drawRectangle(app);
  await expect(shapes(app)).toHaveCount(1);
  await app.keyboard.press('ControlOrMeta+c');
  await app.keyboard.press('ControlOrMeta+v');
  await expect(shapes(app)).toHaveCount(2);
  await expect(app.locator('.canvas-container')).not.toContainText('copied earlier');
});

test('cut and paste with the keyboard', async ({ app }) => {
  await olderCopyThenRefuse(app);
  await drawRectangle(app);
  await expect(shapes(app)).toHaveCount(1);
  await app.keyboard.press('ControlOrMeta+x');
  await expect(shapes(app)).toHaveCount(0);
  await app.keyboard.press('ControlOrMeta+v');
  await expect(shapes(app)).toHaveCount(1);
  await expect(app.locator('.canvas-container')).not.toContainText('copied earlier');
});

test('cut from the menu, then paste with the keyboard', async ({ app }) => {
  await olderCopyThenRefuse(app);
  await drawRectangle(app);
  await expect(shapes(app)).toHaveCount(1);
  await cutFromMenu(app);
  await expect(shapes(app)).toHaveCount(0);
  await app.keyboard.press('ControlOrMeta+v');
  await expect(shapes(app)).toHaveCount(1);
  await expect(app.locator('.canvas-container')).not.toContainText('copied earlier');
});

test('when nothing can be copied it says so, and a cut removes nothing', async ({ app }) => {
  await olderCopyThenRefuse(app);
  await app.evaluate(() => (document.execCommand = () => false));
  await drawRectangle(app);
  await expect(shapes(app)).toHaveCount(1);
  await cutFromMenu(app);
  await expect(app.getByText('Clipboard not available in this browser')).toBeVisible();
  await expect(shapes(app)).toHaveCount(1);
});
