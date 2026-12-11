import type { CDPSession, Locator, Page } from '@playwright/test';
import { test, expect, isTouch } from './fixtures';

/**
 * The library panel's Shapes tab: the parts of the board's kind of diagram, placed by a click or a
 * tap, from the keyboard, or dragged onto the board with a mouse, a pen or a finger, and fitted to
 * what's there (a card into a column, a message between lifelines, a box joined to a shape).
 * Runs on desktop, tablet and phone.
 */

type Point = [number, number];
interface El {
  id: string;
  type: string;
  x: number;
  y: number;
  width: number;
  height: number;
  name?: string;
  points?: Point[];
  strokeStyle?: string;
  startBinding?: { elementId: string } | null;
  endBinding?: { elementId: string } | null;
  meta?: { part?: string; template?: string };
}
interface Snapshot {
  elements: El[];
  selectedIds: string[];
  viewport: { x: number; y: number; zoom: number };
}

const STORE = '/src/store/store.ts';
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Mod = { useStore: { getState(): any } };

const snap = (app: Page): Promise<Snapshot> =>
  app.evaluate(async (path) => {
    const s = ((await import(/* @vite-ignore */ path)) as Mod).useStore.getState();
    return { elements: s.elements, selectedIds: s.selectedIds, viewport: s.viewport };
  }, STORE);

/** Starts the board from a template of the gallery, with nothing selected. */
async function fromTemplate(app: Page, id: string) {
  await app.evaluate(
    async ([store, id, templates, insert]) => {
      const { TEMPLATES } = await import(/* @vite-ignore */ templates);
      const { insertTemplate } = await import(/* @vite-ignore */ insert);
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      await insertTemplate(TEMPLATES.find((t: any) => t.id === id));
      // it zooms to what it inserted on the next frame, by the selection
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      ((await import(/* @vite-ignore */ store)) as Mod).useStore.getState().set({ selectedIds: [] });
    },
    [STORE, id, '/src/templates/templates.ts', '/src/templates/insert.ts'] as const,
  );
}

/** Opens the library panel on its Shapes tab. */
async function openParts(app: Page): Promise<Locator> {
  const button = app.locator('[data-tour="library"]');
  if (await button.isVisible()) await button.click();
  else {
    await app.locator('.toolbar-more > button').click();
    await app.locator('.toolbar-more-menu .menu-item', { hasText: 'Icons & library' }).click();
  }
  const panel = app.locator('.library-panel');
  await panel.locator('.tabs button', { hasText: 'Shapes' }).click();
  await expect(panel.locator('.shapes-tab')).toBeVisible();
  await expect(panel.locator('.lib-item[data-shape]').first()).toBeVisible({ timeout: 45_000 });
  return panel;
}

/** Presses a part as people do on this device: a tap on a touch screen, else a click. */
async function press(app: Page, part: Locator) {
  if (await isTouch(app)) await part.tap();
  else await part.click();
}

const toScreen = (s: Snapshot, [x, y]: Point): Point => [x * s.viewport.zoom + s.viewport.x, y * s.viewport.zoom + s.viewport.y];
const byPart = (s: Snapshot, part: string) => s.elements.filter((e) => e.meta?.part === part);
const centreOf = (e: El): Point => [e.x + e.width / 2, e.y + e.height / 2];
const inside = (e: El, f: El) => e.x >= f.x && e.x + e.width <= f.x + f.width && e.y >= f.y && e.y + e.height <= f.y + f.height;
const lifelines = (s: Snapshot) =>
  s.elements.filter((e) => e.type === 'line' && e.strokeStyle === 'dashed' && e.points?.length === 2 && e.points[0][0] === e.points[1][0]).map((e) => e.x + e.points![0][0]).sort((a, b) => a - b);

async function cdp(app: Page): Promise<CDPSession> {
  return app.context().newCDPSession(app);
}
const lerp = (a: Point, b: Point, t: number): Point => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

/** Drags from one point to another with the mouse, a pen, or a finger (pressed and held first). */
async function dragWith(app: Page, how: 'mouse' | 'pen' | 'finger', from: Point, to: Point) {
  if (how === 'mouse') {
    await app.mouse.move(...from);
    await app.mouse.down();
    await app.mouse.move(...lerp(from, to, 0.2), { steps: 4 });
    await app.mouse.move(...to, { steps: 8 });
    await app.mouse.up();
    return;
  }
  const c = await cdp(app);
  if (how === 'pen') {
    const pen = (type: 'mousePressed' | 'mouseMoved' | 'mouseReleased', at: Point) =>
      c.send('Input.dispatchMouseEvent', { type, x: at[0], y: at[1], button: type === 'mouseMoved' ? 'none' : 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1, pointerType: 'pen', force: 0.5 });
    await pen('mouseMoved', from);
    await pen('mousePressed', from);
    for (let i = 1; i <= 10; i++) await pen('mouseMoved', lerp(from, to, i / 10));
    await pen('mouseReleased', to);
    return;
  }
  const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', at?: Point) => c.send('Input.dispatchTouchEvent', { type, touchPoints: at ? [{ id: 1, x: at[0], y: at[1] }] : [] });
  await touch('touchStart', from);
  // press and hold, so the finger drags the part rather than scrolling the list
  await app.waitForTimeout(450);
  for (let i = 1; i <= 10; i++) await touch('touchMove', lerp(from, to, i / 10));
  await touch('touchEnd');
}

const centre = async (l: Locator): Promise<Point> => {
  await l.scrollIntoViewIfNeeded();
  const b = (await l.boundingBox())!;
  return [b.x + b.width / 2, b.y + b.height / 2];
};

test.describe('the board’s kind of diagram', () => {
  test('a kanban board opens on its own parts, and another kind can be picked or searched', async ({ app }) => {
    test.setTimeout(90_000);
    await fromTemplate(app, 'kanban');
    // until a tab is picked, a board of a known kind opens on the Shapes tab
    const button = app.locator('[data-tour="library"]');
    if (await button.isVisible()) await button.click();
    else {
      await app.locator('.toolbar-more > button').click();
      await app.locator('.toolbar-more-menu .menu-item', { hasText: 'Icons & library' }).click();
    }
    const panel = app.locator('.library-panel');
    await expect(panel.locator('.tabs button', { hasText: 'Shapes' })).toHaveAttribute('aria-pressed', 'true');
    const select = panel.locator('.parts-type select');
    await expect(select).toHaveValue('kanban');
    await expect(select.locator('option:checked')).toHaveText('Kanban board (this board)');
    await expect(panel.locator('.parts-from')).toHaveText('Matched to the template this board was made from.');
    await expect(panel.locator('[data-shape="kb-card-details"]')).toBeVisible({ timeout: 45_000 });

    await select.selectOption('erd');
    await expect(panel.locator('[data-shape="erd-one-many"]')).toBeVisible();
    await expect(panel.locator('[data-shape="kb-card"]')).toHaveCount(0);
    await panel.getByRole('button', { name: 'Use this board’s type' }).click();
    await expect(select).toHaveValue('kanban');

    // search looks through every kind
    await panel.getByLabel('Search all parts').fill('crow');
    await expect(panel.locator('section[data-set="erd"] [data-shape="erd-one-many"]')).toBeVisible();
    await expect(panel.locator('h4', { hasText: 'Entity relationship diagram (ERD)' })).toBeVisible();
  });

  test('a diagram drawn from code offers its kind’s parts', async ({ app }) => {
    test.setTimeout(90_000);
    await app.evaluate(async (path) => {
      const { applyCode } = await import(/* @vite-ignore */ path);
      await applyCode('sequenceDiagram\nShopper->>Checkout: place a brand new order\nCheckout-->>Shopper: confirmed', false, 'insert');
    }, '/src/dsl/apply.ts');
    const panel = await openParts(app);
    await expect(panel.locator('.parts-type select')).toHaveValue('sequence');
    await expect(panel.locator('.parts-from')).toHaveText('Matched to the type of the diagram’s code.');
  });
});

test.describe('placing parts', () => {
  test('a tapped card goes into the column in view, below its cards, and is read out', async ({ app }) => {
    test.setTimeout(90_000);
    await fromTemplate(app, 'kanban');
    const panel = await openParts(app);
    await press(app, panel.locator('[data-shape="kb-card-details"]'));
    const s = await snap(app);
    const card = byPart(s, 'kb-card-details');
    expect(card.length).toBeGreaterThan(3);
    expect(s.selectedIds.sort()).toEqual(card.map((e) => e.id).sort());
    const frames = s.elements.filter((e) => e.type === 'frame');
    const body = card.find((e) => e.type === 'rectangle' && e.width === 180)!;
    const column = frames.find((f) => inside(body, f));
    expect(column, 'the card is in a column').toBeTruthy();
    // below the cards already there
    const others = s.elements.filter((e) => e.type === 'sticky' && inside(e, column!));
    for (const o of others) expect(body.y).toBeGreaterThan(o.y + o.height);
    await expect(app.locator('#a11y-announcer')).toHaveText(`Card with assignee, due date and tag added to ${column!.name}`);
  });

  test('parts are placed from the keyboard, and arrow keys move between them', async ({ app }) => {
    test.setTimeout(90_000);
    const panel = await openParts(app);
    await expect(panel.locator('.parts-type select')).toHaveValue('flowchart');
    const first = panel.locator('[data-shape="fc-start"]');
    await first.focus();
    await app.keyboard.press('Enter');
    await expect.poll(async () => byPart(await snap(app), 'fc-start').length).toBe(1);
    await expect(app.locator('#a11y-announcer')).toHaveText('Start / end placed');
    // the next part along, then Space places it; with the start selected it is joined to it
    await app.keyboard.press('ArrowRight');
    await expect(panel.locator('[data-shape="fc-end"]')).toBeFocused();
    await app.keyboard.press('ArrowRight');
    await expect(panel.locator('[data-shape="fc-process"]')).toBeFocused();
    await app.keyboard.press(' ');
    const s = await snap(app);
    const [start] = byPart(s, 'fc-start');
    const [step] = byPart(s, 'fc-process');
    const arrow = s.elements.find((e) => e.type === 'arrow' && e.startBinding?.elementId === start.id && e.endBinding?.elementId === step.id);
    expect(arrow, 'the step is joined to the selected start').toBeTruthy();
    expect(step.y).toBeGreaterThan(start.y + start.height);
    await expect(app.locator('#a11y-announcer')).toHaveText('Process step placed and joined to the selected shape');
    // focus stays in the panel, so more parts can follow
    await expect(panel.locator('[data-shape="fc-process"]')).toBeFocused();
  });

  for (const how of ['mouse', 'pen', 'finger'] as const) {
    test(`a card dragged with a ${how} lands in the column it's dropped on`, async ({ app, browserName }) => {
      test.setTimeout(90_000);
      test.skip(how !== 'mouse' && browserName !== 'chromium', 'pen and touch input go through the Chromium DevTools protocol');
      const touch = await isTouch(app);
      test.skip(how === 'finger' && !touch, 'fingers on touch screens');
      test.skip(how === 'mouse' && touch, 'a mouse on desktop');
      await fromTemplate(app, 'kanban');
      const panel = await openParts(app);
      let s = await snap(app);
      const frames = s.elements.filter((e) => e.type === 'frame').sort((a, b) => a.x - b.x);
      const pb = (await panel.boundingBox())!;
      const vp = app.viewportSize()!;
      if (pb.width > vp.width * 0.7) {
        // a sheet covers the lower part of the screen: scroll the columns' tops into view above it
        const top = toScreen(s, [0, frames[0].y])[1];
        await app.evaluate(
          async ([path, dy]) => {
            const st = ((await import(/* @vite-ignore */ path)) as Mod).useStore.getState();
            st.setViewport({ y: st.viewport.y + dy });
          },
          [STORE, pb.y / 3 - top] as const,
        );
        s = await snap(app);
      }
      // a column in view, beside the panel or above the sheet
      const visible = (f: El) => {
        const [x, y] = toScreen(s, [f.x + f.width / 2, f.y + 60]);
        return x > 10 && x < vp.width - 10 && y > 60 && (x < pb.x || y < pb.y);
      };
      const target = frames.find(visible);
      expect(target, 'a column in view').toBeTruthy();
      const drop = toScreen(s, [target!.x + target!.width / 2, target!.y + 60]);
      await dragWith(app, how, await centre(panel.locator('[data-shape="kb-card"]')), drop);
      await expect.poll(async () => byPart(await snap(app), 'kb-card').length).toBe(1);
      s = await snap(app);
      const [card] = byPart(s, 'kb-card');
      // the column as it is now: it grows when the card doesn't fit
      const column = s.elements.find((e) => e.id === target!.id)!;
      expect(inside(card, column)).toBe(true);
      expect(card.y).toBeGreaterThan(target!.y + 60);
      // the press that ended the drag didn't also place one in the middle
      expect(byPart(s, 'kb-card')).toHaveLength(1);
    });
  }

  test('a quick swipe over the parts scrolls the list rather than dragging one', async ({ app, browserName }) => {
    test.setTimeout(90_000);
    test.skip(browserName !== 'chromium' || !(await isTouch(app)), 'fingers on touch screens');
    const panel = await openParts(app);
    await panel.locator('.parts-type select').selectOption('architecture');
    const list = panel.locator('.shapes-tab');
    const from = await centre(panel.locator('[data-shape="arch-db"]'));
    const c = await cdp(app);
    const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', at?: Point) => c.send('Input.dispatchTouchEvent', { type, touchPoints: at ? [{ id: 1, x: at[0], y: at[1] }] : [] });
    await touch('touchStart', from);
    for (let i = 1; i <= 8; i++) await touch('touchMove', [from[0], from[1] - i * 25]);
    await touch('touchEnd');
    await expect.poll(() => list.evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
    await app.waitForTimeout(300);
    expect((await snap(app)).elements).toHaveLength(0);
  });

  test('a message drawn between two lifelines, and a reply under it', async ({ app }) => {
    test.setTimeout(90_000);
    const panel = await openParts(app);
    await panel.locator('.parts-type select').selectOption('sequence');
    await press(app, panel.locator('[data-shape="seq-participant"]'));
    await press(app, panel.locator('[data-shape="seq-participant"]'));
    let s = await snap(app);
    const [a, b] = lifelines(s);
    expect(b - a).toBe(200);
    await app.evaluate(async (path) => ((await import(/* @vite-ignore */ path)) as Mod).useStore.getState().set({ selectedIds: [] }), STORE);
    await press(app, panel.locator('[data-shape="seq-sync"]'));
    await press(app, panel.locator('[data-shape="seq-reply"]'));
    s = await snap(app);
    const ends = (part: string) => {
      const [m] = byPart(s, part);
      return [m.points![0], m.points!.at(-1)!].map(([x, y]) => [m.x + x, m.y + y]);
    };
    const [m0, m1] = ends('seq-sync');
    expect([m0[0], m1[0]]).toEqual([a, b]);
    const [r0, r1] = ends('seq-reply');
    expect([r0[0], r1[0]]).toEqual([b, a]);
    expect(r0[1]).toBeGreaterThan(m0[1]);
    await expect(app.locator('#a11y-announcer')).toHaveText('Reply placed on the lifelines');
  });

  test('two selected entities are joined by a crow’s-foot relationship', async ({ app }) => {
    test.setTimeout(90_000);
    const panel = await openParts(app);
    await panel.locator('.parts-type select').selectOption('erd');
    await press(app, panel.locator('[data-shape="erd-entity"]'));
    // the second entity goes next to the selected one, already joined
    await press(app, panel.locator('[data-shape="erd-join"]'));
    const s = await snap(app);
    const rel = s.elements.find((e) => e.type === 'arrow')!;
    expect(rel.startBinding?.elementId).toBe(byPart(s, 'erd-entity')[0].id);
    expect(rel.endBinding?.elementId).toBe(byPart(s, 'erd-join')[0].id);
    // and a relationship between the two picked
    await app.evaluate(
      async ([path, ids]) => ((await import(/* @vite-ignore */ path)) as Mod).useStore.getState().set({ selectedIds: ids }),
      [STORE, [byPart(s, 'erd-entity')[0].id, byPart(s, 'erd-join')[0].id]] as const,
    );
    await press(app, panel.locator('[data-shape="erd-many-many"]'));
    const after = await snap(app);
    const [mm] = byPart(after, 'erd-many-many');
    expect(mm.startBinding?.elementId).toBe(byPart(s, 'erd-entity')[0].id);
    expect(mm.endBinding?.elementId).toBe(byPart(s, 'erd-join')[0].id);
  });

  test('placed parts land in the part of the board that is in view', async ({ app }) => {
    test.setTimeout(90_000);
    const panel = await openParts(app);
    await press(app, panel.locator('[data-shape="fc-decision"]'));
    const s = await snap(app);
    const [d] = byPart(s, 'fc-decision');
    const [x, y] = toScreen(s, centreOf(d));
    const pb = (await panel.boundingBox())!;
    const vp = app.viewportSize()!;
    // not under the panel (beside it on wide screens, above the sheet on phones)
    if (pb.width > vp.width * 0.7) expect(y).toBeLessThan(pb.y);
    else expect(x).toBeLessThan(pb.x);
    expect(x).toBeGreaterThan(0);
    expect(y).toBeGreaterThan(0);
  });
});

test.describe('on phones and tablets', () => {
  test('the library is a sheet over the lower part of the screen, with 44 px targets', async ({ app }) => {
    test.setTimeout(90_000);
    test.skip(app.viewportSize()!.width > 900, 'phones and narrow tablets');
    const panel = await openParts(app);
    const box = (await panel.boundingBox())!;
    const vp = app.viewportSize()!;
    expect(box.y).toBeGreaterThan(vp.height * 0.35);
    expect(box.y + box.height).toBeLessThanOrEqual(vp.height);
    for (const target of [panel.locator('.parts-type select'), panel.locator('.lib-item').first(), panel.locator('.tabs button').first(), panel.locator('header .icon-btn')]) {
      const b = (await target.boundingBox())!;
      expect(b.height).toBeGreaterThanOrEqual(44);
    }
  });
});
