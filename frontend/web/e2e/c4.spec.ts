import { test, expect as base } from './fixtures';
import type { Page } from '@playwright/test';

// drawing the first diagram loads the icon sets, which takes a while on a cold dev server
const expect = base.configure({ timeout: 30_000 });
const SHOTS = process.env.SHOTS; // folder for screenshots while developing

/** C4 as code: C4-PlantUML / Mermaid C4 macros become editable shapes (src/dsl/c4.ts). */

const PLANTUML = `@startuml
!include https://raw.githubusercontent.com/plantuml-stdlib/C4-PlantUML/master/C4_Container.puml
title Bookshop
Person(customer, "Customer", "Buys books")
System_Boundary(shop, "Bookshop") {
  Container(web, "Web app", "React", "Catalogue and checkout")
  ContainerDb(db, "Database", "Postgres")
}
System_Ext(pay, "Payments")
Rel(customer, web, "Uses", "HTTPS")
Rel(web, db, "Reads and writes", "SQL")
Rel_R(web, pay, "Charges cards")
SHOW_LEGEND()
@enduml`;

async function openEditor(page: Page, code: string) {
  await page.keyboard.press('ControlOrMeta+k');
  const content = page.locator('.code-panel .cm-content');
  await expect(content).toBeVisible();
  await content.click();
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.press('Delete');
  await page.keyboard.insertText(code);
}

/** What the board holds, read from the app's store (served by Vite in the page). */
const board = (page: Page) =>
  page.evaluate(async () => {
    const load = (path: string) => import(path);
    const { useStore } = await load('/src/store/store.ts');
    type El = { type: string; text?: string; name?: string; strokeStyle?: string; meta?: { source?: string } };
    // only what the code drew (a new board has a few shapes of its own)
    return (useStore.getState().elements as El[]).filter((e) => e.meta?.source === 'code').map((e) => ({ type: e.type, text: e.text ?? '', name: e.name ?? '', dashed: e.strokeStyle === 'dashed' }));
  });

test.describe('C4 diagrams as code', () => {
  test('C4-PlantUML in the code panel draws editable shapes, not a picture', async ({ app }) => {
    test.setTimeout(90_000);
    await openEditor(app, PLANTUML);
    // Auto draws it
    await expect.poll(async () => (await board(app)).filter((e) => e.type === 'arrow').length).toBe(3);
    const els = await board(app);
    expect(els.some((e) => e.type === 'image')).toBe(false);
    expect(els.find((e) => e.text.startsWith('Web app'))).toMatchObject({ type: 'rectangle', text: 'Web app\n[Container: React]\nCatalogue and checkout' });
    expect(els.find((e) => e.text.startsWith('Database'))?.type).toBe('cylinder');
    expect(els.find((e) => e.type === 'frame')).toMatchObject({ name: 'Bookshop [Software System]', dashed: true });
    expect(els.filter((e) => e.type === 'arrow').every((e) => e.dashed)).toBe(true);
    expect(els.some((e) => e.text === 'Bookshop')).toBe(true);
    await expect(app.locator('.code-panel .badge')).toHaveText('C4');
    await expect(app.locator('.code-problems .problem')).toHaveCount(0);
    await expect(app.locator('.scene text', { hasText: 'Catalogue and checkout' }).first()).toBeAttached();
    if (SHOTS) await app.screenshot({ path: `${SHOTS}/${test.info().project.name}-c4-plantuml.png` });
  });

  test('Mermaid C4 code is checked: an unknown macro and an alias used too early', async ({ app }) => {
    test.setTimeout(60_000);
    await openEditor(app, 'C4Context\n  Person(a, "A")\n  Rel(a, b, "Uses")\n  Sytem(b, "B")');
    const problems = app.locator('.code-problems .problem');
    await expect(problems.first()).toContainText('“Sytem” isn’t a C4 macro. Did you mean System?', { timeout: 15_000 });
    await problems.first().getByRole('button', { name: 'Change to System' }).click();
    await expect(problems.first()).toContainText('“b” is used before it’s defined on line 4');
    if (SHOTS) await app.screenshot({ path: `${SHOTS}/${test.info().project.name}-c4-lint.png` });
  });

  test('the C4 samples are in the samples list', async ({ app }) => {
    await app.keyboard.press('ControlOrMeta+k');
    const samples = app.locator('.code-panel select').first();
    await expect(samples).toBeAttached();
    await expect(samples.locator('option', { hasText: 'C4 system context' })).toHaveCount(1);
    await expect(samples.locator('option', { hasText: 'C4 containers' })).toHaveCount(1);
  });
});
