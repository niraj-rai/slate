import { test, expect as base } from './fixtures';
import type { Page } from '@playwright/test';

// drawing the first diagram loads the icon sets, which takes a while on a cold dev server
const expect = base.configure({ timeout: 30_000 });

/** Each diagram on a board keeps its own code (src/dsl/diagrams.ts) and is edited as code on its own. */

const FIRST = 'Web > API > Database';
const SECOND = 'Queue > Worker';

interface Diagram {
  id: string;
  code: string | undefined;
  texts: string[];
  corner: [number, number];
}

/** The board's diagrams, read from the app's own modules (served by Vite in the page). */
const diagrams = (page: Page) =>
  page.evaluate(async () => {
    const load = (path: string) => import(path);
    const { useStore } = await load('/src/store/store.ts');
    const d = await load('/src/dsl/diagrams.ts');
    const s = useStore.getState();
    return (d.diagramIds(s.elements) as string[]).map((id) => {
      const els = d.diagramElements(s.elements, id) as { text: string; x: number; y: number }[];
      return {
        id,
        code: d.diagramCode(s.elements, id, s.code) as string | undefined,
        texts: els.map((e) => e.text).filter(Boolean).sort(),
        corner: [Math.round(Math.min(...els.map((e) => e.x))), Math.round(Math.min(...els.map((e) => e.y)))] as [number, number],
      };
    });
  }) as Promise<Diagram[]>;

/** Selects an element of a diagram, as a click on it would. */
const selectIn = (page: Page, id: string) =>
  page.evaluate(async (id) => {
    const load = (path: string) => import(path);
    const { useStore } = await load('/src/store/store.ts');
    const s = useStore.getState();
    s.select([s.elements.find((e: { meta?: { diagram?: string; source?: string } }) => (id === 'board' ? e.meta?.source === 'code' && !e.meta.diagram : e.meta?.diagram === id)).id]);
  }, id);

/** One of the board's diagrams, by id. */
const diagram = async (page: Page, id: string) => (await diagrams(page)).find((d) => d.id === id);
const codes = async (page: Page) => Object.fromEntries((await diagrams(page)).map((d) => [d.id, d.code]));

const store = (page: Page, call: 'undo' | 'redo') =>
  page.evaluate(async (call) => {
    const load = (path: string) => import(path);
    const { useStore } = await load('/src/store/store.ts');
    useStore.getState()[call]();
  }, call);

const panelText = (page: Page) => page.evaluate(() => [...document.querySelectorAll('.code-panel .cm-line')].map((l) => l.textContent).join('\n'));

async function openPanel(page: Page) {
  await page.keyboard.press('ControlOrMeta+k');
  await expect(page.locator('.code-panel .cm-content')).toBeVisible();
}

/** Replaces the panel's text; Auto draws it a moment later. */
async function write(page: Page, code: string) {
  await page.locator('.code-panel .cm-content').click();
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.press('Delete');
  await page.keyboard.insertText(code);
}

test.describe('diagrams as code, each on its own', () => {
  test('two diagrams on one board, each edited separately, undone, and still there after a reload', async ({ app }) => {
    await openPanel(app);
    await write(app, FIRST);
    await expect.poll(async () => (await diagrams(app)).map((d) => d.code)).toEqual([FIRST]);

    // a second diagram, with code of its own
    await app.getByRole('button', { name: 'New diagram' }).click();
    // an empty editor, showing its placeholder
    await expect(app.locator('.code-panel .cm-placeholder')).toBeVisible();
    await write(app, SECOND);
    await expect.poll(async () => (await diagrams(app)).map((d) => d.code)).toEqual([FIRST, SECOND]);
    const [a, b] = await diagrams(app);

    // selecting the first puts the panel on its code; editing it redraws only it, where it was
    await selectIn(app, a.id);
    await expect.poll(() => panelText(app)).toBe(FIRST);
    await write(app, 'Web > API > Cache');
    await expect.poll(async () => (await diagram(app, a.id))?.texts).toEqual(['API', 'Cache', 'Web']);
    expect((await diagrams(app)).map((d) => d.id).sort()).toEqual([a.id, b.id].sort());
    expect((await diagram(app, a.id))?.corner).toEqual(a.corner);
    expect(await diagram(app, b.id)).toEqual(b);

    // and the second, on its own
    await selectIn(app, b.id);
    await expect.poll(() => panelText(app)).toBe(SECOND);
    await write(app, 'Queue > Worker > Store');
    await expect.poll(() => codes(app)).toEqual({ [a.id]: 'Web > API > Cache', [b.id]: 'Queue > Worker > Store' });

    // undo takes back the last edit, and the panel shows the code as it was
    await store(app, 'undo');
    await expect.poll(() => codes(app)).toEqual({ [a.id]: 'Web > API > Cache', [b.id]: SECOND });
    await expect.poll(() => panelText(app)).toBe(SECOND);
    await store(app, 'redo');
    await expect.poll(() => codes(app)).toEqual({ [a.id]: 'Web > API > Cache', [b.id]: 'Queue > Worker > Store' });

    // saved with the board
    const before = await diagrams(app);
    await app.waitForTimeout(1500);
    await app.reload();
    await expect(app.locator('.toolbar')).toBeVisible();
    await expect.poll(() => diagrams(app)).toEqual(before);
    await selectIn(app, a.id);
    await openPanel(app);
    await expect.poll(() => panelText(app)).toBe('Web > API > Cache');
  });

  test('an older board, with one code for the board, keeps working', async ({ app }) => {
    // a diagram as boards kept it before: its elements marked as generated, the code the board's
    await app.evaluate(async (code) => {
      const load = (path: string) => import(path);
      const { useStore } = await load('/src/store/store.ts');
      const { generateFromCode } = await load('/src/dsl/generate.ts');
      const { DEFAULT_THEME } = await load('/src/themes/themes.ts');
      const r = await generateFromCode(code, false, DEFAULT_THEME);
      useStore.setState({ elements: r.elements.map((e: object) => ({ ...e, meta: { source: 'code' } })), code, past: [], future: [] });
    }, FIRST);
    const [old] = await diagrams(app);
    expect(old.id).toBe('board');
    expect(old.code).toBe(FIRST);

    await selectIn(app, 'board');
    await openPanel(app);
    await expect.poll(() => panelText(app)).toBe(FIRST);
    await write(app, 'Web > API > Cache');
    await expect.poll(async () => (await diagrams(app))[0]?.texts).toEqual(['API', 'Cache', 'Web']);
    const [redrawn] = await diagrams(app);
    // a diagram of its own now, where the old one was
    expect(redrawn.id).not.toBe('board');
    expect(redrawn.code).toBe('Web > API > Cache');
    expect(redrawn.corner).toEqual(old.corner);
  });
});
