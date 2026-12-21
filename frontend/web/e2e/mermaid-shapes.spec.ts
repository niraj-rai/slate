import { test, expect as base } from './fixtures';
import type { Page } from '@playwright/test';

// drawing the first diagram loads Mermaid and the icon sets, which takes a while on a cold dev server
const expect = base.configure({ timeout: 30_000 });

/**
 * Mermaid Gantt charts and user journeys pasted into the code panel come in as shapes you can edit
 * (src/dsl/mermaid-gantt.ts, mermaid-journey.ts), not as one picture, and editing the code redraws them.
 */

const GANTT = `gantt
  title Launch plan
  dateFormat YYYY-MM-DD
  section Build
    Design   :done, design, 2027-03-01, 5d
    Develop  :crit, dev, after design, 2w
  section Ship
    Test     :test, after dev, 1w
    Release  :milestone, after test, 0d`;

const JOURNEY = `journey
  title Buying a coffee
  section Order
    Queue: 2: Me
    Order: 4: Me, Barista
  section Enjoy
    Drink: 5: Me`;

interface Drawn {
  diagrams: string[];
  types: string[];
  texts: string[];
  images: number;
  fromCode: boolean;
  code: string | undefined;
  icons: string[];
}

/** What's on the board, read from the app's own modules (served by Vite in the page). */
const board = (page: Page) =>
  page.evaluate(async () => {
    const load = (path: string) => import(path);
    const { useStore } = await load('/src/store/store.ts');
    const d = await load('/src/dsl/diagrams.ts');
    const els = useStore.getState().elements as { type: string; text: string; meta?: { source?: string; code?: string }; icon?: { id: string } | null }[];
    return {
      diagrams: d.diagramIds(els) as string[],
      types: [...new Set(els.map((e) => e.type))].sort(),
      texts: els.map((e) => e.text).filter(Boolean),
      images: els.filter((e) => e.type === 'image').length,
      fromCode: els.length > 0 && els.every((e) => e.meta?.source === 'code'),
      code: els.find((e) => typeof e.meta?.code === 'string')?.meta?.code,
      icons: els.map((e) => e.icon?.id).filter(Boolean) as string[],
    };
  }) as Promise<Drawn>;

async function openPanel(page: Page) {
  await page.keyboard.press('ControlOrMeta+k');
  await expect(page.locator('.code-panel .cm-content')).toBeVisible();
}

/** Replaces the panel's text, as pasting would; Auto draws it a moment later. */
async function paste(page: Page, code: string) {
  await page.locator('.code-panel .cm-content').click();
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.press('Delete');
  await page.keyboard.insertText(code);
}

test.describe('Mermaid diagrams drawn as shapes', () => {
  test('a pasted Gantt chart comes in as bars, a milestone and arrows, and redraws when its code changes', async ({ app }) => {
    await openPanel(app);
    await paste(app, GANTT);
    await expect.poll(async () => (await board(app)).texts).toEqual(expect.arrayContaining(['Launch plan', 'Build', 'Ship', 'Design', 'Develop', 'Test', 'Release']));
    const drawn = await board(app);
    expect(drawn.images).toBe(0);
    expect(drawn.fromCode).toBe(true);
    expect(drawn.code).toBe(GANTT);
    expect(drawn.diagrams).toHaveLength(1);
    expect(drawn.types).toEqual(expect.arrayContaining(['rectangle', 'diamond', 'arrow', 'text']));
    // no note that it went in as a picture
    await expect(app.locator('.code-panel')).not.toContainText('inserted as an image');

    // the bars are shapes: renaming a task in the code redraws the same diagram with the new name
    await paste(app, GANTT.replace('Develop  :', 'Build it :'));
    await expect.poll(async () => (await board(app)).texts).toContain('Build it');
    const after = await board(app);
    expect(after.texts).not.toContain('Develop');
    expect(after.diagrams).toEqual(drawn.diagrams);
  });

  test('a pasted user journey comes in as sections, task cards and a face for each score', async ({ app }) => {
    await openPanel(app);
    await paste(app, JOURNEY);
    await expect.poll(async () => (await board(app)).texts).toEqual(expect.arrayContaining(['Buying a coffee', 'Order', 'Enjoy', 'Queue', 'Drink', 'Me', 'Barista']));
    const drawn = await board(app);
    expect(drawn.images).toBe(0);
    expect(drawn.fromCode).toBe(true);
    expect(drawn.code).toBe(JOURNEY);
    expect(drawn.icons.sort()).toEqual(['lucide:frown', 'lucide:laugh', 'lucide:smile']);
    await expect(app.locator('.code-panel')).not.toContainText('inserted as an image');
  });
});
