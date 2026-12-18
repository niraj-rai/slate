import { test, expect, isTouch, openMenu, menuRow, drawRectangle } from './fixtures';
import type { Page } from '@playwright/test';

// the app moves `title` to `data-tip` once a tooltip has shown, so match either
const byTip = (page: Page, label: string) => page.locator(`[title="${label}"], [data-tip="${label}"]`).first();
const dialog = (page: Page) => page.locator('.modal-backdrop .modal');

/** The element lies fully inside the window. */
async function expectOnScreen(page: Page, selector: string) {
  const box = await page.locator(selector).first().boundingBox();
  const vp = page.viewportSize()!;
  expect(box, `${selector} is rendered`).not.toBeNull();
  expect(box!.x).toBeGreaterThanOrEqual(0);
  expect(box!.y).toBeGreaterThanOrEqual(0);
  expect(box!.x + box!.width).toBeLessThanOrEqual(vp.width + 0.5);
  expect(box!.y + box!.height).toBeLessThanOrEqual(vp.height + 0.5);
}

test.describe('page', () => {
  test('has no horizontal scroll and keeps the bars on screen', async ({ app }) => {
    const overflow = await app.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
    await expectOnScreen(app, '.toolbar');
    await expectOnScreen(app, '.bottom-left');
    await expectOnScreen(app, '.top-right');
  });
});

test.describe('dialogs', () => {
  const openers: [string, (p: Page) => Promise<void>][] = [
    ['My boards', (p) => menuRow(p, 'My boards').click()],
    ['Templates', (p) => menuRow(p, 'Templates').click()],
    ['Export image', (p) => menuRow(p, 'Export image').click()],
    ['Share', (p) => menuRow(p, 'Share').click()],
  ];

  for (const [name, open] of openers) {
    test(`${name} closes with Esc`, async ({ app }) => {
      await openMenu(app);
      await open(app);
      await expect(dialog(app)).toBeVisible();
      await expectOnScreen(app, '.modal-backdrop .modal');
      // focus a field inside when there is one: Esc must still close the dialog
      const field = dialog(app).locator('input[type="text"], input:not([type]), textarea').first();
      if (await field.count()) await field.focus();
      await app.keyboard.press('Escape');
      await expect(app.locator('.modal-backdrop')).toHaveCount(0);
    });
  }

  test('shows the Esc shortcut beside the close button with a mouse, not on touch', async ({ app }) => {
    await openMenu(app);
    await menuRow(app, 'My boards').click();
    const hint = dialog(app).locator('.esc-hint');
    if (await isTouch(app)) await expect(hint).toBeHidden();
    else await expect(hint).toBeVisible();
    await expect(dialog(app).getByRole('button', { name: 'Close (Esc)' })).toBeVisible();
  });

  test('Esc closes only the top dialog and keeps board renaming', async ({ app }) => {
    await openMenu(app);
    await menuRow(app, 'My boards').click();
    await expect(dialog(app)).toBeVisible();
    const rename = dialog(app).locator('[title="Rename"], [data-tip="Rename"]').first();
    await rename.click();
    const input = app.locator('.board-rename');
    await expect(input).toBeFocused();
    await app.keyboard.press('Escape');
    await expect(input).toHaveCount(0); // rename cancelled…
    await expect(dialog(app)).toBeVisible(); // …dialog still open
    await app.keyboard.press('Escape');
    await expect(app.locator('.modal-backdrop')).toHaveCount(0);
  });

  test('asks before deleting a board over its picture, without changing the card’s size', async ({ app }) => {
    await openMenu(app);
    await menuRow(app, 'My boards').click();
    // a second board, so one can go (duplicating opens the copy and closes the dialog)
    await dialog(app).getByRole('button', { name: /^Duplicate / }).first().click();
    await expect(app.locator('.modal-backdrop')).toHaveCount(0);
    await openMenu(app);
    await menuRow(app, 'My boards').click();
    await dialog(app).getByRole('button', { name: 'Cards' }).click();
    const cards = dialog(app).locator('.board-card');
    await expect(cards).toHaveCount(2);
    const card = cards.nth(1);
    const before = (await card.boundingBox())!;

    const del = card.getByRole('button', { name: /^Delete / });
    await del.focus();
    await app.keyboard.press('Enter');
    const ask = card.getByRole('alertdialog');
    await expect(ask).toBeVisible();
    await expect(ask.getByRole('button', { name: 'Cancel' })).toBeFocused();
    // it covers the card down to its buttons, which stay where they were, and the card keeps its size
    const box = (await ask.boundingBox())!;
    const buttons = (await card.locator('.board-actions').boundingBox())!;
    expect(Math.abs(box.y - before.y)).toBeLessThan(2);
    expect(Math.abs(box.y + box.height - buttons.y)).toBeLessThan(2);
    expect(Math.abs((await card.boundingBox())!.height - before.height)).toBeLessThan(1);
    await expect(ask.locator('.board-confirm-name')).toHaveText(/My first board/);
    // and everything in it fits
    expect(await ask.evaluate((el) => el.scrollHeight <= el.clientHeight + 1)).toBe(true);

    // Esc cancels the question, not the dialog, and focus goes back to the delete button
    await app.keyboard.press('Escape');
    await expect(ask).toHaveCount(0);
    await expect(dialog(app)).toBeVisible();
    await expect(del).toBeFocused();

    await del.click();
    await card.getByRole('alertdialog').getByRole('button', { name: 'Delete' }).click();
    await expect(cards).toHaveCount(1);
  });
});

test.describe('main menu', () => {
  test('keeps file actions at the top level', async ({ app }) => {
    await openMenu(app);
    for (const label of ['My boards', 'New board', 'Open', 'Save', 'Export image', 'Share', 'Import', 'View', 'Help']) {
      await expect(menuRow(app, label)).toBeVisible();
    }
    await expectOnScreen(app, '.main-dropdown');
  });

  test('opens a group as a flyout with a mouse, or in place on touch', async ({ app }) => {
    await openMenu(app);
    const save = menuRow(app, 'Save');
    if (await isTouch(app)) {
      await save.tap();
      await expect(app.locator('.menu-back')).toBeVisible();
      await expect(menuRow(app, 'Save to file')).toBeVisible();
      await expect(app.locator('.submenu')).toHaveCount(0);
      await app.locator('.menu-back').tap();
      await expect(menuRow(app, 'Export image')).toBeVisible();
    } else {
      await save.hover();
      const flyout = app.locator('.dropdown.submenu');
      await expect(flyout).toBeVisible();
      await expect(flyout.getByText('Save to file')).toBeVisible();
      await expect(flyout.getByText('Save to cloud…')).toBeVisible();
      await expectOnScreen(app, '.dropdown.submenu');
      // moving onto a plain row closes the flyout
      await menuRow(app, 'Export image').hover();
      await expect(flyout).toHaveCount(0);
    }
  });

  test('closes with Esc', async ({ app }) => {
    await openMenu(app);
    await app.keyboard.press('Escape');
    await expect(app.locator('.main-dropdown')).toHaveCount(0);
  });
});

test.describe('toolbar', () => {
  test('shows every tool on wide screens and phones, and the rest in a menu on touch tablets', async ({ app }) => {
    const more = app.locator('.toolbar-more > button');
    const vp = app.viewportSize()!;
    if (vp.width <= 600) {
      // phones: every tool is in the bar, which is one row that swipes sideways
      await expect(more).toHaveCount(0);
      await expect(app.locator('.toolbar .tool-btn')).toHaveCount(19); // lock + 16 tools + image + library
      for (const bar of ['.toolbar', '.bottom-left']) {
        const box = (await app.locator(bar).boundingBox())!;
        expect(box.height).toBeLessThan(60); // one row
        expect(box.x).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width).toBeLessThanOrEqual(vp.width);
      }
      const strip = app.locator('.toolbar .bar-strip');
      expect(await strip.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true);
      await expect(strip).toHaveAttribute('data-fade', 'right');
      // a tool off the end: picked by its shortcut, the bar scrolls to it
      await app.keyboard.press('e');
      const eraser = app.locator('[data-tour="tool-eraser"]');
      await expect(eraser).toHaveClass(/active/);
      await expect(eraser).toBeInViewport({ ratio: 1 });
      await expect(strip).toHaveAttribute('data-fade', /left/);
      // Help, at the end of the bottom bar, opens a menu that isn't cut off by the strip
      await app.locator('.bottom-left .help-btn').click();
      await expect(app.locator('.help-menu .dropdown')).toBeVisible();
      await expectOnScreen(app, '.help-menu .dropdown');
      return;
    }
    // touch screens have 44 px tool buttons: a portrait tablet has room for most, not all
    if (vp.width >= 768 && !(await isTouch(app))) {
      await expect(more).toHaveCount(0);
      await expect(app.locator('.toolbar .tool-btn')).toHaveCount(19); // lock + 16 tools + image + library
    } else {
      await more.click();
      await expect(app.locator('.toolbar-more-menu')).toBeVisible();
      await expectOnScreen(app, '.toolbar-more-menu');
      await app.locator('.toolbar-more-menu .menu-item', { hasText: 'Eraser' }).click();
      await expect(app.locator('.toolbar-more-menu')).toHaveCount(0);
      await expect(more).toHaveClass(/active/); // the hidden tool's button shows it's picked
    }
  });

  test('splits tools into groups', async ({ app }) => {
    const dividers = await app.locator('.toolbar .divider').count();
    expect(dividers).toBeGreaterThanOrEqual(3);
  });

  test('picks tools from the keyboard', async ({ app }) => {
    await app.keyboard.press('r');
    await expect(app.locator('[data-tour="tool-rectangle"]')).toHaveClass(/active/);
    await app.keyboard.press('v');
    await expect(app.locator('[data-tour="tool-selection"]')).toHaveClass(/active/);
  });
});

test.describe('bottom bar', () => {
  test('grid and minimap switch on and off', async ({ app }) => {
    test.skip(app.viewportSize()!.width <= 600, 'phones keep these in the menu');
    const grid = app.locator('.view-group button').first();
    const before = await grid.getAttribute('aria-pressed');
    await grid.click();
    await expect(grid).toHaveAttribute('aria-pressed', before === 'true' ? 'false' : 'true');
    await grid.click();
    await expect(grid).toHaveAttribute('aria-pressed', before!);
  });

  test('themes is its own button and opens the themes dialog', async ({ app }) => {
    test.skip(app.viewportSize()!.width <= 600, 'phones keep this in the menu');
    await expect(app.locator('.view-group .theme-btn')).toHaveCount(0);
    await app.locator('.theme-btn').click();
    await expect(dialog(app)).toBeVisible();
    await app.keyboard.press('Escape');
    await expect(app.locator('.modal-backdrop')).toHaveCount(0);
  });
});

test.describe('drawing and styling', () => {
  test('draws a shape and styles it from the right place for the screen', async ({ app }) => {
    await drawRectangle(app);
    await expect(app.locator('.quick-toolbar')).toBeVisible();
    await expectOnScreen(app, '.quick-toolbar');
    const compact = (app.viewportSize()!.width <= 900) || (await isTouch(app));
    if (compact) {
      // phones and tablets: the style panel is a sheet opened from the shape's toolbar
      await expect(app.locator('.style-panel')).toHaveCount(0);
      await byTip(app, 'Style').click();
      await expect(app.locator('.style-panel.sheet')).toBeVisible();
      await expectOnScreen(app, '.style-panel.sheet');
    } else {
      await expect(app.locator('.style-panel')).toBeVisible();
    }
  });

  test('undo removes the shape', async ({ app }) => {
    await drawRectangle(app);
    await expect(app.locator('.quick-toolbar')).toBeVisible();
    const redo = byTip(app, 'Redo (⌘⇧Z)');
    await expect(redo).toBeDisabled();
    await app.keyboard.press('Escape');
    await app.keyboard.press('ControlOrMeta+z');
    await expect(redo).toBeEnabled();
  });
});
