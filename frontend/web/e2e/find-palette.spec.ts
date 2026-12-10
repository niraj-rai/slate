import { test, expect, openMenu, menuRow, drawRectangle } from './fixtures';
import type { Page } from '@playwright/test';

const SHOTS = process.env.SHOTS; // folder for screenshots while developing
const shot = async (page: Page, name: string) => SHOTS && (await page.screenshot({ path: `${SHOTS}/${test.info().project.name}-${name}.png` }));

/** A board with labelled shapes, an arrow label and a named frame, built from diagram code. */
const BOARD = `group Checkout {
  Cart
  Payments API
}
Orders API
Web App > Orders API: calls api
Orders API > Payments API
`;

async function buildBoard(page: Page) {
  await page.keyboard.press('ControlOrMeta+k');
  const content = page.locator('.code-panel .cm-content');
  await expect(content).toBeVisible();
  await content.click();
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.press('Delete');
  await page.keyboard.insertText(BOARD);
  await page.keyboard.press('ControlOrMeta+Enter');
  await expect(page.locator('.scene text', { hasText: 'Payments API' }).first()).toBeAttached({ timeout: 15_000 });
  await page.locator('.code-panel').locator('[title="Close"], [data-tip="Close"]').click();
  await expect(page.locator('.code-panel')).toHaveCount(0);
  await page.keyboard.press('Escape'); // deselect what was generated
  await expect(page.locator('.quick-toolbar')).toHaveCount(0);
}

const findBar = (page: Page) => page.getByRole('search', { name: 'Find on board' });
const findInput = (page: Page) => findBar(page).getByRole('searchbox');
const count = (page: Page) => findBar(page).locator('.find-count');
const sceneTransform = (page: Page) => page.locator('svg.scene > g').getAttribute('transform');
const currentHit = (page: Page) => page.locator('.find-hit.current');

test.describe('find on canvas', () => {
  test('finds labels, arrow labels and frame names and moves between them', async ({ app }) => {
    await buildBoard(app);
    await app.keyboard.press('ControlOrMeta+f');
    await expect(findInput(app)).toBeFocused();
    await findInput(app).fill('API');
    // Payments API, Orders API and the "calls api" arrow label, ignoring case
    await expect(count(app)).toHaveText('1 of 3');
    await expect(currentHit(app)).toHaveCount(1);
    await expect(app.locator('.find-hit')).toHaveCount(3);
    await shot(app, 'find');

    const first = await currentHit(app).getAttribute('data-id');
    const view = await sceneTransform(app);
    await app.keyboard.press('Enter');
    await expect(count(app)).toHaveText('2 of 3');
    await expect(currentHit(app)).not.toHaveAttribute('data-id', first!);
    // the canvas pans to the next match
    await expect.poll(() => sceneTransform(app)).not.toBe(view);
    await app.keyboard.press('Enter');
    await app.keyboard.press('Enter');
    await expect(count(app)).toHaveText('1 of 3'); // wraps around
    await app.keyboard.press('Shift+Enter');
    await expect(count(app)).toHaveText('3 of 3');
    await findBar(app).getByRole('button', { name: /Previous match/ }).click();
    await expect(count(app)).toHaveText('2 of 3');

    await findInput(app).fill('checkout');
    await expect(count(app)).toHaveText('1 of 1');
    await findInput(app).fill('nothing like this');
    await expect(count(app)).toHaveText('No results');
  });

  test('selects the match when confirmed and closes with Esc', async ({ app }) => {
    await buildBoard(app);
    await app.keyboard.press('ControlOrMeta+f');
    await findInput(app).fill('orders');
    await expect(count(app)).toHaveText('1 of 1');
    await app.keyboard.press('ControlOrMeta+Enter');
    await expect(findBar(app)).toHaveCount(0);
    await expect(app.locator('.quick-toolbar')).toBeVisible();

    await app.keyboard.press('Escape');
    await app.keyboard.press('ControlOrMeta+f');
    await expect(findInput(app)).toHaveValue('orders'); // the last search comes back
    await app.keyboard.press('Escape');
    await expect(findBar(app)).toHaveCount(0);
  });

  test('⌘F puts the cursor back in the box when find is already open', async ({ app }) => {
    await app.keyboard.press('ControlOrMeta+f');
    await findInput(app).fill('api');
    // clicking the board takes focus out of the box but leaves find open
    await app.locator('.canvas-container').click({ position: { x: 24, y: 300 } });
    await expect(findInput(app)).not.toBeFocused();
    await expect(findBar(app)).toBeVisible();
    await app.keyboard.press('ControlOrMeta+f');
    await expect(findInput(app)).toBeFocused();
    // the query is selected, so typing replaces it
    await app.keyboard.type('cart');
    await expect(findInput(app)).toHaveValue('cart');
  });

  test('leaves ⌘F to the code editor while typing there', async ({ app }) => {
    await app.keyboard.press('ControlOrMeta+k');
    const content = app.locator('.code-panel .cm-content');
    await content.click();
    await app.keyboard.press('ControlOrMeta+f');
    await expect(app.locator('.code-panel .cm-search')).toBeVisible();
    await expect(findBar(app)).toHaveCount(0);
  });

  test('opens from the menu and fits the screen', async ({ app }) => {
    await openMenu(app);
    await menuRow(app, 'Find on board').click();
    await expect(findInput(app)).toBeFocused();
    const box = (await findBar(app).boundingBox())!;
    const vp = app.viewportSize()!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(vp.width + 0.5);
    // phones get a full-width sheet
    if (vp.width <= 600) expect(box.width).toBeCloseTo(vp.width, 0);
    await shot(app, 'find-menu');
  });
});

const palette = (page: Page) => page.getByRole('dialog', { name: 'Command palette' });
const combo = (page: Page) => palette(page).getByRole('combobox');
const options = (page: Page) => palette(page).getByRole('option');
const zoomLabel = (page: Page) => page.locator('.zoom-label');

test.describe('command palette', () => {
  test('opens with ⌘⇧P and ⌘/, and closes with Esc', async ({ app }) => {
    await app.keyboard.press('ControlOrMeta+Shift+P');
    await expect(combo(app)).toBeFocused();
    await expect(palette(app).getByRole('listbox')).toBeVisible();
    await expect(combo(app)).toHaveAttribute('aria-controls', (await palette(app).getByRole('listbox').getAttribute('id'))!);
    await app.keyboard.press('Escape');
    await expect(palette(app)).toHaveCount(0);

    await app.keyboard.press('ControlOrMeta+/');
    await expect(combo(app)).toBeFocused();
    await app.keyboard.press('Escape');
    await expect(palette(app)).toHaveCount(0);
  });

  test('fuzzy-searches actions and runs them from the keyboard', async ({ app }) => {
    await expect(zoomLabel(app)).toHaveText('100%');
    await app.keyboard.press('ControlOrMeta+Shift+P');
    await app.keyboard.type('zoom in');
    const first = options(app).first();
    await expect(first).toContainText('Zoom in');
    await expect(first).toHaveAttribute('aria-selected', 'true');
    await expect(combo(app)).toHaveAttribute('aria-activedescendant', (await first.getAttribute('id'))!);
    await expect(first.locator('.kbd-chip')).toHaveCount(1); // shows its shortcut
    await expect(first.locator('svg.palette-icon')).toHaveCount(1);
    await shot(app, 'palette');
    await app.keyboard.press('Enter');
    await expect(palette(app)).toHaveCount(0);
    await expect(zoomLabel(app)).toHaveText('120%');

    // arrows move the active row
    await app.keyboard.press('ControlOrMeta+Shift+P');
    await app.keyboard.type('zoom');
    await app.keyboard.press('ArrowDown');
    const second = options(app).nth(1);
    await expect(second).toHaveAttribute('aria-selected', 'true');
    await expect(combo(app)).toHaveAttribute('aria-activedescendant', (await second.getAttribute('id'))!);
    await app.keyboard.press('ArrowUp');
    await expect(options(app).first()).toHaveAttribute('aria-selected', 'true');
    await app.keyboard.press('Escape');

    // fuzzy letters across words
    await app.keyboard.press('ControlOrMeta+Shift+P');
    await app.keyboard.type('tgdm');
    await expect(options(app).first()).toContainText('Toggle dark mode');
  });

  test('lists recently used actions first, across reloads', async ({ app }) => {
    await app.keyboard.press('ControlOrMeta+Shift+P');
    await app.keyboard.type('toggle grid');
    await app.keyboard.press('Enter');
    await app.reload();
    await expect(app.locator('.toolbar')).toBeVisible();
    await app.keyboard.press('ControlOrMeta+Shift+P');
    await expect(palette(app).locator('.palette-section').first()).toHaveText('Recent');
    await expect(options(app).first()).toContainText('Toggle grid');
  });

  test('greys out actions that need a selection', async ({ app }) => {
    await app.keyboard.press('ControlOrMeta+Shift+P');
    await app.keyboard.type('duplicate');
    const row = options(app).filter({ hasText: 'Duplicate' }).first();
    await expect(row).toHaveAttribute('aria-disabled', 'true');
    await app.keyboard.press('Enter'); // nothing to run
    await expect(palette(app)).toBeVisible();
    await app.keyboard.press('Escape');

    await drawRectangle(app);
    await expect(app.locator('.quick-toolbar')).toBeVisible();
    await app.keyboard.press('ControlOrMeta+Shift+P');
    await app.keyboard.type('duplicate');
    await expect(options(app).first()).toHaveAttribute('aria-disabled', 'false');
    await app.keyboard.press('Enter');
    await expect(palette(app)).toHaveCount(0);
  });

  test('keeps ⌘K for the code panel', async ({ app }) => {
    await app.keyboard.press('ControlOrMeta+k');
    await expect(app.locator('.code-panel')).toBeVisible();
    await expect(palette(app)).toHaveCount(0);
  });

  test('opens from the menu and fits the screen', async ({ app }) => {
    await openMenu(app);
    await menuRow(app, 'Command palette').click();
    await expect(combo(app)).toBeFocused();
    const box = (await palette(app).boundingBox())!;
    const vp = app.viewportSize()!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(vp.width + 0.5);
    if (vp.width <= 600) expect(box.width).toBeCloseTo(vp.width, 0);
    await options(app).filter({ hasText: 'Toggle minimap' }).first().click();
    await expect(palette(app)).toHaveCount(0);
  });
});
