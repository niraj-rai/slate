import type { Page } from '@playwright/test';
import { test, expect, isTouch, openMenu, menuRow } from './fixtures';
import en from '../src/i18n/en';
import ar from '../src/i18n/locales/ar';

/**
 * Auto-layout: the button above a selection, the main menu, the shortcuts and the palette tidy a
 * board top to bottom or left to right; diagrams from code get the direction in their code too.
 */

const SHOTS = process.env.SHOTS; // folder for screenshots while developing (and for the PR)
const shot = async (page: Page, name: string) => SHOTS && (await page.screenshot({ path: `${SHOTS}/${test.info().project.name}-${name}.png` }));

type El = { id: string; type: string; x: number; y: number; width: number; height: number; text: string; startBinding?: { elementId: string } | null; endBinding?: { elementId: string } | null; points?: [number, number][] };
const STORE = '/src/store/store.ts';
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Mod = any;

const board = (app: Page) =>
  app.evaluate(async (path) => {
    const s = ((await import(/* @vite-ignore */ path)) as Mod).useStore.getState();
    return { elements: s.elements as El[], past: s.past.length as number, code: s.code as string };
  }, STORE);

/** A hand-drawn flowchart, jumbled: Start → Check → (Yes | No), Yes → Done; fitted to the screen. */
async function seedJumble(app: Page) {
  await app.evaluate(async () => {
    const { useStore } = (await import(/* @vite-ignore */ String('/src/store/store.ts'))) as Mod;
    const { createElement } = (await import(/* @vite-ignore */ String('/src/lib/element.ts'))) as Mod;
    const { updateBoundArrows } = (await import(/* @vite-ignore */ String('/src/lib/geometry.ts'))) as Mod;
    const { zoomToFit } = (await import(/* @vite-ignore */ String('/src/lib/viewport.ts'))) as Mod;
    const box = (id: string, x: number, y: number) => createElement('rectangle', { id, x, y, width: 140, height: 64, text: id, roughness: 0 });
    const link = (id: string, a: string, b: string) => createElement('arrow', { id, x: 0, y: 0, points: [[0, 0], [1, 1]], startBinding: { elementId: a }, endBinding: { elementId: b }, endArrowhead: 'arrow', roughness: 0 });
    const els = updateBoundArrows([
      box('Start', 520, 330),
      box('Check', 40, 40),
      box('Yes', 700, -60),
      box('No', 160, 420),
      box('Done', -240, 260),
      link('e1', 'Start', 'Check'),
      link('e2', 'Check', 'Yes'),
      link('e3', 'Check', 'No'),
      link('e4', 'Yes', 'Done'),
    ]);
    useStore.getState().set({ elements: els, selectedIds: [] });
    zoomToFit(els);
  });
  await expect(app.locator('.welcome')).toHaveCount(0);
}

const centre = (e: El) => [e.x + e.width / 2, e.y + e.height / 2];
const byText = (els: El[], text: string) => els.find((e) => e.text === text && e.type !== 'arrow')!;

function overlapping(els: El[]) {
  const boxes = els.filter((e) => e.type !== 'arrow');
  for (let i = 0; i < boxes.length; i++)
    for (let j = i + 1; j < boxes.length; j++) {
      const [a, b] = [boxes[i], boxes[j]];
      if (a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height) return [a.text, b.text];
    }
  return null;
}

/** Each arrow still joins the shapes it joined, and its ends sit at their outlines. */
function expectConnected(els: El[]) {
  const m = new Map(els.map((e) => [e.id, e]));
  const gap = (p: [number, number], e: El) => Math.hypot(Math.max(e.x - p[0], 0, p[0] - e.x - e.width), Math.max(e.y - p[1], 0, p[1] - e.y - e.height));
  for (const a of els.filter((e) => e.type === 'arrow')) {
    const pts = a.points!.map(([x, y]) => [a.x + x, a.y + y] as [number, number]);
    expect(gap(pts[0], m.get(a.startBinding!.elementId)!)).toBeLessThan(10);
    expect(gap(pts[pts.length - 1], m.get(a.endBinding!.elementId)!)).toBeLessThan(10);
  }
}

async function expectOrder(app: Page, axis: 0 | 1, chain: string[][]) {
  await expect
    .poll(async () => {
      const els = (await board(app)).elements;
      // and settled: shapes glide into place, and cross each other on the way
      return chain.every((pair) => centre(byText(els, pair[0]))[axis] < centre(byText(els, pair[1]))[axis]) && !overlapping(els);
    })
    .toBe(true);
}
const DOWN = [['Start', 'Check'], ['Check', 'Yes'], ['Check', 'No'], ['Yes', 'Done']];

test.describe('auto-layout', () => {
  test('tidies a selection top to bottom from the button above it, as one undo step', async ({ app }) => {
    await seedJumble(app);
    await shot(app, 'auto-layout-before');
    const pastBefore = (await board(app)).past;
    await app.evaluate(async (path) => {
      const s = ((await import(/* @vite-ignore */ path)) as Mod).useStore.getState();
      s.set({ selectedIds: s.elements.map((e: El) => e.id), tool: 'selection' });
    }, STORE);

    const button = app.getByTestId('auto-layout');
    await expect(button).toBeVisible();
    await expect(button).toHaveAttribute('aria-haspopup', 'menu');
    await button.click();
    const menu = app.getByRole('menu', { name: en['canvas.autoLayout'] });
    await expect(menu).toBeVisible();
    await expect(menu.getByRole('menuitem')).toHaveCount(3);
    await shot(app, 'auto-layout-menu');
    await menu.getByRole('menuitem', { name: en['canvas.layoutVertical'] }).click();
    await expect(menu).toHaveCount(0);

    await expectOrder(app, 1, DOWN);
    const after = await board(app);
    expect(overlapping(after.elements)).toBeNull();
    expectConnected(after.elements);
    expect(after.past).toBe(pastBefore + 1);
    // the selection stays, so the bar stays for another go
    await expect(button).toBeVisible();
    await app.evaluate(async (path) => ((await import(/* @vite-ignore */ path)) as Mod).useStore.getState().set({ selectedIds: [] }), STORE);
    await shot(app, 'auto-layout-after-vertical');

    // one undo puts everything back where it was
    await app.evaluate(async (path) => ((await import(/* @vite-ignore */ path)) as Mod).useStore.getState().undo(), STORE);
    const undone = (await board(app)).elements;
    expect(centre(byText(undone, 'Check'))).toEqual([40 + 70, 40 + 32]);
  });

  test('tidies the whole board left to right with ⌥⇧H, and from the palette', async ({ app }) => {
    await seedJumble(app);
    await app.keyboard.press('Alt+Shift+H');
    await expectOrder(app, 0, DOWN);
    const els = (await board(app)).elements;
    expect(overlapping(els)).toBeNull();
    expectConnected(els);
    await shot(app, 'auto-layout-after-horizontal');

    // the palette runs the same action
    await app.keyboard.press('ControlOrMeta+Shift+P');
    await app.keyboard.type('auto-layout top');
    const palette = app.getByRole('dialog', { name: 'Command palette' });
    await expect(palette.getByRole('option').first()).toContainText(en['action.layout.vertical']);
    await expect(palette.getByRole('option').first().locator('.kbd-chip')).toHaveCount(1);
    await app.keyboard.press('Enter');
    await expectOrder(app, 1, DOWN);
  });

  test('writes the direction into a diagram’s code, from the main menu', async ({ app }) => {
    await app.evaluate(async () => {
      const { applyCode } = (await import(/* @vite-ignore */ String('/src/dsl/apply.ts'))) as Mod;
      await applyCode('flowchart LR\n  A[Sign up] --> B[Verify email] --> C[Choose plan] --> D[Start trial]', false, 'replace');
    });
    const codeOf = () =>
      app.evaluate(async () => {
        const { useStore } = (await import(/* @vite-ignore */ String('/src/store/store.ts'))) as Mod;
        const { diagramCode, diagramIds } = (await import(/* @vite-ignore */ String('/src/dsl/diagrams.ts'))) as Mod;
        const s = useStore.getState();
        return diagramCode(s.elements, diagramIds(s.elements)[0], s.code) as string;
      });
    await expect.poll(codeOf).toContain('flowchart LR');
    await shot(app, 'auto-layout-code-before');

    await openMenu(app);
    await menuRow(app, en['canvas.autoLayout']).click();
    await app.locator('.menu-item').filter({ hasText: en['canvas.layoutVertical'] }).click();
    await expect.poll(codeOf).toBe('flowchart TD\n  A[Sign up] --> B[Verify email] --> C[Choose plan] --> D[Start trial]');
    await expectOrder(app, 1, [['Sign up', 'Verify email'], ['Verify email', 'Choose plan'], ['Choose plan', 'Start trial']]);
    await app.evaluate(async () => {
      const { zoomToFit } = (await import(/* @vite-ignore */ String('/src/lib/viewport.ts'))) as Mod;
      zoomToFit();
    });
    if (SHOTS) await app.waitForTimeout(800); // the zoom glides
    await shot(app, 'auto-layout-code-after');
  });

  test('Auto from the bottom bar keeps the way the board flows, only tidied', async ({ app }) => {
    await seedJumble(app);
    await app.keyboard.press('Alt+Shift+H');
    await expectOrder(app, 0, DOWN);
    // jumble one shape, then tidy with Auto: it stays left to right
    await app.evaluate(async (path) => {
      const s = ((await import(/* @vite-ignore */ path)) as Mod).useStore.getState();
      s.set({ elements: s.elements.map((e: El) => (e.text === 'No' ? { ...e, y: e.y + 260 } : e)) });
    }, STORE);
    const button = app.getByTestId('bar-auto-layout');
    await expect(button).toBeVisible();
    await button.click();
    const menu = app.getByRole('menu', { name: en['canvas.autoLayout'] });
    await expect(menu.getByRole('menuitem')).toHaveCount(3);
    // it opens above the bar, inside the screen
    const [b, m] = [(await button.boundingBox())!, (await menu.boundingBox())!];
    expect(m.y + m.height).toBeLessThanOrEqual(b.y + 1);
    expect(m.y).toBeGreaterThanOrEqual(0);
    await shot(app, 'auto-layout-bar-menu');
    await menu.getByRole('menuitem', { name: en['canvas.layoutAuto'] }).click();
    await expect(app.getByText(en['canvas.layoutAutoDone'])).toBeVisible();
    await expectOrder(app, 0, DOWN);
    expectConnected((await board(app)).elements);
  });

  test('says so when there is nothing to lay out', async ({ app }) => {
    await app.keyboard.press('Alt+Shift+V');
    // an empty board: the action isn't available, so nothing happens and nothing is recorded
    expect((await board(app)).past).toBe(0);
    await app.evaluate(async () => {
      const { useStore } = (await import(/* @vite-ignore */ String('/src/store/store.ts'))) as Mod;
      const { createElement } = (await import(/* @vite-ignore */ String('/src/lib/element.ts'))) as Mod;
      useStore.getState().set({ elements: [createElement('rectangle', { x: 0, y: 0, width: 50, height: 50 })] });
    });
    await app.keyboard.press('Alt+Shift+V');
    await expect(app.getByText(en['canvas.layoutNothing'])).toBeVisible();
  });

  test('works with a finger: 44 px targets, the menu kept on screen', async ({ app }) => {
    test.skip(!(await isTouch(app)), 'touch screens only');
    await seedJumble(app);
    await app.evaluate(async (path) => {
      const s = ((await import(/* @vite-ignore */ path)) as Mod).useStore.getState();
      s.set({ selectedIds: s.elements.map((e: El) => e.id), tool: 'selection' });
    }, STORE);
    const button = app.getByTestId('auto-layout');
    await button.scrollIntoViewIfNeeded();
    const b = (await button.boundingBox())!;
    expect(b.width).toBeGreaterThanOrEqual(44);
    expect(b.height).toBeGreaterThanOrEqual(44);
    await button.tap();
    const menu = app.getByRole('menu', { name: en['canvas.autoLayout'] });
    await expect(menu).toBeVisible();
    const vp = app.viewportSize()!;
    const m = (await menu.boundingBox())!;
    expect(m.x).toBeGreaterThanOrEqual(0);
    expect(m.x + m.width).toBeLessThanOrEqual(vp.width);
    for (const item of await menu.getByRole('menuitem').all()) expect((await item.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await shot(app, 'auto-layout-touch-menu');
    await menu.getByRole('menuitem', { name: en['canvas.layoutHorizontal'] }).tap();
    await expectOrder(app, 0, DOWN);
    expectConnected((await board(app)).elements);
  });

  test('right to left: the menu opens under the button, in Arabic', async ({ app }) => {
    await openMenu(app);
    await app.getByTestId('language-select').selectOption('ar');
    await expect(app.locator('html')).toHaveAttribute('dir', 'rtl');
    await app.keyboard.press('Escape');
    await seedJumble(app);
    await app.evaluate(async (path) => {
      const s = ((await import(/* @vite-ignore */ path)) as Mod).useStore.getState();
      s.set({ selectedIds: s.elements.map((e: El) => e.id), tool: 'selection' });
    }, STORE);
    const button = app.getByTestId('auto-layout');
    await expect(button).toHaveAttribute('title', ar['canvas.autoLayout']!);
    await button.click();
    const menu = app.getByRole('menu', { name: ar['canvas.autoLayout'] });
    await expect(menu.getByRole('menuitem').first()).toContainText(ar['canvas.layoutAuto']!);
    await expect(menu.getByRole('menuitem').nth(1)).toContainText(ar['canvas.layoutVertical']!);
    const bb = (await button.boundingBox())!;
    const mb = (await menu.boundingBox())!;
    const vp = app.viewportSize()!;
    expect(mb.x).toBeGreaterThanOrEqual(0);
    expect(mb.x + mb.width).toBeLessThanOrEqual(vp.width);
    // its right edge lines up with the button's, unless the screen's edge is in the way
    if (bb.x + bb.width - mb.width > 8) expect(Math.abs(mb.x + mb.width - (bb.x + bb.width))).toBeLessThan(2);
    await shot(app, 'auto-layout-rtl-menu');
    await menu.getByRole('menuitem').nth(1).click();
    await expectOrder(app, 1, DOWN);
  });
});
