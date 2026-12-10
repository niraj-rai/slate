import { test, expect, openMenu, menuRow } from './fixtures';
import es from '../src/i18n/locales/es';
import ar from '../src/i18n/locales/ar';
import en from '../src/i18n/en';

const pick = (page: import('@playwright/test').Page, code: string) => page.getByTestId('language-select').selectOption(code);

test('switches the interface language from the main menu and remembers it', async ({ app }) => {
  await openMenu(app);
  await expect(app.getByTestId('language-select')).toHaveValue('en');
  await pick(app, 'es');

  await expect(app.locator('html')).toHaveAttribute('lang', 'es');
  // the open menu re-renders in Spanish without closing
  await expect(menuRow(app, es['menu.myBoards']!)).toBeVisible();
  await expect(menuRow(app, es['menu.newBoard']!)).toBeVisible();
  await expect(app.locator('.main-dropdown')).not.toContainText(en['menu.myBoards']);

  // toolbar tooltips and aria-labels follow
  await app.keyboard.press('Escape');
  await expect(app.locator('.main-menu > button')).toHaveAttribute('title', es['menu.menu']!);

  // the choice survives a reload
  await app.reload();
  await expect(app.locator('.toolbar')).toBeVisible();
  await expect(app.locator('html')).toHaveAttribute('lang', 'es');
  await openMenu(app);
  await expect(menuRow(app, es['menu.myBoards']!)).toBeVisible();

  // and back to English
  await pick(app, 'en');
  await expect(menuRow(app, en['menu.myBoards'])).toBeVisible();
});

test('lays the interface out right to left in Arabic', async ({ app }) => {
  const menuX = async () => (await app.locator('.main-menu > button').boundingBox())!.x;
  // on wide screens, narrow the window so the toolbar is squeezed between the side groups
  if (app.viewportSize()!.width >= 900) await app.setViewportSize({ width: 1000, height: 800 });
  const width = app.viewportSize()!.width;
  expect(await menuX()).toBeLessThan(width / 2);

  await openMenu(app);
  await pick(app, 'ar');
  await expect(app.locator('html')).toHaveAttribute('dir', 'rtl');
  await expect(menuRow(app, ar['menu.myBoards']!)).toBeVisible();
  await app.keyboard.press('Escape');

  // the main menu moves to the right-hand side; the canvas itself stays left to right
  expect(await menuX()).toBeGreaterThan(width / 2);
  await expect(app.locator('.canvas-container')).toHaveAttribute('dir', 'ltr');

  // the toolbar stays on screen and, where it shares the top row (wide screens), is laid out
  // again for the swapped sides straight away, without a reload or resize
  const bar = (await app.locator('.toolbar').boundingBox())!;
  expect(bar.x).toBeGreaterThanOrEqual(0);
  expect(bar.x + bar.width).toBeLessThanOrEqual(width);
  if (width >= 900) {
    for (const side of ['.top-left', '.top-right']) {
      const box = (await app.locator(side).boundingBox())!;
      const overlaps = bar.x < box.x + box.width && box.x < bar.x + bar.width && bar.y < box.y + box.height && box.y < bar.y + bar.height;
      expect(overlaps, `toolbar overlaps ${side}`).toBe(false);
    }
  }
});

test('starts in the browser language the first time', async ({ browser }) => {
  const context = await browser.newContext({ locale: 'fr-FR' });
  const page = await context.newPage();
  await page.addInitScript(() => {
    localStorage.setItem('slate:tour-done', '1');
    localStorage.setItem('slate:profile', JSON.stringify({ name: 'Test', role: 'engineer', useCases: [], avatarColor: '#0f766e', defaultCanvasThemeId: 'classic', createdAt: 0, updatedAt: 0 }));
  });
  await page.goto('/');
  await expect(page.locator('.toolbar')).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang', 'fr');
  await context.close();
});
