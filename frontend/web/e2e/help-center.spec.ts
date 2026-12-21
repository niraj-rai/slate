import type { Page } from '@playwright/test';
import { test, expect } from './fixtures';

/**
 * Help's Diagram code, Diagram guide and Tips & tricks tabs: finding a kind of diagram, its
 * highlighted example, trying it in the code panel, and the tips.
 */

async function openHelp(page: Page, tab: 'syntax' | 'tips' | 'diagrams') {
  await page.keyboard.press('Shift+?');
  await expect(page.locator('.help-center')).toBeVisible();
  await page.locator(`[data-help-tab="${tab}"]`).click();
}

test.describe('Help: diagram code', () => {
  test('has a section for each kind of diagram, with an index, highlighted examples and syntax', async ({ app }) => {
    await openHelp(app, 'syntax');
    const guide = app.getByTestId('syntax-guide');
    for (const id of ['flowchart', 'sequence', 'erd', 'swimlane', 'architecture', 'class', 'state', 'mindmap', 'timeline', 'kanban', 'mermaid', 'animation', 'colors', 'icons'])
      await expect(guide.locator(`[data-syntax="${id}"]`)).toHaveCount(1);

    // the index jumps to a section and puts focus on it
    await guide.locator('[data-jump="kanban"]').click();
    const kanban = guide.locator('[data-syntax="kanban"]');
    await expect(kanban).toBeInViewport();
    await expect(kanban).toBeFocused();
    await expect(kanban.getByRole('heading', { name: 'Kanban board' })).toBeVisible();

    // keywords, names, arrows and options each have their own colour
    const flow = guide.locator('[data-syntax="flowchart"] .code-sample');
    await expect(flow.locator('.tok-keyword').first()).toHaveText('flowchart');
    await expect(flow.locator('.tok-operator').first()).toHaveText('>');
    await expect(flow.locator('.tok-comment')).toHaveCount(1);
    await expect(flow.locator('.tok-property').first()).toHaveText('shape');
    const colour = (sel: string) => flow.locator(sel).first().evaluate((el) => getComputedStyle(el).color);
    expect(new Set([await colour('.tok-keyword'), await colour('.tok-operator'), await colour('.tok-comment'), await colour('.tok-property')]).size).toBe(4);

    // the syntax table says what each line does
    await expect(guide.locator('[data-syntax="erd"] .syntax-rows tbody tr').first()).toContainText('A table and its columns');

    // "About this diagram" opens the guide's entry
    await guide.locator('[data-syntax="sequence"]').getByRole('button', { name: 'About this diagram' }).click();
    await expect(app.getByTestId('diagram-guide').getByRole('heading', { name: 'Sequence diagram' })).toBeVisible();
  });

  test('copies an example', async ({ app, browserName }) => {
    test.skip(browserName !== 'chromium', 'clipboard permissions are Chromium-only');
    await app.context().grantPermissions(['clipboard-read', 'clipboard-write']);
    await openHelp(app, 'syntax');
    const section = app.locator('[data-syntax="state"]');
    await section.getByRole('button', { name: 'Copy' }).click();
    await expect(section.getByRole('button', { name: 'Copied' })).toBeVisible();
    expect(await app.evaluate(() => navigator.clipboard.readText())).toContain('stateDiagram-v2');
  });

  test('Try it opens the example in the code panel and draws it', async ({ app }) => {
    test.setTimeout(90_000);
    await openHelp(app, 'syntax');
    await app.getByTestId('syntax-try-erd').click();
    await expect(app.locator('.help-center')).toHaveCount(0);
    await expect(app.locator('.code-panel .cm-content')).toContainText('users.id < orders.user_id');
    await expect.poll(() => app.locator('.canvas-container').innerText(), { timeout: 45_000 }).toContain('user_id');
  });
});

test.describe('Help: diagram guide', () => {
  test('has how to make every kind, and opens the Gantt chart template’s Mermaid code', async ({ app }) => {
    await openHelp(app, 'diagrams');
    const guide = app.getByTestId('diagram-guide');
    expect(await guide.locator('[data-guide]').count()).toBeGreaterThanOrEqual(30);
    for (const id of ['swot', 'kanban', 'wireframe']) {
      await guide.locator(`[data-guide="${id}"]`).click();
      await expect(guide.getByRole('heading', { name: 'How to make one' })).toBeVisible();
    }

    await guide.getByPlaceholder('Search diagram types').fill('gantt');
    await expect(guide.locator('[data-guide]')).toHaveCount(1);
    await guide.locator('[data-guide="gantt"]').click();
    await expect(guide.getByRole('heading', { name: 'Gantt chart' })).toBeVisible();
    // Mermaid gantt code draws shapes now, so the example is the template's preview
    await expect(guide.locator('.guide-example')).toBeVisible();
    await guide.getByTestId('guide-open-code').click();
    await expect(app.locator('.code-panel .cm-content')).toContainText('dateFormat');
  });
});

test.describe('Help: tips & tricks', () => {
  test('shows a tip of the day, groups tips by topic, and opens what a tip talks about', async ({ app }) => {
    await openHelp(app, 'tips');
    const tips = app.getByTestId('tips');
    await expect(tips.locator('.tip-topic')).toHaveCount(5);
    const today = tips.locator('.tip-of-day h4');
    const first = await today.innerText();
    await tips.getByTestId('next-tip').click();
    await expect(today).not.toHaveText(first);
    await expect(tips.locator('.tip-card .kbd-chip').first()).toBeVisible();

    await tips.locator('.tip-card', { hasText: 'Diagrams from text' }).getByRole('button', { name: 'Open the code panel' }).click();
    await expect(app.locator('.help-center')).toHaveCount(0);
    await expect(app.locator('.code-panel')).toBeVisible();
  });
});

test('Help reads right to left in Arabic, with code still left to right', async ({ app }) => {
  await app.evaluate(() => localStorage.setItem('slate:language', 'ar'));
  await app.reload();
  await expect(app.locator('html')).toHaveAttribute('dir', 'rtl');
  await openHelp(app, 'syntax');
  const sample = app.locator('[data-syntax="flowchart"] .code-sample');
  await expect(sample).toHaveAttribute('dir', 'ltr');
  expect(await sample.evaluate((el) => getComputedStyle(el).direction)).toBe('ltr');
  await expect(app.locator('[data-syntax="flowchart"] h4')).not.toHaveText('Flowchart');
});
