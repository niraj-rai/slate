import type { CDPSession, Page } from '@playwright/test';
import { test, expect, isTouch, openMenu, menuRow } from './fixtures';

/**
 * Shape recognition: a pen stroke held still at its end snaps to the shape it looks like; lifting
 * without holding snaps a clearly drawn shape too, and keeps small marks and plain lines as ink. With the mouse everywhere; with a finger and a pen (and a palm on
 * the screen) through the DevTools protocol, so those run in Chromium.
 */

type Point = [number, number];
type El = { id: string; type: string; x: number; y: number; width: number; height: number; angle: number; startBinding?: { elementId: string } | null; endBinding?: { elementId: string } | null };

const STORE = '/src/store/store.ts';
const ELEMENT = '/src/lib/element.ts';
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Store = { useStore: { getState(): any } };

/** Waiting this long with the pointer still is a hold (the app waits 500 ms). */
const HOLD = 900;

const board = (app: Page) =>
  app.evaluate(async (path) => {
    const s = ((await import(/* @vite-ignore */ path)) as Store).useStore.getState();
    return { elements: s.elements as El[], past: s.past.length as number, shapeRecognition: s.shapeRecognition as boolean };
  }, STORE);
const types = async (app: Page) => (await board(app)).elements.map((e) => e.type);

const useTool = (app: Page, tool: string) =>
  app.evaluate(async ([path, tool]) => ((await import(/* @vite-ignore */ path)) as Store).useStore.getState().setTool(tool), [STORE, tool] as const);

/** Rectangles centred on screen points, to draw arrows between. */
async function seed(app: Page, boxes: { id: string; at: Point }[]) {
  await app.evaluate(
    async ({ boxes, paths }) => {
      const { useStore } = (await import(/* @vite-ignore */ paths[0])) as Store;
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { createElement } = (await import(/* @vite-ignore */ paths[1])) as { createElement: (...a: any[]) => any };
      const s = useStore.getState();
      const { x: vx, y: vy, zoom } = s.viewport;
      s.addElements(
        boxes.map((b: { id: string; at: Point }) => createElement('rectangle', { id: b.id, x: (b.at[0] - vx) / zoom - 50, y: (b.at[1] - vy) / zoom - 40, width: 100, height: 80 })),
        false,
      );
    },
    { boxes, paths: [STORE, ELEMENT] },
  );
  await expect(app.locator('.welcome')).toHaveCount(0);
}

/** Pointer positions every few pixels along the corners, with a little hand wobble. */
function along(corners: Point[], step = 7): Point[] {
  const out: Point[] = [corners[0]];
  for (let i = 1; i < corners.length; i++) {
    const [a, b] = [corners[i - 1], corners[i]];
    const n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / step));
    for (let k = 1; k <= n; k++) {
      const w = k < n ? Math.sin(k * 1.7 + i) * 1.5 : 0;
      out.push([Math.round(a[0] + ((b[0] - a[0]) * k) / n + w), Math.round(a[1] + ((b[1] - a[1]) * k) / n - w)]);
    }
  }
  return out;
}

function middle(app: Page): Point {
  const { width, height } = app.viewportSize()!;
  return [Math.round(width / 2), Math.round(height / 2)];
}

/** A rectangle round the middle of the screen, overshooting a little where it closes. */
function rectangleStroke(app: Page): Point[] {
  const [cx, cy] = middle(app);
  const w = Math.min(220, app.viewportSize()!.width * 0.5);
  const h = 120;
  const [l, t, r, b] = [cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2];
  return along([[l, t], [r, t], [r, b], [l, b], [l, t], [l + 20, t + 1]]);
}

/** Draws with the mouse; `hold` keeps the button down and still at the end before letting go. */
async function mouseStroke(app: Page, pts: Point[], hold: number) {
  await app.mouse.move(...pts[0]);
  await app.mouse.down();
  for (const p of pts.slice(1)) await app.mouse.move(...p);
  if (hold) await app.waitForTimeout(hold);
  await app.mouse.up();
}

test.describe('with the mouse', () => {
  test('draw and hold snaps a rectangle; Undo brings back the ink', async ({ app }) => {
    await useTool(app, 'freedraw');
    await mouseStroke(app, rectangleStroke(app), HOLD);
    await expect.poll(() => types(app)).toEqual(['rectangle']);
    const [rect] = (await board(app)).elements;
    expect(rect.angle).toBe(0);
    expect(rect.width).toBeGreaterThan(150);
    // the Draw tool stays, ready for the next stroke
    expect(await app.evaluate(async (p) => ((await import(/* @vite-ignore */ p)) as Store).useStore.getState().tool, STORE)).toBe('freedraw');

    await app.keyboard.press('ControlOrMeta+z');
    await expect.poll(() => types(app)).toEqual(['freedraw']);
    await app.keyboard.press('ControlOrMeta+z');
    await expect.poll(() => types(app)).toEqual([]);
    await app.keyboard.press('ControlOrMeta+Shift+z');
    await app.keyboard.press('ControlOrMeta+Shift+z');
    await expect.poll(() => types(app)).toEqual(['rectangle']);
  });

  test('letting go without holding snaps a clear shape too', async ({ app }) => {
    await useTool(app, 'freedraw');
    await mouseStroke(app, rectangleStroke(app), 0);
    await expect.poll(() => types(app)).toEqual(['rectangle']);
    // one Undo brings the ink back
    await app.keyboard.press('ControlOrMeta+z');
    await expect.poll(() => types(app)).toEqual(['freedraw']);
  });

  test('letting go keeps small marks and plain lines as ink; holding still snaps the line', async ({ app }) => {
    await useTool(app, 'freedraw');
    const [cx, cy] = middle(app);
    // a little circle, the size of a handwritten "o"
    const o = Array.from({ length: 25 }, (_, i) => {
      const a = (i / 22) * Math.PI * 2;
      return [Math.round(cx - 120 + Math.cos(a) * 9), Math.round(cy - 60 + Math.sin(a) * 9)] as Point;
    });
    await mouseStroke(app, o, 0);
    await mouseStroke(app, along([[cx - 80, cy + 40], [cx + 80, cy + 42]]), 0);
    await app.waitForTimeout(HOLD);
    expect(await types(app)).toEqual(['freedraw', 'freedraw']);
    await mouseStroke(app, along([[cx - 80, cy + 90], [cx + 80, cy + 92]]), HOLD);
    await expect.poll(() => types(app)).toEqual(['freedraw', 'freedraw', 'line']);
  });

  test('a scribble held still stays ink', async ({ app }) => {
    await useTool(app, 'freedraw');
    const [cx, cy] = middle(app);
    await mouseStroke(app, along([[cx - 80, cy - 60], [cx + 60, cy - 30], [cx - 70, cy], [cx + 80, cy + 30], [cx - 60, cy + 60], [cx + 40, cy + 70]]), HOLD);
    expect(await types(app)).toEqual(['freedraw']);
  });

  test('an arrow drawn from one shape to another connects them', async ({ app }) => {
    const [cx, cy] = middle(app);
    const span = Math.min(160, app.viewportSize()!.width * 0.32);
    await seed(app, [
      { id: 'a', at: [cx - span, cy] },
      { id: 'b', at: [cx + span, cy] },
    ]);
    await useTool(app, 'freedraw');
    // shaft, one barb, back to the tip, the other barb
    await mouseStroke(app, along([[cx - span, cy], [cx + span, cy], [cx + span - 28, cy - 22], [cx + span, cy], [cx + span - 28, cy + 22]], 6), HOLD);
    await expect.poll(async () => (await board(app)).elements.map((e) => e.type)).toEqual(['rectangle', 'rectangle', 'arrow']);
    const arrow = (await board(app)).elements[2];
    expect(arrow.startBinding?.elementId).toBe('a');
    expect(arrow.endBinding?.elementId).toBe('b');
  });

  test('the snap shows briefly, and holds still with reduced motion', async ({ app }) => {
    await app.emulateMedia({ reducedMotion: 'reduce' });
    await useTool(app, 'freedraw');
    const pts = rectangleStroke(app);
    await app.mouse.move(...pts[0]);
    await app.mouse.down();
    for (const p of pts.slice(1)) await app.mouse.move(...p);
    // still holding: the highlight is up, without animation
    await expect(app.getByTestId('snap-fx')).toHaveCount(1);
    expect(await app.locator('.snap-glow').evaluate((el) => getComputedStyle(el).animationName)).toBe('none');
    await expect(app.locator('.snap-ink')).toBeHidden();
    await app.mouse.up();
    await expect(app.getByTestId('snap-fx')).toHaveCount(0);
    expect(await types(app)).toEqual(['rectangle']);
  });
});

test.describe('the switch', () => {
  test('lives in the Draw tool’s options, turns it off, and is remembered', async ({ app }) => {
    test.skip(await isTouch(app), 'the style panel opens as a sheet on touch screens');
    await useTool(app, 'freedraw');
    const toggle = app.getByRole('checkbox', { name: 'Shape recognition' });
    await expect(toggle).toBeChecked();
    await toggle.click();
    await expect(toggle).not.toBeChecked();
    expect((await board(app)).shapeRecognition).toBe(false);

    await mouseStroke(app, rectangleStroke(app), HOLD);
    expect(await types(app)).toEqual(['freedraw']);

    // a moment for the preference to be saved, then it's still off after a reload
    await app.waitForTimeout(300);
    await app.reload();
    await expect(app.locator('.toolbar')).toBeVisible();
    await useTool(app, 'freedraw');
    await expect(app.getByRole('checkbox', { name: 'Shape recognition' })).not.toBeChecked();
  });

  test('is in the main menu too, where touch screens reach it', async ({ app }) => {
    await openMenu(app);
    await menuRow(app, 'View').click();
    await app.locator('.menu-item', { hasText: 'Turn off shape recognition' }).first().click();
    await expect(app.getByText('Shape recognition off')).toBeVisible();
    expect((await board(app)).shapeRecognition).toBe(false);
    await openMenu(app);
    await menuRow(app, 'View').click();
    await expect(app.locator('.menu-item', { hasText: 'Turn on shape recognition' })).toHaveCount(1);
  });

  test('has a switch in the bar at the bottom', async ({ app }) => {
    const toggle = app.getByTestId('shape-recognition-toggle');
    await expect(toggle).toBeVisible();
    await expect(toggle).toHaveAttribute('aria-pressed', 'true');
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-pressed', 'false');
    expect((await board(app)).shapeRecognition).toBe(false);
    // off: a clear rectangle stays ink
    await useTool(app, 'freedraw');
    await mouseStroke(app, rectangleStroke(app), 0);
    await app.waitForTimeout(HOLD);
    expect(await types(app)).toEqual(['freedraw']);
    await toggle.click();
    expect((await board(app)).shapeRecognition).toBe(true);
  });

  test('is not shown for other tools', async ({ app }) => {
    test.skip(await isTouch(app), 'the style panel opens as a sheet on touch screens');
    await useTool(app, 'rectangle');
    await expect(app.locator('.style-panel')).toBeVisible();
    await expect(app.getByRole('checkbox', { name: 'Shape recognition' })).toHaveCount(0);
  });
});

// ---------- touch and pen through the DevTools protocol ----------

const touch = (c: CDPSession, type: 'touchStart' | 'touchMove' | 'touchEnd', points: { id: number; at: Point }[]) =>
  c.send('Input.dispatchTouchEvent', { type, touchPoints: points.map((p) => ({ id: p.id, x: p.at[0], y: p.at[1] })) });
const pen = (c: CDPSession, type: 'mousePressed' | 'mouseMoved' | 'mouseReleased', at: Point) =>
  c.send('Input.dispatchMouseEvent', {
    type,
    x: at[0],
    y: at[1],
    button: type === 'mouseMoved' ? 'none' : 'left',
    buttons: type === 'mouseReleased' ? 0 : 1,
    clickCount: type === 'mouseMoved' ? 0 : 1,
    pointerType: 'pen',
    force: 0.5,
  });

test.describe('with a finger and a pen', () => {
  test.beforeEach(({ browserName }) => {
    test.skip(browserName !== 'chromium', 'touch and pen input go through the Chromium DevTools protocol');
  });

  test('a circle drawn with a finger and held snaps to a circle', async ({ app }) => {
    await useTool(app, 'freedraw');
    const c = await app.context().newCDPSession(app);
    const [cx, cy] = middle(app);
    const r = Math.min(90, app.viewportSize()!.width * 0.2);
    const pts = Array.from({ length: 49 }, (_, i) => {
      const a = -Math.PI / 2 + (i / 44) * Math.PI * 2;
      return [Math.round(cx + Math.cos(a) * r), Math.round(cy + Math.sin(a) * r * 0.95)] as Point;
    });
    await touch(c, 'touchStart', [{ id: 1, at: pts[0] }]);
    for (const p of pts.slice(1)) await touch(c, 'touchMove', [{ id: 1, at: p }]);
    await app.waitForTimeout(HOLD);
    await touch(c, 'touchEnd', []);
    await expect.poll(() => types(app)).toEqual(['ellipse']);
    const [circle] = (await board(app)).elements;
    expect(circle.width).toBeCloseTo(circle.height, 0);
  });

  test('a finger lifted without holding snaps a clear shape', async ({ app }) => {
    await useTool(app, 'freedraw');
    const c = await app.context().newCDPSession(app);
    const pts = rectangleStroke(app);
    await touch(c, 'touchStart', [{ id: 1, at: pts[0] }]);
    for (const p of pts.slice(1)) await touch(c, 'touchMove', [{ id: 1, at: p }]);
    await touch(c, 'touchEnd', []);
    await expect.poll(() => types(app)).toEqual(['rectangle']);
  });

  test('a pen draws a triangle with a palm resting on the screen, and holds to snap it', async ({ app }) => {
    await useTool(app, 'freedraw');
    const c = await app.context().newCDPSession(app);
    const [cx, cy] = middle(app);
    const s = Math.min(100, app.viewportSize()!.width * 0.22);
    const palm: Point = [cx + s * 1.6, cy + s * 1.4];
    // the palm lands first, then the pen
    await touch(c, 'touchStart', [{ id: 9, at: palm }]);
    const pts = along([[cx, cy - s], [cx + s, cy + s * 0.7], [cx - s, cy + s * 0.7], [cx, cy - s]], 6);
    await pen(c, 'mousePressed', pts[0]);
    for (const p of pts.slice(1)) {
      await pen(c, 'mouseMoved', p);
    }
    // the palm shifts a little while the pen holds still: it doesn't count as moving
    await touch(c, 'touchMove', [{ id: 9, at: [palm[0] + 12, palm[1] + 5] }]);
    await app.waitForTimeout(HOLD);
    await pen(c, 'mouseReleased', pts[pts.length - 1]);
    await touch(c, 'touchEnd', []);
    await expect.poll(() => types(app)).toEqual(['triangle']);
    expect((await board(app)).elements[0].angle).toBe(0);
  });
});
