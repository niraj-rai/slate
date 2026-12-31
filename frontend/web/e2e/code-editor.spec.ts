import { test, expect, reloadApp } from './fixtures';
import type { Page } from '@playwright/test';

const SHOTS = process.env.SHOTS; // folder for screenshots while developing

async function openEditor(page: Page, code = '') {
  await page.keyboard.press('ControlOrMeta+k');
  const content = page.locator('.code-panel .cm-content');
  await expect(content).toBeVisible();
  await content.click();
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.press('Delete');
  if (code) await page.keyboard.insertText(code);
  return content;
}

/** Accepts the highlighted suggestion (the list ignores Enter for a moment after it opens). */
async function accept(page: Page) {
  await expect(page.locator('.cm-tooltip-autocomplete li[aria-selected]')).toBeVisible();
  await page.waitForTimeout(120);
  await page.keyboard.press('Enter');
}

const text = (page: Page) => page.evaluate(() => [...document.querySelectorAll('.code-panel .cm-line')].map((l) => l.textContent).join('\n'));
const shot = async (page: Page, name: string) => SHOTS && (await page.screenshot({ path: `${SHOTS}/${test.info().project.name}-${name}.png` }));

test.describe('diagram code editor', () => {
  test('suggests icon names with previews', async ({ app }) => {
    await openEditor(app, 'Cache [icon: ');
    await app.keyboard.type('redi');
    const list = app.locator('.cm-tooltip-autocomplete');
    await expect(list).toBeVisible({ timeout: 15_000 });
    await expect(list.locator('li').first()).toContainText('redis');
    await expect(list.locator('li svg.cm-icon-preview').first()).toBeVisible();
    await shot(app, 'icons');
    await accept(app);
    expect(await text(app)).toBe('Cache [icon: redis');
  });

  test('suggests properties, colours and box names', async ({ app }) => {
    await openEditor(app, 'Orders Service\nAPI ');
    const list = app.locator('.cm-tooltip-autocomplete');
    await app.keyboard.type('[co'); // the closing ] is added automatically
    await expect(list.locator('li').first()).toContainText('color');
    await accept(app);
    await app.keyboard.type('gre');
    await expect(list.locator('li').first()).toContainText('green');
    await expect(list.locator('.cm-swatch').first()).toBeVisible();
    await accept(app);
    await app.keyboard.press('End');
    await app.keyboard.insertText('\nAPI > ');
    await app.keyboard.type('Ord');
    await expect(list.locator('li').first()).toContainText('Orders Service');
    await shot(app, 'names');
    await accept(app);
    expect(await text(app)).toBe('Orders Service\nAPI [color: green]\nAPI > Orders Service');
  });

  test('points out problems and fixes them', async ({ app }) => {
    await openEditor(app, 'Database [icon: database]\nAPI [colr: blue]\nAPI -> Databse');
    const problems = app.locator('.code-problems .problem');
    await expect(problems).toHaveCount(2);
    await expect(problems.nth(0)).toContainText('Unknown property “colr”');
    await expect(problems.nth(1)).toContainText('isn’t an arrow');
    await expect(app.locator('.cm-lintRange-warning').first()).toBeVisible();
    await shot(app, 'problems');
    await problems.nth(0).getByRole('button', { name: 'Change to “color”' }).click();
    await problems.nth(0).getByRole('button', { name: 'Change to “>”' }).click();
    // now the misspelled name shows up
    await expect(problems).toHaveCount(1);
    await expect(problems.first()).toContainText('Did you mean “Database”');
    await problems.first().getByRole('button', { name: 'Change to “Database”' }).click();
    await expect(problems).toHaveCount(0);
    // fixes are applied from the list, which leaves the editor, so it's tidied up too
    expect(await text(app)).toBe('Database [icon: database]\nAPI [color: blue]\nAPI > Database\n');
  });

  test('formats the code', async ({ app }) => {
    await openEditor(app, 'TITLE: Shop\ngroup Backend[color:green]{\nAPI [icon:server]\n}\n\n\nUser  >   API');
    await app.getByRole('button', { name: 'Format code' }).click();
    await expect.poll(() => text(app)).toBe('title Shop\ngroup Backend [color: green] {\n  API [icon: server]\n}\n\nUser > API\n');
  });

  test('formats when leaving the editor and indents blocks while typing', async ({ app }) => {
    await openEditor(app, 'group Backend {');
    await app.keyboard.press('Enter');
    await app.keyboard.type('API');
    await app.keyboard.press('Enter');
    await app.keyboard.type('}');
    expect(await text(app)).toBe('group Backend {\n  API\n}');
    await app.keyboard.insertText('\nWeb  >   API');
    await app.locator('.code-panel header strong').click();
    await expect.poll(() => text(app)).toBe('group Backend {\n  API\n}\nWeb > API\n');
  });

  test('checks Mermaid code too', async ({ app }) => {
    await openEditor(app, 'flowchart LR\n  A -> B');
    const problem = app.locator('.code-problems .problem').first();
    await expect(problem).toContainText('Mermaid can’t read this line', { timeout: 15_000 });
    await shot(app, 'mermaid');
    await problem.getByRole('button', { name: 'Change “->” to “-->”' }).click();
    await expect(app.locator('.code-problems .problem')).toHaveCount(0, { timeout: 15_000 });
    expect(await text(app)).toBe('flowchart LR\n  A --> B\n');
  });
});

test.describe('side panel', () => {
  test('can be dragged wider and remembers it', async ({ app }) => {
    test.skip((app.viewportSize()?.width ?? 0) <= 900, 'the panel spans the screen on small screens');
    await app.keyboard.press('ControlOrMeta+k');
    const panel = app.locator('.code-panel');
    await expect(panel).toBeVisible();
    const before = (await panel.boundingBox())!;
    const handle = panel.getByRole('separator', { name: 'Resize panel' });
    const h = (await handle.boundingBox())!;
    const cx = h.x + h.width / 2;
    const cy = h.y + h.height / 2;
    await app.mouse.move(cx, cy);
    await app.mouse.down();
    await app.mouse.move(cx - 100, cy, { steps: 5 });
    await app.mouse.move(cx - 200, cy, { steps: 5 });
    await app.mouse.up();
    const after = (await panel.boundingBox())!;
    expect(after.width).toBeCloseTo(before.width + 200, 0);
    expect(after.x + after.width).toBeCloseTo(before.x + before.width, 0);
    await shot(app, 'wide-panel');

    // can't take over the whole board
    await app.mouse.move(after.x, cy);
    await app.mouse.down();
    await app.mouse.move(5, cy, { steps: 5 });
    await app.mouse.up();
    expect((await panel.boundingBox())!.width).toBeLessThanOrEqual(app.viewportSize()!.width * 0.6 + 1);

    await handle.dblclick();
    await expect.poll(async () => (await panel.boundingBox())!.width).toBeCloseTo(before.width, 0);
    await handle.focus();
    await app.keyboard.press('ArrowLeft');
    await reloadApp(app);
    await app.keyboard.press('ControlOrMeta+k');
    await expect.poll(async () => (await app.locator('.code-panel').boundingBox())?.width ?? 0).toBeCloseTo(before.width + 20, 0);
  });

  test('toolbar stays inside the panel at its narrowest', async ({ app }) => {
    test.skip((app.viewportSize()?.width ?? 0) <= 900, 'the panel spans the screen on small screens');
    await app.keyboard.press('ControlOrMeta+k');
    const handle = app.locator('.code-panel').getByRole('separator', { name: 'Resize panel' });
    await handle.focus();
    await app.keyboard.press('End'); // narrowest
    const toolbar = app.locator('.code-toolbar');
    const box = (await toolbar.boundingBox())!;
    for (const el of await toolbar.locator('select, .check').all()) {
      const b = (await el.boundingBox())!;
      expect(b.x + b.width).toBeLessThanOrEqual(box.x + box.width + 0.5);
    }
  });

  test('checkboxes use the app accent colour', async ({ app }) => {
    await app.keyboard.press('ControlOrMeta+k');
    const accent = await app.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--accent').trim());
    const box = app.locator('.code-toolbar input[type=checkbox]').first();
    expect(await box.evaluate((el) => getComputedStyle(el).accentColor)).toBe(await app.evaluate((c) => {
      const d = document.createElement('div');
      d.style.color = c;
      document.body.append(d);
      const v = getComputedStyle(d).color;
      d.remove();
      return v;
    }, accent));
  });
});
