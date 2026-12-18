import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { test, expect } from './fixtures';

/**
 * Diagram legends (src/lib/legend.ts, src/render/legendLayout.ts, src/ui/LegendEditor.tsx): made
 * from the diagram, placed with the tool or the palette, edited in the style panel, drawn in exports,
 * and written in diagram code. Runs on the desktop, tablet and phone projects. Set LEGEND_SHOTS to
 * a folder to keep screenshots.
 */

const STORE = '/src/store/store.ts';
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Store = { useStore: { getState(): any } };
type Item = { id: string; marker: string; name: string; desc?: string; fill?: string; stroke?: string; dash?: string; head?: boolean };
type El = { id: string; type: string; text: string; x: number; y: number; width: number; height: number; meta?: { source?: string }; legend?: { items: Item[]; title?: string; layout: string; detail: string; boxed: boolean } };

const elements = (app: Page) => app.evaluate(async (path) => ((await import(/* @vite-ignore */ path)) as Store).useStore.getState().elements as El[], STORE);
const legends = async (app: Page) => (await elements(app)).filter((e) => e.type === 'legend');
const legend = async (app: Page) => (await legends(app))[0];

async function shot(app: Page, name: string) {
  const dir = process.env.LEGEND_SHOTS;
  if (dir) await app.screenshot({ path: `${dir}/${name}-${test.info().project.name}.png` });
}

/** Draws diagram code on the board, as the code panel does. */
async function draw(app: Page, code: string) {
  await app.evaluate(
    async ([c, path]) => {
      const { applyCode } = (await import(/* @vite-ignore */ path)) as { applyCode: (code: string, sketch: boolean, mode: string) => Promise<unknown> };
      await applyCode(c, false, 'insert');
    },
    [code, '/src/dsl/apply.ts'] as const,
  );
  await expect(app.locator('.scene [data-id]').first()).toBeAttached();
}

const palette = (app: Page) => app.getByRole('dialog', { name: 'Command palette' });
async function runCommand(app: Page, name: string) {
  await app.locator('.canvas-container').focus();
  await app.keyboard.press('ControlOrMeta+Shift+P');
  await app.keyboard.type(name);
  await expect(palette(app).getByRole('option').first()).toContainText(name);
  await app.keyboard.press('Enter');
  await expect(palette(app)).toHaveCount(0);
  // the palette runs the command on the next animation frame, once it has gone (CommandPalette's
  // run): wait for that frame, which can come late (WebKit on Linux), before looking at the board
  await app.evaluate(() => new Promise<void>((done) => requestAnimationFrame(() => done())));
}

const DIAGRAM = `direction right
Start [shape: ellipse, color: green]
Check [shape: diamond, color: orange]
Work [color: blue]
Retry [color: blue]
Start > Check
Check > Work: yes
Check --> Retry: no`;

const editor = (app: Page) => app.getByTestId('legend-editor');
const item = (app: Page, n: number) => editor(app).locator('.lg-item').nth(n);

test.describe('diagram legends', () => {
  // drawing loads every icon set the first time, which takes a while on a busy machine
  test.describe.configure({ timeout: 180_000 });

  test('a legend made from the diagram: its items, the editor, undo and exports', async ({ app }) => {
    await draw(app, DIAGRAM);
    await app.evaluate(async (path) => ((await import(/* @vite-ignore */ path)) as Store).useStore.getState().set({ selectedIds: [] }), STORE);
    await runCommand(app, 'Insert legend');

    const l = await legend(app);
    // shapes and colours first, then lines; the most used first
    expect(l.legend!.items.map((i) => [i.marker, i.name])).toEqual([
      ['rectangle', 'Rectangle'],
      ['ellipse', 'Circle'],
      ['diamond', 'Diamond'],
      ['line', 'Arrow'],
      ['line', 'Dashed arrow'],
    ]);
    expect(l.legend!.items[4]).toMatchObject({ dash: 'dashed', head: true });
    expect(l.legend!.items[0].desc).toBe('For example: Work, Retry');
    // beside the diagram, selected, and drawn on the board
    const rest = (await elements(app)).filter((e) => e.type !== 'legend');
    expect(l.x).toBeGreaterThan(Math.max(...rest.map((e) => e.x + e.width)));
    await expect(app.locator(`svg.scene [data-id="${l.id}"] [data-legend-item]`)).toHaveCount(5);
    await expect(app.locator('#a11y-announcer')).toHaveText(/Legend made with 5 items/);

    // the editor: in the style panel, or the style sheet on touch screens
    await runCommand(app, 'Edit legend');
    await expect(editor(app)).toBeVisible();
    await expect(item(app, 0).locator('.lg-name')).toBeFocused();
    await app.keyboard.press('ControlOrMeta+a');
    await app.keyboard.type('Task');
    await item(app, 0).locator('.lg-desc').fill('Work someone does');
    await expect.poll(async () => (await legend(app)).legend!.items[0]).toMatchObject({ name: 'Task', desc: 'Work someone does' });
    await expect(app.locator(`svg.scene [data-id="${l.id}"]`)).toContainText('Task');
    await shot(app, 'editor');

    // move the first item down with its button, then back up with Alt+↑
    await item(app, 0).getByRole('button', { name: /^Move down/ }).click();
    await expect.poll(async () => (await legend(app)).legend!.items.map((i) => i.name).slice(0, 2)).toEqual(['Circle', 'Task']);
    await expect(app.locator('#a11y-announcer')).toHaveText(/Task moved to position 2/);
    await item(app, 1).locator('.lg-name').focus();
    await app.keyboard.press('Alt+ArrowUp');
    await expect.poll(async () => (await legend(app)).legend!.items[0].name).toBe('Task');

    // remove one, add one: the focus moves to what comes next
    await item(app, 1).getByRole('button', { name: /^Remove item/ }).click();
    await expect.poll(async () => (await legend(app)).legend!.items.map((i) => i.name)).toEqual(['Task', 'Diamond', 'Arrow', 'Dashed arrow']);
    await expect(item(app, 1).locator('.lg-name')).toBeFocused();
    await editor(app).getByTestId('legend-add').click();
    await expect(item(app, 4).locator('.lg-name')).toBeFocused();
    await expect(item(app, 4).locator('.lg-name')).toHaveValue('New item');

    // another indicator, and a line style
    await item(app, 4).locator('select[data-part="marker"]').selectOption('line');
    await item(app, 4).getByRole('button', { name: 'Dotted' }).click();
    await expect.poll(async () => (await legend(app)).legend!.items[4]).toMatchObject({ marker: 'line', dash: 'dotted' });

    // undo takes the steps back one at a time; the typing was one step
    await app.locator('.canvas-container').focus();
    for (let i = 0; i < 6; i++) await app.keyboard.press('ControlOrMeta+z');
    await expect.poll(async () => (await legend(app)).legend!.items.map((i) => i.name)).toEqual(['Task', 'Circle', 'Diamond', 'Arrow', 'Dashed arrow']);
    await app.keyboard.press('ControlOrMeta+z');
    await expect.poll(async () => (await legend(app)).legend!.items[0].desc).toBe('For example: Work, Retry');
    await app.keyboard.press('ControlOrMeta+z');
    await expect.poll(async () => (await legend(app)).legend!.items[0].name).toBe('Rectangle');

    // SVG export draws it, items and indicators included
    const svg = await app.evaluate(
      async ([id, paths]) => {
        const { exportSvg } = (await import(/* @vite-ignore */ paths[0])) as { exportSvg: (els: unknown[], o: object) => Promise<{ svg: string }> };
        const { useStore } = (await import(/* @vite-ignore */ paths[1])) as Store;
        return (await exportSvg(useStore.getState().elements.filter((e: { id: string }) => e.id === id), { background: true, dark: false })).svg;
      },
      [l.id, ['/src/lib/export.ts', STORE]] as const,
    );
    expect(svg.match(/data-legend-item/g)).toHaveLength(5);
    expect(svg).toContain('Dashed arrow');
    expect(svg).toContain('data-legend-box');
  });

  test('variants: detailed, side by side, plain; and they survive copy, paste and a reload', async ({ app }) => {
    await draw(app, DIAGRAM);
    await runCommand(app, 'Insert legend');
    await runCommand(app, 'Edit legend');
    const before = await legend(app);
    await editor(app).getByRole('button', { name: 'Detailed', exact: true }).click();
    await expect.poll(async () => (await legend(app)).legend!.detail).toBe('detailed');
    // descriptions show, so it grows
    expect((await legend(app)).height).toBeGreaterThan(before.height);
    await editor(app).getByRole('button', { name: 'Horizontal', exact: true }).click();
    await editor(app).getByRole('button', { name: 'Plain', exact: true }).click();
    await editor(app).getByTestId('legend-title').fill('Key');
    const l = await legend(app);
    expect(l.legend).toMatchObject({ layout: 'horizontal', detail: 'detailed', boxed: false, title: 'Key' });
    // side by side, its items share a row: it is wider than tall
    expect(l.width).toBeGreaterThan(l.height * 2);
    await expect(app.locator(`svg.scene [data-id="${l.id}"] [data-legend-box]`)).toHaveCount(0);
    await shot(app, 'horizontal-detailed');

    // copy and paste: a second legend with the same items
    await app.locator('.canvas-container').focus();
    await app.keyboard.press('ControlOrMeta+c');
    await app.keyboard.press('ControlOrMeta+v');
    await expect.poll(async () => (await legends(app)).length).toBe(2);
    const [a, b] = await legends(app);
    expect(b.legend!.items.map((i) => i.name)).toEqual(a.legend!.items.map((i) => i.name));

    // saved with the board
    await app.waitForTimeout(1200);
    await app.reload();
    await expect(app.locator('.toolbar')).toBeVisible();
    await expect.poll(async () => (await legends(app)).length).toBe(2);
    expect((await legend(app)).legend).toMatchObject({ layout: 'horizontal', detail: 'detailed', boxed: false, title: 'Key' });
  });

  test('the tool places one on an empty board; a double-click opens the editor at that item', async ({ app }) => {
    await app.locator('.canvas-container').focus();
    await app.keyboard.press('y');
    const vp = app.viewportSize()!;
    await app.mouse.click(vp.width / 2, vp.height / 2 + 40);
    const l = await legend(app);
    // nothing to make it from: an example of each kind of item, detailed
    expect(l.legend!.items.map((i) => i.marker)).toEqual(['rectangle', 'diamond', 'line', 'line', 'swatch']);
    expect(l.legend!.detail).toBe('detailed');
    expect(await app.evaluate(async (path) => ((await import(/* @vite-ignore */ path)) as Store).useStore.getState().tool, STORE)).toBe('selection');

    // double-click the third item on the board
    const third = app.locator(`svg.scene [data-id="${l.id}"] [data-legend-item="${l.legend!.items[2].id}"]`);
    const box = (await third.boundingBox())!;
    await app.mouse.dblclick(box.x + box.width / 2, box.y + Math.min(8, box.height / 2));
    await expect(item(app, 2).locator('.lg-name')).toBeFocused();
    await expect(item(app, 2).locator('.lg-name')).toHaveValue('Flow');

    // Enter on the selected legend opens the editor too, never the plain text editor
    await app.locator('.canvas-container').focus();
    await app.keyboard.press('Enter');
    await expect(app.locator('.text-editor')).toHaveCount(0);
    await expect(item(app, 0).locator('.lg-name')).toBeFocused();
  });

  test('diagram code draws a legend with the diagram, and redraws it with the code', async ({ app }) => {
    await draw(app, `${DIAGRAM}\nlegend [title: Key] {\n  Step [color: blue]: Something we do\n  Optional [line: dashed, arrow: yes]\n}`);
    const l = await legend(app);
    expect(l.meta?.source).toBe('code');
    expect(l.legend).toMatchObject({ title: 'Key', detail: 'detailed' });
    expect(l.legend!.items.map((i) => [i.marker, i.name])).toEqual([
      ['swatch', 'Step'],
      ['line', 'Optional'],
    ]);
    await expect(app.locator(`svg.scene [data-id="${l.id}"]`)).toContainText('Something we do');
  });

  test('the legend editor has no serious accessibility problems', async ({ app }) => {
    await draw(app, DIAGRAM);
    await runCommand(app, 'Insert legend');
    await runCommand(app, 'Edit legend');
    await expect(editor(app)).toBeVisible();
    const { violations } = await new AxeBuilder({ page: app }).include('[data-testid="legend-editor"]').withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
    const bad = violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`);
    expect(bad).toEqual([]);
    // items are a list, each named for a screen reader
    await expect(editor(app).getByRole('list')).toHaveAccessibleName('Items');
    await expect(editor(app).getByRole('listitem').first()).toHaveAccessibleName(/^Item 1: Rectangle/);
  });
});
