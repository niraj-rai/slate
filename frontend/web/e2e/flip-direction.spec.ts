import { test, expect, isTouch } from './fixtures';
import type { Locator, Page } from '@playwright/test';

type Conn = { type: string; x: number; points: [number, number][]; startBinding?: { elementId: string } | null; endBinding?: { elementId: string } | null; startArrowhead?: string; endArrowhead?: string };
/** Set FLIP_SHOTS=<dir> to save screenshots of the panel and the arrow before and after the flip. */
const shot = async (page: Page, name: string) => {
  if (process.env.FLIP_SHOTS) await page.screenshot({ path: `${process.env.FLIP_SHOTS}/${name}-${page.viewportSize()!.width}.png` });
};
const selected = (page: Page) => page.evaluate(() => (window as unknown as { __xd: { selected(): Conn | null } }).__xd.selected());

/** Builds a diagram from code: "Alpha > Beta" is one arrow bound from Alpha to Beta. */
async function draw(page: Page, code: string) {
  await page.keyboard.press('ControlOrMeta+k');
  const content = page.locator('.code-panel .cm-content');
  await expect(content).toBeVisible();
  await content.click();
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.press('Delete');
  await page.keyboard.insertText(code);
  await page.keyboard.press('ControlOrMeta+Enter');
  await expect(page.locator('.scene [data-id]').first()).toBeAttached({ timeout: 45_000 });
  await page.waitForTimeout(700);
  await page.locator('.code-panel button[aria-label="Close"]').click();
  await expect(page.locator('.code-panel')).toHaveCount(0);
}

const shape = (page: Page, label: string) => page.locator('.scene [data-id]').filter({ has: page.locator('text', { hasText: label }) }).first();

/** The style panel: on phones and tablets it opens as a sheet from the selection's toolbar. */
async function openPanel(page: Page): Promise<Locator> {
  const panel = page.locator('.style-panel');
  if ((page.viewportSize()!.width <= 900 || (await isTouch(page))) && !(await panel.isVisible())) {
    await page.locator('.quick-toolbar').locator('[title="Style"], [data-tip="Style"]').first().click();
  }
  await expect(panel).toBeVisible();
  return panel;
}

test('flips an arrow from A→B to B→A with the swap button, Shift+F and undo', async ({ app }) => {
  await draw(app, 'Alpha > Beta');
  await app.keyboard.press('Escape');
  const alpha = (await shape(app, 'Alpha').getAttribute('data-id'))!;
  const beta = (await shape(app, 'Beta').getAttribute('data-id'))!;

  const a = (await shape(app, 'Alpha').boundingBox())!;
  const b = (await shape(app, 'Beta').boundingBox())!;

  // the arrow runs straight between the two boxes: select it at its middle
  await app.mouse.click((a.x + a.width / 2 + b.x + b.width / 2) / 2, (a.y + a.height / 2 + b.y + b.height / 2) / 2);
  await expect.poll(async () => (await selected(app))?.type).toBe('arrow');
  const before = (await selected(app))!;
  expect(before.startBinding?.elementId).toBe(alpha);
  expect(before.endBinding?.elementId).toBe(beta);
  expect(before.endArrowhead).not.toBe('none');
  expect(before.startArrowhead ?? 'none').toBe('none');

  const panel = await openPanel(app);
  const flip = panel.getByRole('button', { name: 'Flip direction' });
  await expect(flip).toBeVisible();
  // the button sits between the start and end arrowhead lists
  const [start, end, btn] = await Promise.all([panel.getByLabel('Start arrowhead').boundingBox(), panel.getByLabel('End arrowhead').boundingBox(), flip.boundingBox()]);
  expect(btn!.x).toBeGreaterThan(start!.x + start!.width);
  expect(btn!.x + btn!.width).toBeLessThan(end!.x);
  expect(btn!.width).toBeGreaterThanOrEqual(24);
  await shot(app, 'before');
  await flip.click();
  await shot(app, 'after');

  const after = (await selected(app))!;
  expect(after.startBinding?.elementId).toBe(beta);
  expect(after.endBinding?.elementId).toBe(alpha);
  // the arrowhead stays on the end, which is now at Alpha: the arrow points left, at Alpha
  expect(after.endArrowhead).toBe(before.endArrowhead);
  expect(after.startArrowhead ?? 'none').toBe('none');
  const headX = (c: Conn) => c.x + c.points.at(-1)![0];
  const tailX = (c: Conn) => c.x + c.points[0][0];
  expect(headX(before)).toBeGreaterThan(tailX(before));
  expect(headX(after)).toBeLessThan(tailX(after));
  expect(headX(after)).toBeCloseTo(tailX(before), 0);

  // one undo puts it back; Shift+F flips it again
  await app.keyboard.press('ControlOrMeta+z');
  await expect.poll(async () => (await selected(app))?.startBinding?.elementId).toBe(alpha);
  await app.keyboard.press('Shift+F');
  await expect.poll(async () => (await selected(app))?.startBinding?.elementId).toBe(beta);
  // Shift+F flipped: it didn't switch to the frame tool
  await expect.poll(async () => (await selected(app))?.type).toBe('arrow');

  // a shape and the arrow together: no flip button
  await app.keyboard.press('ControlOrMeta+a');
  await expect(app.locator('.style-panel').getByRole('button', { name: 'Flip direction' })).toHaveCount(0);
  await expect(app.locator('.style-panel').getByLabel('Start arrowhead')).toBeVisible();
});
