import { test, expect } from './fixtures';
import type { Page } from '@playwright/test';

/** A board with a frame, a shape with an icon, a cylinder, a diamond and arrow labels, from diagram code. */
const BOARD = `style sketch
direction right
group Specialist Agents {
  Planner [shape: diamond]
  Research Agent [icon: server]
}
Store [shape: cylinder]
Planner > Research Agent: final report
Research Agent > Store: a much longer arrow label here
`;

async function buildBoard(page: Page) {
  await page.keyboard.press('ControlOrMeta+k');
  const content = page.locator('.code-panel .cm-content');
  await content.click();
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.press('Delete');
  await page.keyboard.insertText(BOARD);
  await page.keyboard.press('ControlOrMeta+Enter');
  await expect(page.locator('svg.scene text', { hasText: 'Store' })).toBeAttached({ timeout: 15_000 });
  await page.locator('.code-panel').getByRole('button', { name: 'Close' }).first().click();
  await expect(page.locator('.code-panel')).toHaveCount(0);
  // nothing selected (so no style panel over the board), and the whole diagram in view
  await page.locator('.canvas-container').focus();
  await page.keyboard.press('Escape');
  await expect(page.locator('.style-panel')).toHaveCount(0);
  await page.keyboard.press('Shift+1');
  // and clear of the style panel, which slides in on the left when the first click selects something
  await page.keyboard.press('ControlOrMeta+-');
  await page.keyboard.press('ControlOrMeta+-');
}

/**
 * Where the drawn text was, and where the editor puts its first line: the editor's line box top plus
 * half the leading gives the top of the glyph box, which is what an SVG <text> box measures too.
 */
async function editorOffset(page: Page, label: string) {
  const text = page.locator('svg.scene text', { hasText: label }).first();
  const before = (await text.boundingBox())!;
  await page.mouse.dblclick(before.x + before.width / 2, before.y + before.height / 2);
  const editor = page.locator('.text-editor');
  await expect(editor).toBeFocused();
  await expect(editor).toHaveValue(label);
  const after = await editor.evaluate((t: HTMLTextAreaElement) => {
    const cs = getComputedStyle(t);
    const ctx = document.createElement('canvas').getContext('2d')!;
    ctx.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
    const m = ctx.measureText('Hg');
    const r = t.getBoundingClientRect();
    const lh = parseFloat(cs.lineHeight);
    return { glyphTop: r.top + (lh - m.fontBoundingBoxAscent - m.fontBoundingBoxDescent) / 2, left: r.left, centre: r.left + r.width / 2, align: cs.textAlign };
  });
  return {
    dy: after.glyphTop - before.y,
    dx: after.align === 'center' ? after.centre - (before.x + before.width / 2) : after.left - before.x,
    // drawn copies of this text still on the canvas while it's being edited
    drawn: await page.locator('svg.scene text', { hasText: label }).count(),
  };
}

test.describe('editing text on the canvas', () => {
  test('the editor opens exactly over the text, which is hidden underneath', async ({ app }) => {
    await buildBoard(app);
    for (const label of ['Specialist Agents', 'Planner', 'Research Agent', 'Store', 'final report', 'a much longer arrow label here']) {
      const { dy, dx, drawn } = await editorOffset(app, label);
      expect(Math.abs(dy), `${label}: moved ${dy.toFixed(1)}px vertically`).toBeLessThanOrEqual(2);
      expect(Math.abs(dx), `${label}: moved ${dx.toFixed(1)}px sideways`).toBeLessThanOrEqual(3);
      expect(drawn, `${label}: still drawn under the editor`).toBe(0);
      await app.keyboard.press('Escape');
      await expect(app.locator('.text-editor')).toHaveCount(0);
    }
  });

  test('an arrow label keeps its background while editing, so the line does not cross the text', async ({ app }) => {
    await buildBoard(app);
    const text = app.locator('svg.scene text', { hasText: 'final report' });
    const box = (await text.boundingBox())!;
    const id = await app.locator('svg.scene g[data-id]', { has: app.locator('text', { hasText: 'final report' }) }).getAttribute('data-id');
    const arrow = app.locator(`svg.scene g[data-id="${id}"]`);
    await app.mouse.dblclick(box.x + box.width / 2, box.y + box.height / 2);
    await expect(app.locator('.text-editor')).toBeFocused();
    await expect(arrow.locator('rect')).toHaveCount(1);
  });

  test('the text tool places a text box you can type into', async ({ app }) => {
    await app.keyboard.press('t');
    const vp = app.viewportSize()!;
    await app.mouse.click(vp.width / 2 - 100, vp.height - 200);
    const editor = app.locator('.text-editor');
    await expect(editor).toBeFocused();
    await app.keyboard.type('Hello there');
    await app.keyboard.press('Escape');
    await expect(app.locator('svg.scene text', { hasText: 'Hello there' })).toBeAttached();
  });
});
