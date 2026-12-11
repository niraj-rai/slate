import type { CDPSession, Page } from '@playwright/test';
import { test, expect, isTouch } from './fixtures';

/**
 * Touch, pen and mouse on the canvas: two-finger pan and pinch with any tool, pen mode, the context
 * menu (right-click, long press, Shift+F10), adding to the selection with a modifier, and rotation.
 * Touch and pen input goes through the DevTools protocol, so these run in Chromium.
 */

type Point = [number, number];
type El = { id: string; type: string; x: number; y: number; width: number; height: number; angle: number };
type Snapshot = { elements: El[]; selectedIds: string[]; viewport: { x: number; y: number; zoom: number }; penMode: boolean; tool: string; past: number };

// app modules, loaded in the page from the dev server (paths passed in, so TypeScript doesn't resolve them here)
const STORE = '/src/store/store.ts';
const ELEMENT = '/src/lib/element.ts';
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Store = { useStore: { getState(): any } };

/** The board's state, read from the store module the dev server serves. */
const snap = (app: Page) =>
  app.evaluate(async (path) => {
    const { useStore } = (await import(/* @vite-ignore */ path)) as Store;
    const s = useStore.getState();
    return { elements: s.elements, selectedIds: s.selectedIds, viewport: s.viewport, penMode: s.penMode, tool: s.tool, past: s.past.length } as Snapshot;
  }, STORE);

/** Reads one value from the store. */
const read = <T>(app: Page, key: string) =>
  app.evaluate(async ([path, key]) => ((await import(/* @vite-ignore */ path)) as Store).useStore.getState()[key] as T, [STORE, key] as const);

/** Sets values in the store. */
const write = (app: Page, patch: Record<string, unknown>) =>
  app.evaluate(async ([path, patch]) => ((await import(/* @vite-ignore */ path as string)) as Store).useStore.getState().set(patch), [STORE, patch] as const);

/** Puts rectangles on the board (centred on the given screen points) and optionally selects some. */
async function seed(app: Page, boxes: { id: string; at: Point; w?: number; h?: number }[], select: string[] = []) {
  await app.evaluate(
    async ({ boxes, select, paths }) => {
      const { useStore } = (await import(/* @vite-ignore */ paths[0])) as Store;
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { createElement } = (await import(/* @vite-ignore */ paths[1])) as { createElement: (...a: any[]) => any };
      const s = useStore.getState();
      const { x: vx, y: vy, zoom } = s.viewport;
      const els = boxes.map((b: { id: string; at: Point; w?: number; h?: number }) => {
        const w = b.w ?? 100;
        const h = b.h ?? 60;
        return createElement('rectangle', { id: b.id, x: (b.at[0] - vx) / zoom - w / 2, y: (b.at[1] - vy) / zoom - h / 2, width: w, height: h, backgroundColor: '#a5d8ff', fillStyle: 'solid' });
      });
      s.addElements(els, false);
      useStore.getState().set({ selectedIds: select, tool: 'selection' });
    },
    { boxes, select, paths: [STORE, ELEMENT] },
  );
  // the empty-board welcome goes away once there is something on the board
  await expect(app.locator('.welcome')).toHaveCount(0);
}

const setTool = (app: Page, tool: string) =>
  app.evaluate(async ([path, tool]) => ((await import(/* @vite-ignore */ path)) as Store).useStore.getState().setTool(tool), [STORE, tool] as const);

/** World point → screen point. */
const toScreen = (s: Snapshot, p: Point): Point => [p[0] * s.viewport.zoom + s.viewport.x, p[1] * s.viewport.zoom + s.viewport.y];
const centreOf = (e: El): Point => [e.x + e.width / 2, e.y + e.height / 2];
const byId = (s: Snapshot, id: string) => s.elements.find((e) => e.id === id)!;
const deg = (rad: number) => Math.round((((rad * 180) / Math.PI) % 360 + 360) % 360);

/** A clear area in the middle of the canvas, below the top bars and above the bottom ones. */
function middle(app: Page): Point {
  const { width, height } = app.viewportSize()!;
  return [Math.round(width / 2), Math.round(height / 2)];
}

/** The rotate handle's centre on screen. */
async function rotateHandle(app: Page): Promise<Point> {
  const box = (await app.locator('.overlay .rotate-handle circle').boundingBox())!;
  return [box.x + box.width / 2, box.y + box.height / 2];
}

// ---------- touch and pen through the DevTools protocol ----------

async function cdp(app: Page) {
  return app.context().newCDPSession(app);
}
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
const lerp = (a: Point, b: Point, t: number): Point => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

/** Moves one or more fingers in steps from their start to their end points (the other fingers stay put). */
async function moveFingers(c: CDPSession, fingers: { id: number; from: Point; to: Point }[], steps = 6) {
  for (let i = 1; i <= steps; i++) await touch(c, 'touchMove', fingers.map((f) => ({ id: f.id, at: lerp(f.from, f.to, i / steps) })));
}

test.beforeEach(async ({ context, browserName }) => {
  test.skip(browserName !== 'chromium', 'touch and pen input go through the Chromium DevTools protocol');
  await context.grantPermissions(['clipboard-read', 'clipboard-write']).catch(() => {});
});

test.describe('rotation', () => {
  test('a shape gets a rotate handle; dragging it rotates, shows the angle, and Shift snaps to 15°', async ({ app }) => {
    const m = middle(app);
    await seed(app, [{ id: 'a', at: m, w: 120, h: 60 }], ['a']);
    const handle = await rotateHandle(app);
    expect(handle[1]).toBeLessThan(m[1] - 30);

    await app.keyboard.down('Shift');
    await app.mouse.move(handle[0], handle[1]);
    await app.mouse.down();
    // a little over 40° clockwise around the centre, which snaps to 45°
    const r = m[1] - handle[1];
    const target: Point = [m[0] + r * Math.sin((41 * Math.PI) / 180), m[1] - r * Math.cos((41 * Math.PI) / 180)];
    await app.mouse.move(target[0], target[1], { steps: 8 });
    await expect(app.locator('.rotate-readout')).toHaveText('45°');
    await app.mouse.up();
    await app.keyboard.up('Shift');
    await expect(app.locator('.rotate-readout')).toHaveCount(0);

    const s = await snap(app);
    expect(deg(byId(s, 'a').angle)).toBe(45);
    // turned around its own centre
    const c = toScreen(s, centreOf(byId(s, 'a')));
    expect(c[0]).toBeCloseTo(m[0], 0);
    expect(c[1]).toBeCloseTo(m[1], 0);

    // undo puts it straight again, in one step
    await app.keyboard.press('ControlOrMeta+z');
    await expect.poll(async () => deg(byId(await snap(app), 'a').angle)).toBe(0);
    await app.keyboard.press('ControlOrMeta+Shift+z');
    await expect.poll(async () => deg(byId(await snap(app), 'a').angle)).toBe(45);

    // saved with the board
    await app.waitForTimeout(1200);
    await app.reload();
    await expect(app.locator('.toolbar')).toBeVisible();
    await expect.poll(async () => (await snap(app)).elements.find((e) => e.id === 'a')?.angle ?? -1).toBeCloseTo(Math.PI / 4, 3);
  });

  test('several shapes turn together around the centre of the selection', async ({ app }) => {
    const m = middle(app);
    const gap = Math.min(90, app.viewportSize()!.width / 4);
    await seed(app, [{ id: 'l', at: [m[0] - gap, m[1]], w: 60, h: 40 }, { id: 'r', at: [m[0] + gap, m[1]], w: 60, h: 40 }], ['l', 'r']);
    const before = await snap(app);
    const handle = await rotateHandle(app);
    const r = m[1] - handle[1];
    // half a turn, clockwise through the right-hand side
    await app.keyboard.down('Shift');
    await app.mouse.move(handle[0], handle[1]);
    await app.mouse.down();
    for (const a of [45, 90, 135, 180]) {
      const t = (a * Math.PI) / 180;
      await app.mouse.move(m[0] + r * Math.sin(t), m[1] - r * Math.cos(t), { steps: 3 });
    }
    await expect(app.locator('.rotate-readout')).toHaveText('180°');
    await app.mouse.up();
    await app.keyboard.up('Shift');

    const s = await snap(app);
    // the two swapped places, and each is upside down
    const [lx, ly] = centreOf(byId(s, 'l'));
    const [rx0, ry0] = centreOf(byId(before, 'r'));
    expect(lx).toBeCloseTo(rx0, 0);
    expect(ly).toBeCloseTo(ry0, 0);
    expect(deg(byId(s, 'l').angle)).toBe(180);
    expect(deg(byId(s, 'r').angle)).toBe(180);
  });

  test('a finger can grab the rotate handle', async ({ app }) => {
    test.skip(!(await isTouch(app)), 'touch screens only');
    const m = middle(app);
    await seed(app, [{ id: 'a', at: m, w: 120, h: 60 }], ['a']);
    const handle = await rotateHandle(app);
    const c = await cdp(app);
    // a finger lands a few pixels off the handle
    const from: Point = [handle[0] + 5, handle[1] + 4];
    const r = m[1] - handle[1];
    const to: Point = [m[0] + r, m[1]];
    await touch(c, 'touchStart', [{ id: 1, at: from }]);
    await moveFingers(c, [{ id: 1, from, to }], 10);
    await expect(app.locator('.rotate-readout')).toBeVisible();
    await touch(c, 'touchEnd', []);
    const angle = deg(byId(await snap(app), 'a').angle);
    expect(angle).toBeGreaterThan(70);
    expect(angle).toBeLessThan(110);
  });
});

test.describe('adding to the selection', () => {
  test('⌘/Ctrl-click and Shift-click add a shape or take it out', async ({ app }) => {
    const m = middle(app);
    const gap = Math.min(110, app.viewportSize()!.width / 3.5);
    const a: Point = [m[0] - gap, m[1]];
    const b: Point = [m[0], m[1]];
    const d: Point = [m[0] + gap, m[1]];
    await seed(app, [{ id: 'a', at: a, w: 60, h: 40 }, { id: 'b', at: b, w: 60, h: 40 }, { id: 'c', at: d, w: 60, h: 40 }]);
    const sel = async () => (await snap(app)).selectedIds.slice().sort();

    await app.mouse.click(a[0], a[1]);
    expect(await sel()).toEqual(['a']);
    await app.keyboard.down('ControlOrMeta');
    await app.mouse.click(b[0], b[1]);
    await app.keyboard.up('ControlOrMeta');
    expect(await sel()).toEqual(['a', 'b']);
    await app.keyboard.down('Shift');
    await app.mouse.click(d[0], d[1]);
    await app.keyboard.up('Shift');
    expect(await sel()).toEqual(['a', 'b', 'c']);
    // again: takes it out, and doesn't move anything
    await app.keyboard.down('ControlOrMeta');
    await app.mouse.click(b[0], b[1]);
    await app.keyboard.up('ControlOrMeta');
    expect(await sel()).toEqual(['a', 'c']);
    await app.keyboard.down('Shift');
    await app.mouse.click(a[0], a[1]);
    await app.keyboard.up('Shift');
    expect(await sel()).toEqual(['c']);
    // a plain click still selects just one
    await app.mouse.click(b[0], b[1]);
    expect(await sel()).toEqual(['b']);
  });
});

test.describe('context menu', () => {
  test('right-click on a shape: selection actions that run, by mouse and keyboard, and Esc closes', async ({ app }) => {
    const m = middle(app);
    await seed(app, [{ id: 'a', at: m }]);
    await app.mouse.click(m[0], m[1], { button: 'right' });
    const menu = app.getByRole('menu', { name: 'Selection actions' });
    await expect(menu).toBeVisible();
    expect((await snap(app)).selectedIds).toEqual(['a']);
    for (const name of ['Cut', 'Copy', 'Paste', 'Duplicate', 'Delete', 'Bring forward', 'Send backward', 'Lock / unlock']) await expect(menu.locator('[role^="menuitem"]', { hasText: name }).first()).toBeVisible();
    // keyboard: focus starts on the first item, arrows move, Esc closes and keeps the selection
    await expect(menu.getByRole('menuitem').first()).toBeFocused();
    await app.keyboard.press('ArrowDown');
    await expect(menu.getByRole('menuitem', { name: /Copy/ })).toBeFocused();
    await app.keyboard.press('Escape');
    await expect(menu).toHaveCount(0);
    expect((await snap(app)).selectedIds).toEqual(['a']);

    // Duplicate from the menu
    await app.mouse.click(m[0], m[1], { button: 'right' });
    await app.getByRole('menuitem', { name: /Duplicate/ }).click();
    await expect(app.getByRole('menu')).toHaveCount(0);
    expect((await snap(app)).elements.filter((e) => e.type === 'rectangle')).toHaveLength(2);

    // Lock from the menu, shown checked the next time
    await app.mouse.click(m[0], m[1], { button: 'right' });
    await app.getByRole('menuitemcheckbox', { name: /Lock/ }).click();
    await app.mouse.click(m[0], m[1], { button: 'right' });
    await expect(app.getByRole('menuitemcheckbox', { name: /Lock/ })).toHaveAttribute('aria-checked', 'true');
    await app.keyboard.press('Escape');
  });

  test('right-click on empty canvas: paste, select all, grid and zoom; Shift+F10 opens it from the keyboard', async ({ app }) => {
    const m = middle(app);
    await seed(app, [{ id: 'a', at: [m[0], m[1] - 120], w: 60, h: 40 }], ['a']);
    // copy the shape, then paste it where the menu opens
    await app.keyboard.press('ControlOrMeta+c');
    const spot: Point = [m[0], m[1] + 80];
    await app.mouse.click(spot[0], spot[1], { button: 'right' });
    const menu = app.getByRole('menu', { name: 'Canvas actions' });
    await expect(menu).toBeVisible();
    for (const name of [/Paste/, /Select all/, /grid/i, /Zoom in/, /Zoom to fit/]) await expect(menu.locator('[role^="menuitem"]', { hasText: name }).first()).toBeVisible();
    await menu.getByRole('menuitem', { name: /Paste/ }).click();
    await expect.poll(async () => (await snap(app)).elements.length).toBe(2);
    const s = await snap(app);
    const pasted = s.elements.find((e) => e.id !== 'a')!;
    const at = toScreen(s, centreOf(pasted));
    expect(Math.abs(at[0] - spot[0])).toBeLessThan(4);
    expect(Math.abs(at[1] - spot[1])).toBeLessThan(4);

    // grid toggles
    const grid = await read<boolean>(app, 'grid');
    // clear of the pasted shape's + handle below it (a 44 px target on touch screens)
    await app.mouse.click(spot[0], spot[1] + 120, { button: 'right' });
    await app.getByRole('menuitemcheckbox', { name: /grid/i }).first().click();
    expect(await read<boolean>(app, 'grid')).toBe(!grid);

    // Shift+F10 with the canvas focused; Enter on "Select all"
    await write(app, { selectedIds: [] });
    await app.getByRole('application', { name: /Canvas/ }).focus();
    await app.keyboard.press('Shift+F10');
    await expect(menu).toBeVisible();
    await app.keyboard.press('ArrowDown');
    await expect(menu.getByRole('menuitem', { name: /Select all/ })).toBeFocused();
    await app.keyboard.press('Enter');
    await expect(menu).toHaveCount(0);
    expect((await snap(app)).selectedIds).toHaveLength(2);
    // focus goes back to the canvas
    await expect(app.getByRole('application', { name: /Canvas/ })).toBeFocused();
  });

  test('align and distribute open as a submenu, and Left goes back', async ({ app }) => {
    const m = middle(app);
    await seed(app, [{ id: 'a', at: [m[0] - 60, m[1] - 40], w: 50, h: 30 }, { id: 'b', at: [m[0] + 60, m[1] + 40], w: 50, h: 30 }], ['a', 'b']);
    await app.mouse.click(m[0] - 60, m[1] - 40, { button: 'right' });
    const item = app.getByRole('menuitem', { name: 'Align and distribute' });
    await item.focus();
    await app.keyboard.press('ArrowRight');
    const sub = app.getByRole('menu', { name: 'Align and distribute' });
    await expect(sub).toBeVisible();
    await sub.getByRole('menuitem', { name: /left/i }).first().click();
    const s = await snap(app);
    expect(byId(s, 'a').x).toBeCloseTo(byId(s, 'b').x, 3);
  });
});

test.describe('touch', () => {
  test.beforeEach(async ({ app }) => {
    test.skip(!(await isTouch(app)), 'touch screens only');
  });

  test('two fingers pinch-zoom with the pen tool, and the stroke the first finger started is dropped', async ({ app }) => {
    await setTool(app, 'freedraw');
    const before = await snap(app);
    const m = middle(app);
    const c = await cdp(app);
    const a0: Point = [m[0] - 30, m[1]];
    const b0: Point = [m[0] + 30, m[1]];
    await touch(c, 'touchStart', [{ id: 1, at: a0 }]);
    await moveFingers(c, [{ id: 1, from: a0, to: [a0[0] - 10, a0[1] + 5] }], 3);
    // the first finger has started a stroke
    expect((await snap(app)).elements.filter((e) => e.type === 'freedraw')).toHaveLength(1);
    const a1: Point = [a0[0] - 10, a0[1] + 5];
    await touch(c, 'touchStart', [{ id: 1, at: a1 }, { id: 2, at: b0 }]);
    expect((await snap(app)).elements.filter((e) => e.type === 'freedraw')).toHaveLength(0);
    await moveFingers(c, [{ id: 1, from: a1, to: [a1[0] - 60, a1[1]] }, { id: 2, from: b0, to: [b0[0] + 60, b0[1]] }]);
    await touch(c, 'touchEnd', []);
    const after = await snap(app);
    expect(after.viewport.zoom).toBeGreaterThan(before.viewport.zoom * 1.5);
    expect(after.elements).toHaveLength(0);
    // nothing left to undo
    expect(after.past).toBe(before.past);
    expect(after.tool).toBe('freedraw');
  });

  test('two fingers pan with the rectangle tool and draw nothing', async ({ app }) => {
    await setTool(app, 'rectangle');
    const before = await snap(app);
    const m = middle(app);
    const c = await cdp(app);
    const a0: Point = [m[0] - 40, m[1] - 20];
    const b0: Point = [m[0] + 40, m[1] - 20];
    await touch(c, 'touchStart', [{ id: 1, at: a0 }]);
    await touch(c, 'touchStart', [{ id: 1, at: a0 }, { id: 2, at: b0 }]);
    await moveFingers(c, [{ id: 1, from: a0, to: [a0[0], a0[1] + 120] }, { id: 2, from: b0, to: [b0[0], b0[1] + 120] }]);
    await touch(c, 'touchEnd', []);
    const after = await snap(app);
    expect(after.viewport.y - before.viewport.y).toBeGreaterThan(100);
    expect(after.viewport.zoom).toBeCloseTo(before.viewport.zoom, 2);
    expect(after.elements).toHaveLength(0);
  });

  test('one finger still does what the tool does', async ({ app }) => {
    await setTool(app, 'freedraw');
    const m = middle(app);
    const c = await cdp(app);
    const a: Point = [m[0] - 40, m[1]];
    await touch(c, 'touchStart', [{ id: 1, at: a }]);
    await moveFingers(c, [{ id: 1, from: a, to: [m[0] + 40, m[1] + 30] }]);
    await touch(c, 'touchEnd', []);
    expect((await snap(app)).elements.filter((e) => e.type === 'freedraw')).toHaveLength(1);
  });

  test('a second finger during a move puts the shape back', async ({ app }) => {
    const m = middle(app);
    await seed(app, [{ id: 'a', at: m }], ['a']);
    const before = byId(await snap(app), 'a');
    const c = await cdp(app);
    await touch(c, 'touchStart', [{ id: 1, at: m }]);
    const moved: Point = [m[0] + 50, m[1] + 30];
    await moveFingers(c, [{ id: 1, from: m, to: moved }]);
    expect(byId(await snap(app), 'a').x).not.toBeCloseTo(before.x, 0);
    await touch(c, 'touchStart', [{ id: 1, at: moved }, { id: 2, at: [moved[0] + 80, moved[1]] }]);
    const now = byId(await snap(app), 'a');
    expect(now.x).toBeCloseTo(before.x, 3);
    expect(now.y).toBeCloseTo(before.y, 3);
    await touch(c, 'touchEnd', []);
  });

  test('a long press opens the menu without moving the shape or starting a selection box', async ({ app }) => {
    const m = middle(app);
    // a second shape keeps the board from being empty (which shows the welcome screen) once 'a' is deleted
    await seed(app, [{ id: 'a', at: m }, { id: 'b', at: [70, m[1] - 220], w: 60, h: 40 }]);
    const start = await snap(app);
    const before = byId(start, 'a');
    const c = await cdp(app);
    await touch(c, 'touchStart', [{ id: 1, at: m }]);
    // a little finger jitter is fine
    await touch(c, 'touchMove', [{ id: 1, at: [m[0] + 3, m[1] + 2] }]);
    await app.waitForTimeout(700);
    await touch(c, 'touchEnd', []);
    const menu = app.getByRole('menu', { name: 'Selection actions' });
    await expect(menu).toBeVisible();
    const s = await snap(app);
    expect(s.selectedIds).toEqual(['a']);
    expect(byId(s, 'a').x).toBeCloseTo(before.x, 3);
    // nothing to undo: the press changed nothing
    expect(s.past).toBe(start.past);
    // items are big enough for a finger
    const h = (await menu.getByRole('menuitem').first().boundingBox())!.height;
    expect(h).toBeGreaterThanOrEqual(36);
    await menu.getByRole('menuitem', { name: /Delete/ }).click();
    expect((await snap(app)).elements.map((e) => e.id)).toEqual(['b']);

    // on empty canvas: the canvas menu, no selection box left behind
    await touch(c, 'touchStart', [{ id: 1, at: m }]);
    await app.waitForTimeout(700);
    await touch(c, 'touchEnd', []);
    await expect(app.getByRole('menu', { name: 'Canvas actions' })).toBeVisible();
    await expect(app.locator('.overlay rect[fill-opacity]')).toHaveCount(0);
  });
});

test.describe('pen', () => {
  test('the pen draws with pressure and turns on pen mode', async ({ app }) => {
    await setTool(app, 'freedraw');
    const m = middle(app);
    const c = await cdp(app);
    await pen(c, 'mousePressed', [m[0] - 40, m[1]]);
    for (let i = 1; i <= 6; i++) await pen(c, 'mouseMoved', [m[0] - 40 + i * 12, m[1] + i * 4]);
    await pen(c, 'mouseReleased', [m[0] + 32, m[1] + 24]);
    const s = await snap(app);
    expect(s.elements.filter((e) => e.type === 'freedraw')).toHaveLength(1);
    expect(s.penMode).toBe(true);
    const pressures = (await read<{ pressures?: number[] }[]>(app, 'elements'))[0].pressures?.length ?? 0;
    expect(pressures).toBeGreaterThan(3);
  });

  test('in pen mode a finger pans instead of drawing, and a palm on the screen doesn’t disturb the pen', async ({ app }) => {
    test.skip(!(await isTouch(app)), 'touch screens only');
    await setTool(app, 'freedraw');
    const m = middle(app);
    const c = await cdp(app);
    // a short pen stroke turns pen mode on
    await pen(c, 'mousePressed', [m[0] - 40, m[1] - 60]);
    await pen(c, 'mouseMoved', [m[0] - 20, m[1] - 50]);
    await pen(c, 'mouseReleased', [m[0] - 20, m[1] - 50]);
    const before = await snap(app);
    expect(before.penMode).toBe(true);

    // one finger: pans, draws nothing (held still before lifting, so the board doesn't glide on)
    await touch(c, 'touchStart', [{ id: 1, at: m }]);
    await moveFingers(c, [{ id: 1, from: m, to: [m[0] + 60, m[1] + 60] }]);
    await app.waitForTimeout(150);
    await touch(c, 'touchEnd', []);
    const panned = await snap(app);
    expect(panned.elements).toHaveLength(1);
    expect(panned.viewport.x - before.viewport.x).toBeGreaterThan(40);

    // the pen writes while a palm rests and slides on the screen: one stroke, no pan
    const palm: Point = [m[0] + 60, m[1] + 120];
    await pen(c, 'mousePressed', [m[0] - 60, m[1]]);
    await touch(c, 'touchStart', [{ id: 5, at: palm }]);
    for (let i = 1; i <= 5; i++) {
      await pen(c, 'mouseMoved', [m[0] - 60 + i * 14, m[1] + i * 3]);
      await touch(c, 'touchMove', [{ id: 5, at: [palm[0] + i * 6, palm[1] + i * 2] }]);
    }
    await touch(c, 'touchEnd', []);
    await pen(c, 'mouseMoved', [m[0] + 20, m[1] + 18]);
    await pen(c, 'mouseReleased', [m[0] + 20, m[1] + 18]);
    const after = await snap(app);
    expect(after.elements.filter((e) => e.type === 'freedraw')).toHaveLength(2);
    expect(after.viewport.x).toBeCloseTo(panned.viewport.x, 3);
    expect(after.viewport.y).toBeCloseTo(panned.viewport.y, 3);
    // the stroke kept going after the palm lifted
    const last = after.elements[after.elements.length - 1];
    expect(last.width).toBeGreaterThan(60);
  });
});
