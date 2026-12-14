import type { CDPSession, Page, TestInfo } from '@playwright/test';
import { test, expect, isTouch, openMenu, menuRow } from './fixtures';

/**
 * Smart guides (src/lib/smartGuides.ts): moving, resizing or drawing a shape near others lines it up
 * with their edges and centres, evens out spacing and matches sizes, showing thin guides while the
 * pointer is down. ⌘/Ctrl places freely, and the View menu turns them off. Each test drags with the
 * mouse on desktop and with a finger (or the pen) on the touch projects, through the DevTools
 * protocol, so these run in Chromium. Set SMART_GUIDES_SHOTS to a folder to keep screenshots.
 */

type Point = [number, number];
type El = { id: string; type: string; x: number; y: number; width: number; height: number };
type Snapshot = { elements: El[]; viewport: { x: number; y: number; zoom: number }; smartGuides: boolean };

const STORE = '/src/store/store.ts';
const ELEMENT = '/src/lib/element.ts';
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Store = { useStore: { getState(): any } };

const snap = (app: Page) =>
  app.evaluate(async (path) => {
    const s = ((await import(/* @vite-ignore */ path)) as Store).useStore.getState();
    return { elements: s.elements, viewport: s.viewport, smartGuides: s.smartGuides } as Snapshot;
  }, STORE);

const write = (app: Page, patch: Record<string, unknown>) =>
  app.evaluate(async ([path, patch]) => ((await import(/* @vite-ignore */ path as string)) as Store).useStore.getState().set(patch), [STORE, patch] as const);

/** Puts rectangles on the board, centred on screen points, sized in screen px; optionally selects some. */
async function seed(app: Page, boxes: { id: string; at: Point; w: number; h: number }[], select: string[] = []) {
  await app.evaluate(
    async ({ boxes, select, paths }) => {
      const { useStore } = (await import(/* @vite-ignore */ paths[0])) as Store;
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { createElement } = (await import(/* @vite-ignore */ paths[1])) as { createElement: (...a: any[]) => any };
      const s = useStore.getState();
      const { x: vx, y: vy, zoom } = s.viewport;
      const els = boxes.map((b: { id: string; at: Point; w: number; h: number }) =>
        createElement('rectangle', {
          id: b.id,
          x: (b.at[0] - b.w / 2 - vx) / zoom,
          y: (b.at[1] - b.h / 2 - vy) / zoom,
          width: b.w / zoom,
          height: b.h / zoom,
          backgroundColor: '#a5d8ff',
          fillStyle: 'solid',
          roughness: 0,
        }),
      );
      s.addElements(els, false);
      useStore.getState().set({ selectedIds: select, tool: 'selection' });
    },
    { boxes, select, paths: [STORE, ELEMENT] },
  );
  await expect(app.locator('.welcome')).toHaveCount(0);
}

const byId = (s: Snapshot, id: string) => s.elements.find((e) => e.id === id)!;
function middle(app: Page): Point {
  const { width, height } = app.viewportSize()!;
  return [Math.round(width / 2), Math.round(height / 2)];
}
const lerp = (a: Point, b: Point, t: number): Point => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

/** A press-drag that stays down until `lift` is called: the mouse, a finger or the pen. */
async function press(app: Page, kind: 'mouse' | 'touch' | 'pen', from: Point) {
  let c: CDPSession | null = null;
  let at = from;
  const pen = (type: 'mousePressed' | 'mouseMoved' | 'mouseReleased', p: Point) =>
    c!.send('Input.dispatchMouseEvent', {
      type,
      x: p[0],
      y: p[1],
      button: type === 'mouseMoved' ? 'none' : 'left',
      buttons: type === 'mouseReleased' ? 0 : 1,
      clickCount: type === 'mouseMoved' ? 0 : 1,
      pointerType: 'pen',
      force: 0.5,
    });
  if (kind === 'mouse') {
    await app.mouse.move(from[0], from[1]);
    await app.mouse.down();
  } else {
    c = await app.context().newCDPSession(app);
    if (kind === 'touch') await c.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ id: 1, x: from[0], y: from[1] }] });
    else await pen('mousePressed', from);
  }
  return {
    async to(p: Point, steps = 8) {
      for (let i = 1; i <= steps; i++) {
        const q = lerp(at, p, i / steps);
        if (kind === 'mouse') await app.mouse.move(q[0], q[1]);
        else if (kind === 'touch') await c!.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ id: 1, x: q[0], y: q[1] }] });
        else await pen('mouseMoved', q);
      }
      at = p;
    },
    async lift() {
      if (kind === 'mouse') await app.mouse.up();
      else if (kind === 'touch') await c!.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      else await pen('mouseReleased', at);
    },
  };
}

/** Keeps a screenshot for the pull request when SMART_GUIDES_SHOTS names a folder. */
async function shot(app: Page, info: TestInfo, name: string) {
  const dir = process.env.SMART_GUIDES_SHOTS;
  if (dir) await app.screenshot({ path: `${dir}/${name}-${info.project.name}.png` });
}

const guides = (app: Page) => app.getByTestId('smart-guides');

test.beforeEach(async ({ browserName }) => {
  test.skip(browserName !== 'chromium', 'touch and pen input go through the Chromium DevTools protocol');
});

test.describe('smart guides', () => {
  test('moving a shape lines its edge up with another and shows the guide', async ({ app }, info) => {
    const kind = (await isTouch(app)) ? 'touch' : 'mouse';
    const m = middle(app);
    await seed(app, [
      { id: 'a', at: [m[0] - 70, m[1] - 80], w: 100, h: 60 },
      { id: 'b', at: [m[0] + 40, m[1] + 40], w: 80, h: 50 },
    ]);
    // b's left edge (screen m0) goes to 3px right of a's (m0 - 120)
    const drag = await press(app, kind, [m[0] + 40, m[1] + 40]);
    await drag.to([m[0] + 40 - 117, m[1] + 70]);
    await expect(guides(app).locator('[data-guide="align"][data-axis="x"]')).toHaveCount(1);
    await shot(app, info, 'align');
    await drag.lift();
    await expect(guides(app)).toHaveCount(0);
    const s = await snap(app);
    expect(byId(s, 'b').x).toBeCloseTo(byId(s, 'a').x, 6);
    // the other axis followed the pointer
    expect((byId(s, 'b').y - byId(s, 'a').y) * s.viewport.zoom).toBeCloseTo(155, 0);
  });

  test('a third shape snaps to equal spacing, with the gaps labelled', async ({ app }, info) => {
    const kind = (await isTouch(app)) ? 'touch' : 'mouse';
    const m = middle(app);
    await seed(app, [
      { id: 'a', at: [m[0] - 120, m[1]], w: 60, h: 40 },
      { id: 'b', at: [m[0] - 40, m[1]], w: 60, h: 40 },
      { id: 'c', at: [m[0] + 80, m[1] + 100], w: 60, h: 40 },
    ]);
    // a and b are 20px apart; c goes 23px right of b, 3px below the row
    const drag = await press(app, kind, [m[0] + 80, m[1] + 100]);
    await drag.to([m[0] + 43, m[1] + 3]);
    const before = await snap(app);
    const gap = (byId(before, 'b').x - byId(before, 'a').x - byId(before, 'a').width).toFixed(0);
    const spacing = guides(app).locator('[data-guide="spacing"][data-axis="x"]');
    await expect(spacing).toHaveCount(1);
    await expect(spacing).toHaveAttribute('data-gap', gap);
    // both gaps carry the label
    await expect(spacing.locator('text')).toHaveText([gap, gap]);
    await shot(app, info, 'spacing');
    await drag.lift();
    const s = await snap(app);
    const [a, b, c] = ['a', 'b', 'c'].map((id) => byId(s, id));
    expect(c.x - (b.x + b.width)).toBeCloseTo(b.x - (a.x + a.width), 6);
    // and into the row
    expect(c.y).toBeCloseTo(a.y, 6);
  });

  test('a shape drawn with the pen starts and ends on nearby shapes’ lines and matches their size', async ({ app }, info) => {
    const m = middle(app);
    await seed(app, [{ id: 'a', at: [m[0] - 60, m[1] - 90], w: 100, h: 60 }]);
    await write(app, { tool: 'rectangle' });
    // starting 3px off a's left edge, ending 4px short of its width
    const drag = await press(app, 'pen', [m[0] - 110 + 3, m[1] + 10]);
    await drag.to([m[0] - 110 + 96, m[1] + 60]);
    await expect(guides(app).locator('[data-guide="size"][data-dim="width"]')).toHaveCount(1);
    await shot(app, info, 'draw');
    await drag.lift();
    const s = await snap(app);
    const a = byId(s, 'a');
    const drawn = s.elements.find((e) => e.id !== 'a')!;
    expect(drawn.type).toBe('rectangle');
    expect(drawn.x).toBeCloseTo(a.x, 6);
    expect(drawn.width).toBeCloseTo(a.width, 6);
  });

  test('resizing snaps the width to another shape’s and marks both', async ({ app }, info) => {
    const kind = (await isTouch(app)) ? 'touch' : 'mouse';
    const m = middle(app);
    await seed(
      app,
      [
        { id: 'a', at: [m[0] - 100, m[1] - 120], w: 100, h: 60 },
        { id: 'b', at: [m[0] + 20, m[1] + 40], w: 80, h: 60 },
      ],
      ['b'],
    );
    // the bottom-right handle sits 4px outside the corner (away from the side's quick-connect
    // arrow, which a finger would reach first); the edges follow the pointer
    const handle: Point = [m[0] + 60 + 4, m[1] + 70 + 4];
    const drag = await press(app, kind, handle);
    await drag.to([handle[0] + 13, handle[1]]);
    await expect(guides(app).locator('[data-guide="size"][data-dim="width"]')).toHaveCount(1);
    await shot(app, info, 'resize');
    await drag.lift();
    const s = await snap(app);
    expect(byId(s, 'b').width).toBeCloseTo(byId(s, 'a').width, 6);
  });

  test('holding ⌘/Ctrl places freely, and letting go snaps again', async ({ app }) => {
    test.skip(await isTouch(app), 'needs a keyboard');
    const m = middle(app);
    await seed(app, [
      { id: 'a', at: [m[0] - 70, m[1] - 80], w: 100, h: 60 },
      { id: 'b', at: [m[0] + 40, m[1] + 40], w: 80, h: 50 },
    ]);
    const drag = await press(app, 'mouse', [m[0] + 40, m[1] + 40]);
    await app.keyboard.down('ControlOrMeta');
    await drag.to([m[0] + 40 - 117, m[1] + 70]);
    await expect(guides(app)).toHaveCount(0);
    let s = await snap(app);
    expect((byId(s, 'b').x - byId(s, 'a').x) * s.viewport.zoom).toBeCloseTo(3, 0);
    // letting go of the key, without moving, snaps it into line
    await app.keyboard.up('ControlOrMeta');
    await expect(guides(app).locator('[data-guide="align"]')).toHaveCount(1);
    await drag.lift();
    s = await snap(app);
    expect(byId(s, 'b').x).toBeCloseTo(byId(s, 'a').x, 6);
  });

  test('the View menu turns smart guides off, and it is remembered', async ({ app }) => {
    const kind = (await isTouch(app)) ? 'touch' : 'mouse';
    await openMenu(app);
    await menuRow(app, 'View').click();
    await app.locator('.menu-item', { hasText: 'Turn off smart guides' }).first().click();
    await expect(app.getByText('Smart guides off')).toBeVisible();
    expect((await snap(app)).smartGuides).toBe(false);

    const m = middle(app);
    await seed(app, [
      { id: 'a', at: [m[0] - 70, m[1] - 80], w: 100, h: 60 },
      { id: 'b', at: [m[0] + 40, m[1] + 40], w: 80, h: 50 },
    ]);
    const drag = await press(app, kind, [m[0] + 40, m[1] + 40]);
    await drag.to([m[0] + 40 - 117, m[1] + 70]);
    await expect(guides(app)).toHaveCount(0);
    await drag.lift();
    const s = await snap(app);
    expect((byId(s, 'b').x - byId(s, 'a').x) * s.viewport.zoom).toBeCloseTo(3, 0);

    await app.waitForTimeout(300);
    await app.reload();
    await expect(app.locator('.toolbar')).toBeVisible();
    expect((await snap(app)).smartGuides).toBe(false);
    await openMenu(app);
    await menuRow(app, 'View').click();
    await expect(app.locator('.menu-item', { hasText: 'Turn on smart guides' })).toHaveCount(1);
  });

  test('guides show on the dark theme, sized for the screen at any zoom', async ({ app }, info) => {
    const kind = (await isTouch(app)) ? 'touch' : 'mouse';
    await write(app, { themeMode: 'dark' });
    await app.evaluate(async (path) => {
      const s = ((await import(/* @vite-ignore */ path)) as Store).useStore.getState();
      s.setViewport({ zoom: 2 });
    }, STORE);
    const m = middle(app);
    await seed(app, [
      { id: 'a', at: [m[0] - 70, m[1] - 80], w: 100, h: 60 },
      { id: 'b', at: [m[0] + 40, m[1] + 40], w: 80, h: 50 },
    ]);
    const drag = await press(app, kind, [m[0] + 40, m[1] + 40]);
    await drag.to([m[0] + 40 - 117, m[1] + 70]);
    const line = guides(app).locator('[data-guide="align"] line');
    await expect(line).toHaveCount(1);
    // one screen pixel wide at 2× zoom
    await expect(line).toHaveAttribute('stroke-width', '0.5');
    await shot(app, info, 'dark');
    await drag.lift();
    const s = await snap(app);
    expect(byId(s, 'b').x).toBeCloseTo(byId(s, 'a').x, 6);
  });
});
