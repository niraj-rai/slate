import { test, expect, drawRectangle, isTouch, savedBoards } from './fixtures';
import type { Locator, Page } from '@playwright/test';

type Hook = { __xd: { selected(): { id: string; type: string; strokeColor: string } | null } };
const selected = (page: Page) => page.evaluate(() => (window as unknown as Hook).__xd.selected());

const compactScreen = async (page: Page) => page.viewportSize()!.width <= 900 || (await isTouch(page));

/** The style panel: on phones and tablets it opens as a sheet from the selection's toolbar. */
async function openPanel(page: Page): Promise<Locator> {
  const panel = page.locator('.style-panel');
  if (await compactScreen(page)) {
    if (!(await panel.isVisible())) await page.locator('.quick-toolbar').locator('[title="Style"], [data-tip="Style"]').first().click();
  }
  await expect(panel).toBeVisible();
  return panel;
}

async function closePanel(page: Page) {
  if (await compactScreen(page)) {
    const close = page.locator('.style-panel .sheet-head').getByRole('button', { name: 'Close' });
    if (await close.isVisible()) await close.click();
  }
}

/** Paths of an element that draw a line (any stroke other than none). */
const strokes = (page: Page, id: string) => page.locator(`.scene [data-id="${id}"] path:not([stroke="none"])`);

test('a shape can have no stroke: drawn without an outline, still picked, undone and kept after a reload', async ({ app }) => {
  await drawRectangle(app);
  const el = (await selected(app))!;
  expect(el.type).toBe('rectangle');
  await expect(strokes(app, el.id)).not.toHaveCount(0);

  const panel = await openPanel(app);
  const stroke = panel.getByRole('group', { name: /^Stroke$/ });
  const none = stroke.getByRole('button', { name: 'No stroke' });
  // first in the row, drawn as the checkerboard, with a tooltip
  await expect(stroke.locator('.swatch').first()).toHaveAttribute('aria-label', 'No stroke');
  await expect(none).toHaveClass(/transparent/);
  await expect(none).toHaveAttribute('title', 'No stroke');
  await none.click();
  await expect(none).toHaveAttribute('aria-pressed', 'true');
  expect((await selected(app))!.strokeColor).toBe('transparent');
  await expect(strokes(app, el.id)).toHaveCount(0);

  // stroke width and style do nothing now: dimmed, and say why; sloppiness still shapes a sketchy fill
  await expect(panel.getByRole('group', { name: /^Stroke width/ })).toHaveAttribute('aria-disabled', 'true');
  await expect(panel.getByRole('group', { name: /^Stroke style/ })).toHaveAttribute('aria-disabled', 'true');
  await expect(panel.getByRole('group', { name: /^Stroke width/ }).getByRole('button').first()).toBeDisabled();
  await expect(panel.getByRole('group', { name: /^Sloppiness/ })).not.toHaveAttribute('aria-disabled', 'true');

  // with no stroke and no fill, a click inside its bounds still picks it
  // (aim at where the shape is drawn: the board may have moved to keep it clear of the panel)
  await closePanel(app);
  await app.locator('.canvas-container').focus();
  await app.keyboard.press('Escape');
  await expect.poll(() => selected(app)).toBeNull();
  const box = (await app.locator(`.scene [data-id="${el.id}"]`).boundingBox())!;
  await app.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await expect.poll(async () => (await selected(app))?.id).toBe(el.id);

  // undo brings the outline back, redo takes it away again
  await app.keyboard.press('ControlOrMeta+z');
  await expect(strokes(app, el.id)).not.toHaveCount(0);
  await app.keyboard.press('ControlOrMeta+Shift+z');
  await expect(strokes(app, el.id)).toHaveCount(0);

  // saved, and still borderless after a reload
  await expect.poll(async () => (await savedBoards(app)).some((b) => b.includes('"strokeColor":"transparent"'))).toBe(true);
  await app.reload();
  await expect(app.locator(`.scene [data-id="${el.id}"]`)).toBeAttached();
  await expect(strokes(app, el.id)).toHaveCount(0);
});

test('lines keep their stroke: no "No stroke" swatch for an arrow', async ({ app }) => {
  await app.locator('.canvas-container').focus();
  await app.keyboard.press('a');
  const vp = app.viewportSize()!;
  const [x, y] = [vp.width / 2 - 80, vp.height / 2];
  await app.mouse.move(x, y);
  await app.mouse.down();
  await app.mouse.move(x + 80, y + 10, { steps: 4 });
  await app.mouse.move(x + 160, y + 20, { steps: 4 });
  await app.mouse.up();
  await expect.poll(async () => (await selected(app))?.type).toBe('arrow');
  const panel = await openPanel(app);
  const stroke = panel.getByRole('group', { name: /^Stroke$/ });
  await expect(stroke.locator('.swatch').first()).toBeVisible();
  await expect(stroke.getByRole('button', { name: 'No stroke' })).toHaveCount(0);
});

test('a shape\'s Stroke and Background rows hold 10 swatches each, in the same columns', async ({ app }) => {
  await drawRectangle(app);
  const panel = await openPanel(app);
  const xs = async (name: RegExp) => {
    const swatches = panel.getByRole('group', { name }).locator('.swatch');
    await expect(swatches).toHaveCount(10);
    const xs = await Promise.all((await swatches.all()).map(async (s) => (await s.boundingBox())!.x));
    // from the row's own start: on a tablet's sheet Stroke and Background sit side by side, not stacked
    return xs.map((x) => Math.round(x - xs[0]));
  };
  expect(await xs(/^Background$/)).toEqual(await xs(/^Stroke$/));
});
