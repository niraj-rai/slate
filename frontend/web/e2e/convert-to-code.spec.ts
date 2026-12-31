import type { Page } from '@playwright/test';
import { test, expect } from './fixtures';

/**
 * "Convert to code" (src/lib/convertToCode.ts, src/dsl/toCode.ts): a diagram drawn by hand, with
 * the shape tools and the arrow tool, is written as diagram code in the code panel, shown as Mermaid
 * too, and redrawn from the code in its place. The right-click menu runs it on desktop, the command
 * palette on phones. Set CONVERT_SHOTS to a folder to keep screenshots.
 */

type Point = [number, number];
type El = { id: string; type: string; text: string; x: number; y: number; startBinding?: { elementId: string } | null; endBinding?: { elementId: string } | null; meta?: Record<string, unknown> };

const shot = async (app: Page, name: string) => {
  if (process.env.CONVERT_SHOTS) await app.screenshot({ path: `${process.env.CONVERT_SHOTS}/${name}-${app.viewportSize()!.width}.png` });
};

const elements = (app: Page) =>
  app.evaluate(async (path) => {
    const { useStore } = (await import(/* @vite-ignore */ path)) as { useStore: { getState(): { elements: El[] } } };
    return useStore.getState().elements;
  }, '/src/store/store.ts');

async function drag(app: Page, [x1, y1]: Point, [x2, y2]: Point) {
  await app.mouse.move(x1, y1);
  await app.mouse.down();
  await app.mouse.move((x1 + x2) / 2, (y1 + y2) / 2, { steps: 4 });
  await app.mouse.move(x2, y2, { steps: 4 });
  await app.mouse.up();
}

/** Draws a shape with its tool's key, centred on a point, and writes its label. */
async function drawShape(app: Page, key: string, [x, y]: Point, label: string, w = 120, h = 60) {
  await app.locator('.canvas-container').focus();
  await app.keyboard.press(key);
  await drag(app, [x - w / 2, y - h / 2], [x + w / 2, y + h / 2]);
  await app.mouse.dblclick(x, y);
  await expect(app.locator('.text-editor')).toBeFocused();
  await app.keyboard.type(label);
  await app.keyboard.press('Escape');
  await expect(app.locator('.text-editor')).toHaveCount(0);
  await app.keyboard.press('Escape');
}

async function drawArrow(app: Page, from: Point, to: Point) {
  await app.locator('.canvas-container').focus();
  await app.keyboard.press('a');
  await drag(app, from, to);
  await app.keyboard.press('Escape');
}

test('draws shapes and arrows, converts them to code, and replaces the drawing from it', async ({ app }) => {
  const vp = app.viewportSize()!;
  const phone = vp.width < 600;
  // across on wide screens, down the middle on phones; clear of the screen's edges, where a drag scrolls
  // the board (the slower the machine, the further) and the arrows would miss the shapes
  const gap = Math.min(300, vp.width / 2 - 150);
  const at = (i: number): Point => (phone ? [vp.width / 2, 230 + i * 150] : [vp.width / 2 + (i - 1) * gap, vp.height / 2]);
  const [web, api, ok] = [at(0), at(1), at(2)];

  await drawShape(app, 'o', web, 'Web');
  await drawShape(app, 'r', api, 'API');
  await drawShape(app, 'd', ok, 'Ok', 130, 80);
  await drawArrow(app, web, api);
  await drawArrow(app, api, ok);
  // a text box beside the diagram, which the code leaves out
  await app.locator('.canvas-container').focus();
  await app.keyboard.press('t');
  await app.mouse.click(phone ? 40 : vp.width / 2 - 300, phone ? 680 : vp.height / 2 + 160);
  await expect(app.locator('.text-editor')).toBeFocused();
  await app.keyboard.type('draft');
  await app.keyboard.press('Escape');
  await app.keyboard.press('Escape');

  const drawn = await elements(app);
  const arrows = drawn.filter((e) => e.type === 'arrow');
  expect(arrows).toHaveLength(2);
  for (const a of arrows) expect(a.startBinding && a.endBinding).toBeTruthy();
  await shot(app, 'drawn');

  if (phone) {
    await app.keyboard.press('ControlOrMeta+Shift+P');
    await app.keyboard.type('convert to code');
    await expect(app.getByRole('dialog', { name: 'Command palette' }).getByRole('option').first()).toContainText('Convert to code');
    await app.keyboard.press('Enter');
  } else {
    await app.mouse.click(vp.width - 300, 120, { button: 'right' });
    await app.getByRole('menuitem', { name: 'Convert to code' }).click();
  }

  const banner = app.getByTestId('convert-banner');
  await expect(banner).toBeVisible();
  await expect(app.getByTestId('convert-summary')).toHaveText('Shapes: 3 · Connections: 2 · Groups: 0');
  await expect(app.getByTestId('convert-left-out')).toHaveText('Left out, and kept on the board as they are: Text boxes (1)');
  const code = app.locator('.code-panel .cm-content');
  // the code editor loads on its own, after the panel: give it time, as the code editor tests do
  await expect(code).toContainText(`direction ${phone ? 'down' : 'right'}`, { timeout: 15_000 });
  await expect(code).toContainText('Web [shape: ellipse]');
  await expect(code).toContainText('Ok [shape: diamond]');
  await expect(code).toContainText('Web > API');
  await expect(code).toContainText('API > Ok');
  await shot(app, 'converted');

  // the same diagram as Mermaid, and back
  await banner.getByRole('radio', { name: 'Mermaid' }).click();
  await expect(code).toContainText(`flowchart ${phone ? 'TD' : 'LR'}`);
  await expect(code).toContainText('n1 --> n2');
  await shot(app, 'mermaid');
  await banner.getByRole('radio', { name: 'Canvas' }).click();
  await expect(code).toContainText('Web > API');
  // nothing was drawn while the code was only shown
  expect((await elements(app)).length).toBe(drawn.length);

  await banner.getByRole('button', { name: 'Replace drawing' }).click();
  // the first diagram drawn loads the layout engine and the icons
  await expect(banner).toHaveCount(0, { timeout: 45_000 });
  await expect.poll(async () => (await elements(app)).filter((e) => e.meta?.source === 'code').length).toBeGreaterThan(0);
  const after = await elements(app);
  const diagram = after.filter((e) => e.meta?.source === 'code');
  expect(diagram.map((e) => e.text).filter(Boolean).sort()).toEqual(['API', 'Ok', 'Web']);
  const byId = new Map(after.map((e) => [e.id, e]));
  const conns = diagram.filter((e) => e.type === 'arrow').map((e) => `${byId.get(e.startBinding!.elementId)!.text}>${byId.get(e.endBinding!.elementId)!.text}`);
  expect(conns.sort()).toEqual(['API>Ok', 'Web>API']);
  // the text box stays, and nothing of the hand drawing does
  expect(after.some((e) => e.type === 'text' && e.text === 'draft')).toBe(true);
  for (const e of drawn.filter((d) => d.type !== 'text')) expect(byId.has(e.id)).toBe(false);
  // the panel now edits the diagram drawn
  await expect(code).toContainText('Web > API');
  await shot(app, 'replaced');

  // one undo brings the drawing back
  await app.locator('.canvas-container').focus();
  await app.keyboard.press('ControlOrMeta+z');
  await expect.poll(async () => (await elements(app)).map((e) => e.id).sort()).toEqual(drawn.map((e) => e.id).sort());
});

test('the code editor loads before the icons, which are big', async ({ app }) => {
  const asked: string[] = [];
  app.on('request', (r) => {
    if (/CodeEditor\.tsx|icons\.json/.test(r.url())) asked.push(r.url().includes('CodeEditor') ? 'editor' : 'icons');
  });
  // held back, so that icons asked for at the same time would come first
  await app.route(/\/src\/ui\/code\/CodeEditor\.tsx/, async (route) => {
    await new Promise((done) => setTimeout(done, 1500));
    asked.push('editor sent');
    await route.continue();
  });
  const vp = app.viewportSize()!;
  await drawShape(app, 'r', [vp.width / 2, vp.height / 2], 'API');
  await app.keyboard.press('ControlOrMeta+Shift+P');
  await app.keyboard.type('convert to code');
  await expect(app.getByRole('dialog', { name: 'Command palette' }).getByRole('option').first()).toContainText('Convert to code');
  await app.keyboard.press('Enter');
  await expect(app.locator('.code-panel .cm-content')).toContainText('API');
  await expect.poll(() => asked.includes('icons')).toBe(true);
  // (WebKit reports the held request more than once, so only the order counts)
  expect(asked).toContain('editor sent');
  expect(asked.indexOf('icons')).toBeGreaterThan(asked.indexOf('editor sent'));
});

test('says when there is nothing to convert', async ({ app }) => {
  await app.keyboard.press('ControlOrMeta+k');
  await app.getByTestId('convert-to-code').click();
  await expect(app.getByText('Nothing to convert: draw some shapes and arrows, or select them, first.')).toBeVisible();
  await expect(app.getByTestId('convert-banner')).toHaveCount(0);
});
