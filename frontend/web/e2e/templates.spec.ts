import { test, expect, openMenu, menuRow } from './fixtures';

/** Opens the templates gallery from the main menu. */
async function openGallery(page: import('@playwright/test').Page) {
  await openMenu(page);
  await menuRow(page, 'Templates').click();
  await expect(page.locator('.modal.templates')).toBeVisible();
}

test.describe('templates gallery', () => {
  test('lists the diagram categories with their templates', async ({ app }) => {
    test.skip(app.viewportSize()!.width < 600, 'phones show the gallery without the category list');
    await openGallery(app);
    const cats = app.locator('.tpl-cats button');
    await expect(cats).toContainText(['All', 'AI & agents', 'Software architecture', 'Flowcharts', 'UML & data', 'Process & business', 'Planning & strategy', 'Brainstorming', 'Agile', 'Wireframes & mockups', 'Presentations']);

    await cats.filter({ hasText: 'Flowcharts' }).click();
    const names = app.locator('.tpl-card .tpl-info strong');
    await expect(names.filter({ hasText: 'Swimlane diagram' })).toBeVisible();
    await expect(names.filter({ hasText: 'Cross-functional flowchart' })).toBeVisible();
    await expect(names.filter({ hasText: 'BPMN process' })).toBeVisible();

    await cats.filter({ hasText: 'Process & business' }).click();
    await expect(names.filter({ hasText: 'Fishbone diagram' })).toBeVisible();
    await expect(names.filter({ hasText: 'RACI matrix' })).toBeVisible();
    // UML now has its own category
    await expect(names.filter({ hasText: 'Sequence diagram' })).toHaveCount(0);

    await cats.filter({ hasText: 'Wireframes & mockups' }).click();
    await expect(names.filter({ hasText: 'iPhone app screen' })).toBeVisible();
    await expect(names.filter({ hasText: 'Android tablet' })).toBeVisible();
    await expect(names.filter({ hasText: 'Web page in a browser' })).toBeVisible();
  });

  test('finds templates by their other names and inserts them', async ({ app }) => {
    test.setTimeout(60_000);
    await openGallery(app);
    await app.locator('.tpl-search input').fill('ishikawa');
    const cards = app.locator('.tpl-card');
    await expect(cards).toHaveCount(1);
    await expect(cards.first()).toContainText('Fishbone diagram');
    await cards.first().locator('.tpl-actions .primary').click();
    await expect(app.locator('.modal.templates')).toHaveCount(0);
    // the icon sets load first
    await expect(app.locator('.scene [data-id]').first()).toBeAttached({ timeout: 45_000 });
    expect(await app.locator('.scene [data-id]').count()).toBeGreaterThan(20);
  });

  test('a swimlane template opens on a new board with its code', async ({ app }) => {
    test.setTimeout(60_000);
    await openGallery(app);
    await app.locator('.tpl-search input').fill('swimlane');
    // on phones the first card's tooltip can sit over the button
    await app.locator('.tpl-card', { hasText: 'Swimlane diagram' }).getByRole('button', { name: 'New board' }).dispatchEvent('click');
    // phones hide the board title
    if (app.viewportSize()!.width >= 600) await expect(app.locator('.board-title input')).toHaveValue('Swimlane diagram');
    await expect(app.locator('.scene [data-id]').first()).toBeAttached({ timeout: 45_000 });
    await expect(app.locator('.scene text', { hasText: 'Warehouse' }).first()).toBeAttached();
  });
});

test.describe('shape library', () => {
  /** Opens the library panel on its Shapes tab. */
  async function openShapes(page: import('@playwright/test').Page) {
    // narrow screens keep the library button in the toolbar's overflow menu
    const button = page.locator('[data-tour="library"]');
    if (await button.isVisible()) await button.click();
    else {
      await page.locator('.toolbar-more > button').click();
      await page.locator('.toolbar-more-menu .menu-item', { hasText: 'Icons & library' }).click();
    }
    await page.locator('.library-panel .tabs button', { hasText: 'Shapes' }).click();
    await expect(page.locator('.library-panel .shapes-tab')).toBeVisible();
  }

  test('lists device frames and UI widgets, and searches every diagram type’s parts', async ({ app }) => {
    test.setTimeout(60_000);
    await openShapes(app);
    const panel = app.locator('.library-panel');
    await panel.locator('.parts-type select').selectOption('mobile');
    await expect(panel.locator('[data-shape="ipad-landscape"]')).toBeVisible({ timeout: 45_000 });
    await expect(panel.locator('[data-shape="nav-ios"]')).toBeVisible();

    await panel.locator('.search input').fill('keyboard');
    await expect(panel.locator('.lib-item')).toHaveCount(1);
    await expect(panel.locator('.lib-item')).toContainText('Keyboard');
    await expect(panel.locator('h4', { hasText: 'Phone & tablet mockup' })).toBeVisible();
    await panel.locator('.search input').fill('nothing like this');
    await expect(panel.locator('.hint', { hasText: 'No parts match “nothing like this”' })).toBeVisible();
  });

  test('clicking a shape adds it to the board as one group', async ({ app }) => {
    test.setTimeout(60_000);
    test.skip(app.viewportSize()!.width < 600, 'on phones the panel covers the board');
    await openShapes(app);
    const panel = app.locator('.library-panel');
    await panel.locator('.search input').fill('iphone landscape');
    await panel.locator('[data-shape="iphone-landscape"]').click({ timeout: 45_000 });
    await expect(app.locator('.scene [data-id]').first()).toBeAttached();
    expect(await app.locator('.scene [data-id]').count()).toBeGreaterThan(5);
    // grouped: the parts arrive selected and share one group
    const groups = await app.evaluate(async (path) => {
      type Store = { useStore: { getState(): { elements: { id: string; groupIds: string[] }[]; selectedIds: string[] } } };
      const { useStore } = (await import(/* @vite-ignore */ path)) as Store;
      const s = useStore.getState();
      return new Set(s.elements.filter((e) => s.selectedIds.includes(e.id)).map((e) => e.groupIds.at(-1))).size;
    }, '/src/store/store.ts');
    expect(groups).toBe(1);
  });
});
