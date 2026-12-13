import { test, expect, drawRectangle, isTouch } from './fixtures';
import type { Locator, Page } from '@playwright/test';

/** Builds a diagram from code: generated boxes have sharp corners. */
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

/** Clicks the middle of the drawn element whose label is `label`. */
async function clickLabel(page: Page, label: string) {
  const box = (await page.locator('.scene [data-id]').filter({ has: page.locator('text', { hasText: label }) }).first().boundingBox())!;
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
}

const compactScreen = async (page: Page) => page.viewportSize()!.width <= 900 || (await isTouch(page));

/** The style panel: on phones and tablets it opens as a sheet from the selection's toolbar. */
async function openPanel(page: Page): Promise<Locator> {
  const panel = page.locator('.style-panel');
  if (await compactScreen(page)) {
    if (!(await panel.isVisible())) await page.locator('.quick-toolbar').locator('[title="Style"], [data-tip="Style"]').first().click();
  }
  await expect(panel).toBeVisible();
  return panel;
}

const quick = (page: Page) => page.locator('.quick-toolbar');
const sceneText = (page: Page) => page.locator('.scene text').first();

/** Writes a text box in the middle of the screen and leaves it selected. */
async function writeText(page: Page, words: string) {
  await page.locator('.canvas-container').focus();
  await page.keyboard.press('t');
  const vp = page.viewportSize()!;
  await page.mouse.click(vp.width / 2 - 40, vp.height / 2 - 60);
  await expect(page.locator('.text-editor')).toBeVisible();
  await page.keyboard.type(words);
  await page.keyboard.press('Escape');
  await expect(page.locator('.text-editor')).toHaveCount(0);
  await expect(quick(page)).toBeVisible();
}

test.describe('Edges', () => {
  test('shows a generated box as sharp, and a mixed selection as mixed', async ({ app }) => {
    await draw(app, 'Alpha > Beta');
    await app.keyboard.press('Escape');
    await clickLabel(app, 'Alpha');
    const panel = await openPanel(app);
    const edges = panel.getByRole('group', { name: /^Edges/ });
    await expect(edges.getByRole('button', { name: 'Sharp' })).toHaveAttribute('aria-pressed', 'true');
    await expect(edges.getByRole('button', { name: 'Round' })).toHaveAttribute('aria-pressed', 'false');

    // make Alpha round, then select everything: one sharp box and one round one
    await edges.getByRole('button', { name: 'Round' }).click();
    await expect(edges.getByRole('button', { name: 'Round' })).toHaveAttribute('aria-pressed', 'true');
    await app.locator('.canvas-container').focus();
    await app.keyboard.press('ControlOrMeta+a');
    const both = await openPanel(app);
    const mixed = both.getByRole('group', { name: /^Edges · Mixed/ });
    await expect(mixed).toBeVisible();
    await expect(mixed.getByRole('button', { name: 'Sharp' })).toHaveAttribute('aria-pressed', 'false');
    await expect(mixed.getByRole('button', { name: 'Round' })).toHaveAttribute('aria-pressed', 'false');
  });
});

test.describe('text quick actions', () => {
  test('format a text box from the toolbar above it', async ({ app }) => {
    await writeText(app, 'Big title');
    const bar = quick(app);
    const toolbarText = bar.getByRole('group', { name: 'Text formatting' });
    await expect(toolbarText).toBeVisible();

    await toolbarText.getByRole('button', { name: 'Bold' }).click();
    await expect(sceneText(app)).toHaveAttribute('font-weight', '700');
    await expect(toolbarText.getByRole('button', { name: 'Bold' })).toHaveAttribute('aria-pressed', 'true');
    await toolbarText.getByRole('button', { name: 'Italic' }).click();
    await expect(sceneText(app)).toHaveAttribute('font-style', 'italic');
    await toolbarText.getByRole('button', { name: 'Underline' }).click();
    await toolbarText.getByRole('button', { name: 'Strikethrough' }).click();
    await expect(app.locator('.scene [data-text-decoration] line')).toHaveCount(2);

    await toolbarText.getByTestId('font-size').selectOption('40');
    await expect(sceneText(app)).toHaveAttribute('font-size', '40');

    const color = toolbarText.getByTestId('text-color');
    await color.click();
    await expect(color).toHaveAttribute('aria-expanded', 'true');
    const swatch = app.locator('.qt-color-pop .swatch').nth(3);
    const hex = (await swatch.getAttribute('title'))!;
    await swatch.click();
    await expect(sceneText(app)).toHaveAttribute('fill', hex);
    await expect(app.locator('.qt-color-pop')).toHaveCount(0);
    // Escape closes the palette and returns to its button
    await color.click();
    await app.keyboard.press('Escape');
    await expect(app.locator('.qt-color-pop')).toHaveCount(0);
    await expect(color).toBeFocused();
  });

  test('keyboard shortcuts format the selection, the text being edited, and from the command palette', async ({ app }) => {
    await writeText(app, 'Heading');
    await app.locator('.canvas-container').focus();
    await app.keyboard.press('ControlOrMeta+b');
    await expect(sceneText(app)).toHaveAttribute('font-weight', '700');
    await app.keyboard.press('ControlOrMeta+u');
    await expect(app.locator('.scene [data-text-decoration] line')).toHaveCount(1);

    // while editing: the editor shows the format and ⌘I applies it
    await app.keyboard.press('Enter');
    const editor = app.locator('.text-editor');
    await expect(editor).toBeVisible();
    await expect(editor).toHaveCSS('font-weight', '700');
    await app.keyboard.press('ControlOrMeta+i');
    await expect(editor).toHaveCSS('font-style', 'italic');
    await app.keyboard.press('Escape');
    await expect(sceneText(app)).toHaveAttribute('font-style', 'italic');

    await app.keyboard.press('ControlOrMeta+Shift+p');
    await app.keyboard.type('Strikethrough');
    await app.keyboard.press('Enter');
    await expect(app.locator('.scene [data-text-decoration] line')).toHaveCount(2);
  });

  test('labelled shapes get the text actions and a separate text colour', async ({ app }) => {
    await draw(app, 'Gateway');
    await app.keyboard.press('Escape');
    await clickLabel(app, 'Gateway');
    const toolbarText = quick(app).getByRole('group', { name: 'Text formatting' });
    await expect(toolbarText).toBeVisible();
    await toolbarText.getByRole('button', { name: 'Bold' }).click();
    const label = app.locator('.scene text', { hasText: 'Gateway' });
    await expect(label).toHaveAttribute('font-weight', '700');
    // the same controls are in the panel's Text group
    const panel = await openPanel(app);
    const format = panel.getByRole('group', { name: 'Format' });
    await expect(format.getByRole('button', { name: 'Bold' })).toHaveAttribute('aria-pressed', 'true');
    await format.getByRole('button', { name: 'Italic' }).click();
    await expect(label).toHaveAttribute('font-style', 'italic');
    const colours = panel.getByRole('group', { name: /^Text color/ });
    const swatch = colours.locator('.swatch').nth(3);
    const hex = (await swatch.getAttribute('aria-label'))!;
    await swatch.click();
    await expect(label).toHaveAttribute('fill', hex);
  });
});

test.describe('panel layout', () => {
  test('groups collapse with the keyboard and stay as left after a reload', async ({ app }) => {
    await drawRectangle(app);
    const panel = await openPanel(app);
    const text = panel.getByRole('button', { name: 'Text', exact: true });
    await expect(text).toHaveAttribute('aria-expanded', 'true');
    await expect(panel.getByRole('group', { name: /^Font size/ })).toBeVisible();
    await text.focus();
    await app.keyboard.press('Enter');
    await expect(text).toHaveAttribute('aria-expanded', 'false');
    await expect(panel.getByRole('group', { name: /^Font size/ })).toHaveCount(0);
    // the group headings are headings, for moving through the panel with a screen reader
    await expect(panel.getByRole('heading', { name: 'Style', level: 3 })).toBeVisible();

    await app.reload();
    await expect(app.locator('.toolbar')).toBeVisible();
    await drawRectangle(app);
    const again = await openPanel(app);
    await expect(again.getByRole('button', { name: 'Text', exact: true })).toHaveAttribute('aria-expanded', 'false');
    await again.getByRole('button', { name: 'Text', exact: true }).click();
    await expect(again.getByRole('group', { name: /^Font size/ })).toBeVisible();
  });

  test('fits without sideways scrolling, with position and size fields in pairs', async ({ app }) => {
    await drawRectangle(app);
    const panel = await openPanel(app);
    const overflow = await panel.evaluate((el) => el.scrollWidth - el.clientWidth);
    expect(overflow).toBeLessThanOrEqual(1);
    if (!(await compactScreen(app))) expect((await panel.boundingBox())!.width).toBeGreaterThanOrEqual(250);

    const field = (name: string) => panel.getByRole('spinbutton', { name: new RegExp(`^${name}`) });
    await field('X').scrollIntoViewIfNeeded();
    const top = async (name: string) => (await field(name).boundingBox())!.y;
    expect(Math.abs((await top('X')) - (await top('Y')))).toBeLessThan(2);
    expect(Math.abs((await top('Width')) - (await top('Height')))).toBeLessThan(2);
    expect(await top('Width')).toBeGreaterThan(await top('X'));
    // W and H are shown, as short as X and Y, so the four boxes line up; their names stay whole
    await expect(panel.locator('.geo-field[title="Width"] span')).toHaveText('W');
    await expect(panel.locator('.geo-field[title="Height"] span')).toHaveText('H');
    const left = async (name: string) => (await field(name).boundingBox())!.x;
    expect(Math.abs((await left('X')) - (await left('Width')))).toBeLessThan(2);
    expect(Math.abs((await left('Y')) - (await left('Height')))).toBeLessThan(2);

    const slider = panel.getByRole('slider', { name: 'Angle' });
    await slider.fill('90');
    await expect(field('Angle')).toHaveValue('90');
    const angle = await app.evaluate(() => (window as unknown as { __xd: { selected(): { angle: number } } }).__xd.selected().angle);
    expect(angle).toBeCloseTo(Math.PI / 2, 3);
  });
});
