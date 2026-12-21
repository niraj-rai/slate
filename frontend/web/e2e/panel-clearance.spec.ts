import { test, expect, drawRectangle } from './fixtures';
import type { Page } from '@playwright/test';

/**
 * Selecting something the style panel would cover nudges the board so the selection sits beside the
 * panel (desktop) or above the sheet (phones and tablets), instead of under it.
 */

const STORE = '/src/store/store.ts';
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Store = { useStore: { getState(): any } };

const viewport = (app: Page) =>
  app.evaluate(async (path) => ({ ...((await import(/* @vite-ignore */ path)) as Store).useStore.getState().viewport }) as { x: number; y: number; zoom: number }, STORE);

/** Draws a rectangle, lets go of it, and pans the board so its top-left corner sits at (sx, sy) on screen. */
async function rectangleAt(app: Page, sx: number, sy: number) {
  await drawRectangle(app);
  await app.keyboard.press('Escape');
  await expect(app.locator('.quick-toolbar')).toHaveCount(0);
  await app.evaluate(
    async ([path, sx, sy]) => {
      const s = ((await import(/* @vite-ignore */ path)) as Store).useStore.getState();
      const el = s.elements[0];
      s.setViewport({ zoom: 1, x: sx - el.x, y: sy - el.y });
    },
    [STORE, sx, sy] as const,
  );
  // wait for the board to draw it there: a click aimed at the old spot (read before the redraw) selects nothing
  await expect.poll(async () => {
    const b = await app.locator('.scene [data-id]').first().boundingBox();
    return !!b && Math.abs(b.x - sx) < 4 && Math.abs(b.y - sy) < 4;
  }).toBe(true);
}

const shape = (app: Page) => app.locator('.scene [data-id]').first();
const box = async (app: Page, sel: string) => (await app.locator(sel).first().boundingBox())!;
const compact = (app: Page) => app.evaluate(() => matchMedia('(max-width: 900px), (pointer: coarse)').matches);

/** Clicks the middle of the visible part of the shape (its right end when the panel covers the rest). */
async function pick(app: Page, atRight = false) {
  const b = (await shape(app).boundingBox())!;
  await app.mouse.click(atRight ? b.x + b.width - 12 : b.x + b.width / 2, b.y + b.height / 2);
}

test.describe('desktop side panel', () => {
  test.beforeEach(async ({ app }) => test.skip(await compact(app), 'the panel is a sheet here'));

  test('a selection under the panel slides out beside it', async ({ app }) => {
    await rectangleAt(app, 60, 300);
    await pick(app, true);
    const panel = app.locator('.style-panel');
    await expect(panel).toBeVisible();
    await expect.poll(async () => (await shape(app).boundingBox())!.x, { timeout: 2000 }).toBeGreaterThanOrEqual((await box(app, '.style-panel')).x + (await box(app, '.style-panel')).width);
    // and stays clear by the margin, without overshooting far
    const s = (await shape(app).boundingBox())!;
    const p = await box(app, '.style-panel');
    expect(s.x - (p.x + p.width)).toBeLessThan(40);
  });

  test('a selection already clear of the panel stays put', async ({ app }) => {
    await rectangleAt(app, 600, 300);
    const before = await viewport(app);
    await pick(app);
    await expect(app.locator('.style-panel')).toBeVisible();
    await app.waitForTimeout(400);
    expect(await viewport(app)).toEqual(before);
  });

  test('dragging a shape under the panel does not move the board', async ({ app }) => {
    await rectangleAt(app, 600, 300);
    const before = await viewport(app);
    const b = (await shape(app).boundingBox())!;
    await app.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
    await app.mouse.down();
    await app.mouse.move(200, 400, { steps: 8 });
    await app.mouse.up();
    await app.waitForTimeout(400);
    expect(await viewport(app)).toEqual(before);
  });

  test('with reduced motion the board jumps instead of gliding', async ({ app }) => {
    await app.emulateMedia({ reducedMotion: 'reduce' });
    await rectangleAt(app, 60, 300);
    const before = await viewport(app);
    await pick(app, true);
    // no frames in between: the very next read is already the end
    await expect.poll(async () => (await viewport(app)).x, { timeout: 500 }).not.toBe(before.x);
    const first = (await viewport(app)).x;
    await app.waitForTimeout(300);
    expect((await viewport(app)).x).toBe(first);
  });
});

test.describe('bottom sheet on phones and tablets', () => {
  test.beforeEach(async ({ app }) => test.skip(!(await compact(app)), 'the panel is beside the board here'));

  test('opening the sheet over the selection lifts the board above it', async ({ app }) => {
    const vp = app.viewportSize()!;
    // the shape near the foot of the screen, where the sheet opens
    await rectangleAt(app, vp.width / 2 - 60, vp.height - 230);
    await pick(app);
    await expect(app.locator('.quick-toolbar')).toBeVisible();
    // selecting alone doesn't move the board: the sheet isn't open yet
    const before = await viewport(app);
    await app.waitForTimeout(300);
    expect(await viewport(app)).toEqual(before);
    await app.locator('.quick-toolbar button[title="Style"], .quick-toolbar button[aria-label="Style"]').first().click();
    const sheet = app.locator('.style-panel.sheet');
    await expect(sheet).toBeVisible();
    await expect.poll(async () => { const s = (await shape(app).boundingBox())!; return s.y + s.height; }, { timeout: 2000 }).toBeLessThanOrEqual((await box(app, '.style-panel.sheet')).y);
    // straight up: the shape keeps its place across
    expect((await viewport(app)).x).toBe(before.x);
  });
});
