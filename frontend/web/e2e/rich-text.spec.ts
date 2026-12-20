import type { Page } from '@playwright/test';
import { test, expect, savedBoards } from './fixtures';

/**
 * Lists and tables in sticky notes and text boxes, and the table shape (src/lib/richText.ts,
 * src/canvas/RichEditors.tsx). Runs on the desktop, tablet and phone projects. Set RICH_TEXT_SHOTS
 * to a folder to keep screenshots.
 */

const STORE = '/src/store/store.ts';
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Store = { useStore: { getState(): any } };
type El = { id: string; type: string; text: string; width: number; height: number; bold?: boolean; rich?: unknown[]; table?: { rows: string[][]; cols: number[]; heights: number[]; header?: boolean; headerRows?: number; valign?: string } };

const elements = (app: Page) =>
  app.evaluate(async (path) => ((await import(/* @vite-ignore */ path)) as Store).useStore.getState().elements as El[], STORE);
const state = (app: Page) =>
  app.evaluate(async (path) => {
    const s = ((await import(/* @vite-ignore */ path)) as Store).useStore.getState();
    return { editingId: s.editingId as string | null, selectedIds: s.selectedIds as string[] };
  }, STORE);

/** The bullets and numbers of the list being edited (drawn by CSS, from data-marker). */
const markers = (app: Page) => app.locator('.rich-editor .re-para[data-marker]').evaluateAll((els) => els.map((e) => (e as HTMLElement).dataset.marker));
/** Where the caret is in the note being edited. */
const caret = (app: Page) =>
  app.evaluate(
    async (path) => ((await import(/* @vite-ignore */ path)) as { useEditCaret: { getState(): { caret: { block: number; offset: number; end?: number; endBlock?: number } | null } } }).useEditCaret.getState().caret,
    '/src/canvas/richEditing.ts',
  );

async function shot(app: Page, name: string) {
  const dir = process.env.RICH_TEXT_SHOTS;
  if (dir) await app.screenshot({ path: `${dir}/${name}-${test.info().project.name}.png` });
}

/** The middle of the canvas, clear of the panels at the sides. */
function middle(app: Page): [number, number] {
  const vp = app.viewportSize()!;
  return [vp.width / 2, vp.height / 2 + 40];
}

/** A new sticky note in the middle of the view, open for typing. */
async function newNote(app: Page) {
  await app.locator('.canvas-container').focus();
  await app.keyboard.press('s');
  const [x, y] = middle(app);
  await app.mouse.click(x, y);
  await expect(app.locator('.text-editor')).toBeFocused();
}

const palette = (app: Page) => app.getByRole('dialog', { name: 'Command palette' });
async function runCommand(app: Page, name: string) {
  await app.keyboard.press('ControlOrMeta+Shift+P');
  await app.keyboard.type(name);
  await expect(palette(app).getByRole('option').first()).toContainText(name);
  await app.keyboard.press('Enter');
  await expect(palette(app)).toHaveCount(0);
  // the palette runs the command on the next animation frame, once it has gone (CommandPalette's
  // run): wait for that frame, which can come late (WebKit on Linux), before looking at the board
  await app.evaluate(() => new Promise<void>((done) => requestAnimationFrame(() => done())));
}

test.describe('lists in notes and text', () => {
  test('markdown shortcuts, Enter, Tab and Shift+Tab build a list, drawn on the canvas and in exports', async ({ app }) => {
    await newNote(app);
    await app.keyboard.type('Plan');
    await app.keyboard.press('Enter');
    // "- " at the start of a line starts a bulleted list
    await app.keyboard.type('- ');
    await expect(app.locator('.rich-editor')).toBeVisible();
    await expect(app.locator('.rich-editor')).toBeFocused();
    expect((await caret(app))?.block).toBe(1);
    await app.keyboard.type('first');
    await app.keyboard.press('Enter');
    await app.keyboard.type('second');
    await app.keyboard.press('Enter');
    await app.keyboard.press('Tab');
    await app.keyboard.type('nested');
    await expect.poll(() => markers(app)).toEqual(['•', '•', '◦']);
    await app.keyboard.press('Enter');
    // Enter on an empty nested item goes back out a level, on an empty top-level item ends the list
    await app.keyboard.press('Enter');
    await app.keyboard.press('Enter');
    await expect.poll(async () => (await markers(app)).length).toBe(3);
    await app.keyboard.type('1. ');
    await app.keyboard.type('step one');
    await app.keyboard.press('Enter');
    await app.keyboard.type('step two');
    // Shift+Tab outdents, Tab indents back in
    await app.keyboard.press('Tab');
    await app.keyboard.press('Shift+Tab');
    await expect.poll(() => markers(app)).toEqual(['•', '•', '◦', '1.', '2.']);
    await shot(app, 'list-editing');
    await app.keyboard.press('Escape');
    await expect(app.locator('.rich-editor')).toHaveCount(0);

    const note = (await elements(app)).find((e) => e.type === 'sticky')!;
    expect(note.rich).toEqual([
      { t: 'p', text: 'Plan' },
      { t: 'p', text: 'first', list: 'bullet' },
      { t: 'p', text: 'second', list: 'bullet' },
      { t: 'p', text: 'nested', list: 'bullet', level: 1 },
      { t: 'p', text: 'step one', list: 'ordered' },
      { t: 'p', text: 'step two', list: 'ordered' },
    ]);
    // the plain text still says it all, for search, screen readers and older versions
    expect(note.text).toBe('Plan\n• first\n• second\n  ◦ nested\n1. step one\n2. step two');
    await expect(app.locator(`svg.scene [data-id="${note.id}"] [data-list-marker]`)).toHaveText(['•', '•', '◦', '1.', '2.']);
    await shot(app, 'list');

    // exports draw the markers too
    const svg = await app.evaluate(
      async ([id, paths]) => {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const { exportSvg } = (await import(/* @vite-ignore */ paths[0])) as { exportSvg: (els: unknown[], o: object) => Promise<{ svg: string }> };
        const { useStore } = (await import(/* @vite-ignore */ paths[1])) as Store;
        return (await exportSvg(useStore.getState().elements.filter((e: { id: string }) => e.id === id), { background: true, dark: false })).svg;
      },
      [note.id, ['/src/lib/export.ts', STORE]] as const,
    );
    expect(svg).toContain('data-list-marker');
    expect(svg).toContain('◦');
  });

  test('the palette and the edit bar toggle lists, and undo puts plain text back', async ({ app }) => {
    await newNote(app);
    await app.keyboard.type('alpha');
    await app.keyboard.press('Enter');
    await app.keyboard.type('beta');
    // the edit bar's numbered list button keeps the caret in the text
    await app.locator('[data-testid="edit-bar"] [data-edit="numbered"]').click();
    await expect(app.locator('.rich-editor')).toBeFocused();
    expect((await caret(app))?.block).toBe(1);
    await expect.poll(() => markers(app)).toEqual(['1.']);
    await app.locator('[data-testid="edit-bar"] [data-edit="numbered"]').click();
    // no list left: plain text again
    await expect(app.locator('.text-editor')).toBeFocused();
    await app.keyboard.press('Escape');
    let note = (await elements(app)).find((e) => e.type === 'sticky')!;
    expect(note.rich).toBeUndefined();
    expect(note.text).toBe('alpha\nbeta');

    // on the selected note, the palette makes every line a list item
    await runCommand(app, 'Bulleted list');
    note = (await elements(app)).find((e) => e.type === 'sticky')!;
    expect(note.text).toBe('• alpha\n• beta');
    await expect(app.locator(`svg.scene [data-id="${note.id}"] [data-list-marker]`)).toHaveText(['•', '•']);
    await app.locator('.canvas-container').focus();
    await app.keyboard.press('ControlOrMeta+z');
    note = (await elements(app)).find((e) => e.type === 'sticky')!;
    expect(note.text).toBe('alpha\nbeta');
    expect(note.rich).toBeUndefined();
  });

  test('selected lines become a list together, and the whole list (its table too) can be selected, formatted and deleted', async ({ app }) => {
    await newNote(app);
    await app.keyboard.type('alpha');
    await app.keyboard.press('Enter');
    await app.keyboard.type('beta');
    await app.keyboard.press('Enter');
    await app.keyboard.type('gamma');
    // the last two lines selected: both become list items, and stay selected
    await app.keyboard.press('Shift+ArrowUp');
    await app.keyboard.press('ControlOrMeta+Shift+8');
    await expect(app.locator('.rich-editor')).toBeFocused();
    let note = (await elements(app)).find((e) => e.type === 'sticky')!;
    expect(note.rich).toEqual([{ t: 'p', text: 'alpha' }, { t: 'p', text: 'beta', list: 'bullet' }, { t: 'p', text: 'gamma', list: 'bullet' }]);
    await expect.poll(() => markers(app)).toEqual(['•', '•']);
    expect(await caret(app)).toMatchObject({ block: 1, endBlock: 2, end: 5 });
    // the selection over two items, numbered in one go
    await app.locator('[data-testid="edit-bar"] [data-edit="numbered"]').click();
    await expect.poll(() => markers(app)).toEqual(['1.', '2.']);

    // a table after the list
    await app.keyboard.press('ArrowRight');
    await app.locator('[data-testid="edit-bar"] [data-edit="table"]').click();
    await app.getByTestId('table-rows').fill('1');
    await app.getByTestId('table-cols').fill('2');
    await app.getByTestId('table-insert').click();
    await expect(app.locator('.rich-editor [data-cell="3:0:0"]')).toBeFocused();
    await app.keyboard.type('x');
    // back up into the list, then select everything: every paragraph and the table
    await app.keyboard.press('ArrowLeft');
    await app.keyboard.press('ArrowUp');
    await expect(app.locator('.rich-editor')).toBeFocused();
    await app.keyboard.press('ControlOrMeta+a');
    expect(await caret(app)).toMatchObject({ block: 0, offset: 0, endBlock: 3, end: 1 });
    // the table is shown as part of the selection
    await expect(app.locator('.rich-editor [data-table="3"]')).toHaveAttribute('data-selected', '');
    // bold on all of it, the table's cells too
    await app.keyboard.press('ControlOrMeta+b');
    note = (await elements(app)).find((e) => e.type === 'sticky')!;
    expect(note.rich).toEqual([
      { t: 'p', text: 'alpha', marks: [{ from: 0, to: 5, b: true }] },
      { t: 'p', text: 'beta', list: 'ordered', marks: [{ from: 0, to: 4, b: true }] },
      { t: 'p', text: 'gamma', list: 'ordered', marks: [{ from: 0, to: 5, b: true }] },
      { t: 'table', rows: [['x', '']], header: true, marks: [[[{ from: 0, to: 1, b: true }], null]] },
    ]);
    await shot(app, 'select-all-list');
    // undone in the editor
    await app.keyboard.press('ControlOrMeta+z');
    note = (await elements(app)).find((e) => e.type === 'sticky')!;
    expect(JSON.stringify(note.rich)).not.toContain('"b":true');
    // part of one item to part of another: typed over, the two ends join
    // (by its place on the page: on small screens the edit bar covers part of the note)
    const first = (await app.locator('.rich-editor .re-para[data-block="0"]').boundingBox())!;
    await app.mouse.click(first.x + first.width - 2, first.y + first.height / 2);
    await expect(app.locator('.rich-editor')).toBeFocused();
    await app.keyboard.press('ControlOrMeta+a');
    await app.keyboard.press('ArrowLeft');
    for (let i = 0; i < 2; i++) await app.keyboard.press('ArrowRight');
    await app.keyboard.press('Shift+ArrowDown');
    await app.keyboard.type('Z');
    note = (await elements(app)).find((e) => e.type === 'sticky')!;
    expect((note.rich as { text?: string }[])[0].text).toMatch(/^alZ/);
    expect(note.rich!.length).toBe(3);
    // everything selected and deleted: an empty note, plain text again
    await app.keyboard.press('ControlOrMeta+a');
    await app.keyboard.press('Backspace');
    await expect(app.locator('.text-editor')).toBeFocused();
    note = (await elements(app)).find((e) => e.type === 'sticky')!;
    expect(note.rich).toBeUndefined();
    expect(note.text).toBe('');
  });

  test('a text box takes a list and grows to fit it', async ({ app }) => {
    await app.locator('.canvas-container').focus();
    await app.keyboard.press('t');
    const [x, y] = middle(app);
    await app.mouse.click(x - 100, y);
    await expect(app.locator('.text-editor')).toBeFocused();
    await app.keyboard.type('* ');
    await app.keyboard.type('apples');
    await app.keyboard.press('Enter');
    await app.keyboard.type('pears');
    await app.keyboard.press('Escape');
    const box = (await elements(app)).find((e) => e.type === 'text')!;
    expect(box.text).toBe('• apples\n• pears');
    expect(box.height).toBeGreaterThan(40);
  });
});

test.describe('a table in a note', () => {
  test('inserted from the edit bar, Tab moves through cells and adds a row, rows and columns come and go', async ({ app }) => {
    await newNote(app);
    await app.keyboard.type('Tasks');
    await app.locator('[data-testid="edit-bar"] [data-edit="table"]').click();
    await app.getByTestId('table-rows').fill('2');
    await app.getByTestId('table-cols').fill('2');
    await app.getByTestId('table-insert').click();
    await expect(app.locator('.rich-editor [data-cell="1:0:0"]')).toBeFocused();
    for (const [i, v] of ['a', 'b', 'c', 'd'].entries()) {
      await app.keyboard.type(v);
      if (i < 3) await app.keyboard.press('Tab');
    }
    // Tab in the last cell adds a row
    await app.keyboard.press('Tab');
    await expect(app.locator('.rich-editor [data-cell="1:2:0"]')).toBeFocused();
    await app.keyboard.type('e');
    // a column to the right of the caret's, then that row goes again
    await app.locator('[data-testid="edit-bar"] [data-edit="colRight"]').click();
    await expect(app.locator('.rich-editor [data-cell="1:2:1"]')).toBeFocused();
    await app.locator('[data-testid="edit-bar"] [data-edit="deleteRow"]').click();
    await shot(app, 'note-table-editing');
    await app.keyboard.press('Escape');

    const note = (await elements(app)).find((e) => e.type === 'sticky')!;
    expect(note.rich).toEqual([
      { t: 'p', text: 'Tasks' },
      { t: 'table', rows: [['a', '', 'b'], ['c', '', 'd']], header: true },
    ]);
    expect(note.text).toBe('Tasks\na |  | b\nc |  | d');
    const table = app.locator(`svg.scene [data-id="${note.id}"] [data-rich-table]`);
    await expect(table).toHaveCount(1);
    await expect(table.locator('text')).toHaveText(['a', 'b', 'c', 'd']);
    await shot(app, 'note-table');
  });
});

test.describe('header rows and vertical alignment', () => {
  /** The top of a line of cell text on the canvas. */
  const textTop = async (app: Page, id: string, text: string) =>
    (await app.locator(`svg.scene [data-id="${id}"] tspan`).filter({ hasText: new RegExp(`^${text}$`) }).first().boundingBox())!.y;

  test('a note’s table: two header rows, the table in the middle, one cell at the bottom', async ({ app }) => {
    await newNote(app);
    await app.keyboard.type('Team');
    const bar = app.getByTestId('edit-bar');
    await bar.locator('[data-edit="table"]').click();
    await app.getByTestId('table-rows').fill('3');
    await app.getByTestId('table-cols').fill('2');
    await app.getByTestId('table-insert').click();
    await expect(app.locator('.rich-editor [data-cell="1:0:0"]')).toBeFocused();
    await app.keyboard.type('Name');
    await app.keyboard.press('Tab');
    // a tall cell: the others in its row have room to move in
    for (const line of ['x', 'y', 'z']) {
      await app.keyboard.type(line);
      if (line !== 'z') await app.keyboard.press('Enter');
    }
    await app.keyboard.press('Tab');
    await app.keyboard.type('Ada');
    await app.keyboard.press('Shift+Tab');
    await app.keyboard.press('Shift+Tab');

    // two header rows
    await bar.locator('[data-edit="header"]').click();
    await bar.locator('[data-header-rows="2"]').click();
    await expect(app.locator('.rich-editor [data-cell="1:0:0"]')).toBeFocused();
    await expect(app.locator('.rich-editor tr').nth(1)).toHaveAttribute('style', /background/);
    // the whole table in the middle, then this cell at the bottom
    await bar.locator('[data-edit="valign"]').click();
    await bar.locator('[data-valign="table-middle"]').click();
    await app.locator('.rich-editor [data-cell="1:0:0"]').click();
    await bar.locator('[data-edit="valign"]').click();
    await expect(bar.locator('[data-valign="cell-middle"]')).toHaveAttribute('aria-pressed', 'true');
    await bar.locator('[data-valign="cell-bottom"]').click();
    await shot(app, 'table-valign-editing');
    await app.keyboard.press('Escape');

    const note = (await elements(app)).find((e) => e.type === 'sticky')!;
    expect(note.rich![1]).toEqual({
      t: 'table',
      rows: [['Name', 'x\ny\nz'], ['Ada', ''], ['', '']],
      header: true,
      headerRows: 2,
      valign: 'middle',
      cellValign: [['bottom', null], [null, null], [null, null]],
    });
    // drawn: both header rows tinted and bold, "Name" level with the tall cell's last line
    const table = app.locator(`svg.scene [data-id="${note.id}"] [data-rich-table]`);
    const tint = (await table.locator('[data-table-header]').boundingBox())!;
    const rows = await table.locator('text', { hasText: 'Ada' }).boundingBox();
    expect(tint.y + tint.height).toBeGreaterThan(rows!.y + rows!.height - 2);
    await expect(table.locator('text', { hasText: 'Ada' })).toHaveAttribute('font-weight', '700');
    expect(Math.abs((await textTop(app, note.id, 'Name')) - (await textTop(app, note.id, 'z')))).toBeLessThan(2);
    await shot(app, 'table-valign');
  });

  test('a table shape: header rows and its text at the bottom of each cell', async ({ app }) => {
    await placeTableShape(app);
    const editor = app.locator('.table-editor [data-cell="s:0:0"]');
    await expect(editor).toBeFocused();
    await app.keyboard.type('Top');
    const bar = app.getByTestId('edit-bar');
    await bar.locator('[data-edit="header"]').click();
    await bar.locator('[data-header-rows="2"]').click();
    await bar.locator('[data-edit="valign"]').click();
    await bar.locator('[data-valign="table-bottom"]').click();
    await expect(editor).toBeFocused();
    await app.keyboard.press('Escape');

    const shape = (await elements(app)).find((e) => e.type === 'table')!;
    expect(shape.table).toMatchObject({ header: true, headerRows: 2, valign: 'bottom' });
    // the text sits low in its row
    const box = (await app.locator(`svg.scene [data-id="${shape.id}"]`).boundingBox())!;
    const rowH = box.height / shape.table!.rows.length;
    const top = await textTop(app, shape.id, 'Top');
    expect(top - box.y).toBeGreaterThan(rowH * 0.3);
  });
});

test.describe('notes grow to fit what they hold', () => {
  test('long text and a table that outgrows the note make it taller, not wider', async ({ app }) => {
    await newNote(app);
    const before = (await elements(app)).find((e) => e.type === 'sticky')!;
    await app.keyboard.type(Array.from({ length: 30 }, (_, i) => `word${i}`).join(' '));
    // it grows while typing, so the editor over it grows with it
    await expect.poll(async () => (await elements(app)).find((e) => e.type === 'sticky')!.height).toBeGreaterThan(before.height);
    await app.keyboard.press('Escape');
    const grown = (await elements(app)).find((e) => e.type === 'sticky')!;
    expect(grown.width).toBe(before.width);

    // a second note with a table, whose cell gets tall enough to run past the bottom
    await app.keyboard.press('Escape');
    await newNote(app);
    await app.keyboard.type('Plan');
    await app.getByTestId('edit-bar').locator('[data-edit="table"]').click();
    await app.getByTestId('table-insert').click();
    await expect(app.locator('.rich-editor [data-cell="1:0:0"]')).toBeFocused();
    const id = (await state(app)).editingId!;
    const height = async () => (await elements(app)).find((e) => e.id === id)!.height;
    const start = await height();
    for (const line of ['a', 'b', 'c', 'd', 'e', 'f']) {
      await app.keyboard.type(line);
      await app.keyboard.press('Shift+Enter');
    }
    await expect.poll(height).toBeGreaterThan(start);
    await app.keyboard.press('Escape');
    // the note is drawn tall enough to hold its whole table
    const note = app.locator(`svg.scene [data-id="${id}"]`);
    const table = (await note.locator('[data-rich-table]').boundingBox())!;
    const box = (await app.locator(`svg.scene [data-id="${id}"] > :first-child`).boundingBox())!;
    expect(table.y + table.height).toBeLessThanOrEqual(box.y + box.height);
    await shot(app, 'note-grows');
  });
});

test.describe('the table shape', () => {
  test('placed from the toolbar, cells edited, header, column resize, undo, copy and paste, and saved', async ({ app }) => {
    await app.locator('.canvas-container').focus();
    const tool = app.getByRole('button', { name: 'Table (B)' });
    if (await tool.isVisible()) await tool.click();
    else {
      // small screens: in the toolbar's "More tools" menu
      await app.getByRole('button', { name: 'More tools' }).click();
      await app.locator('.toolbar-more-menu .menu-item', { hasText: 'Table' }).click();
    }
    const [x, y] = middle(app);
    await app.mouse.click(x, y);
    // the first cell is ready for typing
    await expect(app.locator('.table-editor [data-cell="s:0:0"]')).toBeFocused();
    await app.keyboard.type('Name');
    await app.keyboard.press('Tab');
    await app.keyboard.type('Role');
    await app.keyboard.press('Tab');
    await app.keyboard.type('Team');
    await app.keyboard.press('Tab');
    await app.keyboard.type('Ada');
    await app.keyboard.press('Escape');
    await expect(app.locator('.table-editor')).toHaveCount(0);

    let table = (await elements(app)).find((e) => e.type === 'table')!;
    expect(table.table!.rows).toEqual([
      ['Name', 'Role', 'Team'],
      ['Ada', '', ''],
      ['', '', ''],
    ]);
    expect(table.table!.header).toBe(true);
    await expect(app.locator(`svg.scene [data-id="${table.id}"] text`).first()).toHaveAttribute('font-weight', '700');

    // the header row off, from the palette
    await runCommand(app, 'Table: header row');
    table = (await elements(app)).find((e) => e.type === 'table')!;
    expect(table.table!.header).toBeUndefined();

    // drag the border between the first two columns: they share the change, the table keeps its width
    const grip = app.getByTestId('table-grip-col-0');
    await expect(grip).toBeVisible();
    const g = (await grip.boundingBox())!;
    await app.mouse.move(g.x + g.width / 2, g.y + g.height / 2);
    await app.mouse.down();
    await app.mouse.move(g.x + g.width / 2 + 30, g.y + g.height / 2, { steps: 5 });
    await app.mouse.up();
    const resized = (await elements(app)).find((e) => e.type === 'table')!;
    expect(resized.table!.cols[0]).toBeGreaterThan(resized.table!.cols[1]);
    expect(Math.round(resized.width)).toBe(Math.round(table.width));
    // and with the keyboard
    await grip.focus();
    await app.keyboard.press('ArrowLeft');
    const nudged = (await elements(app)).find((e) => e.type === 'table')!;
    expect(nudged.table!.cols[0]).toBeLessThan(resized.table!.cols[0]);
    await shot(app, 'table-shape');

    // undo takes the resizes back one at a time
    await app.locator('.canvas-container').focus();
    await app.keyboard.press('ControlOrMeta+z');
    await app.keyboard.press('ControlOrMeta+z');
    table = (await elements(app)).find((e) => e.type === 'table')!;
    expect(table.table!.cols).toEqual([1, 1, 1]);
    await app.keyboard.press('ControlOrMeta+Shift+z');
    const redone = (await elements(app)).find((e) => e.type === 'table')!.table!.cols;
    expect(redone[0]).toBeGreaterThan(redone[1]);

    // copy and paste makes a second table with the same cells
    const id = (await state(app)).selectedIds[0];
    expect(id).toBe(table.id);
    // (the system clipboard is shared with tests running alongside: copy again if a paste missed)
    await expect(async () => {
      await app.keyboard.press('ControlOrMeta+c');
      await app.keyboard.press('ControlOrMeta+v');
      await expect.poll(async () => (await elements(app)).filter((e) => e.type === 'table').length, { timeout: 2000 }).toBeGreaterThan(1);
    }).toPass();
    const tables = (await elements(app)).filter((e) => e.type === 'table');
    expect(tables[tables.length - 1].table!.rows).toEqual(tables[0].table!.rows);

    // saved with the board, and back after a reload
    await expect.poll(async () => (await savedBoards(app)).some((s) => s.includes('"Name","Role","Team"'))).toBe(true);
    await app.reload();
    await expect(app.locator('.toolbar')).toBeVisible();
    await expect.poll(async () => (await elements(app)).filter((e) => e.type === 'table').length).toBe(tables.length);
    await expect(app.locator('svg.scene text', { hasText: 'Ada' })).toHaveCount(tables.length);
  });

  test('double-clicking a cell edits that cell, and rows are added from the edit bar', async ({ app }) => {
    await app.locator('.canvas-container').focus();
    await runCommand(app, 'Insert table');
    await expect(app.locator('.table-editor [data-cell="s:0:0"]')).toBeFocused();
    await app.keyboard.press('Escape');
    const table = (await elements(app)).find((e) => e.type === 'table')!;
    // the bottom-right cell, found on screen
    const box = (await app.locator(`svg.scene [data-id="${table.id}"]`).boundingBox())!;
    await app.mouse.dblclick(box.x + box.width - 10, box.y + box.height - 10);
    await expect(app.locator('.table-editor [data-cell="s:2:2"]')).toBeFocused();
    await app.keyboard.type('last');
    await app.locator('[data-testid="edit-bar"] [data-edit="rowBelow"]').click();
    await expect(app.locator('.table-editor [data-cell="s:3:2"]')).toBeFocused();
    await app.keyboard.press('Escape');
    const after = (await elements(app)).find((e) => e.type === 'table')!;
    expect(after.table!.rows).toHaveLength(4);
    expect(after.table!.rows[2][2]).toBe('last');
    expect(after.height).toBeGreaterThan(table.height);
  });
});

type Marked = { t: string; text?: string; marks?: unknown; rows?: string[][] }[];

/** Selects `n` characters to the left of the caret. */
/** A table shape from the toolbar (on small screens, its "More tools" menu), in the middle of the view. */
async function placeTableShape(app: Page) {
  await app.locator('.canvas-container').focus();
  const tool = app.getByRole('button', { name: 'Table (B)' });
  if (await tool.isVisible()) await tool.click();
  else {
    await app.getByRole('button', { name: 'More tools' }).click();
    await app.locator('.toolbar-more-menu .menu-item', { hasText: 'Table' }).click();
  }
  const [x, y] = middle(app);
  await app.mouse.click(x, y);
}

async function selectLeft(app: Page, n: number) {
  for (let i = 0; i < n; i++) await app.keyboard.press('Shift+ArrowLeft');
}

test.describe('formatting part of the text', () => {
  test('a note: shortcuts and the edit bar format the selection, drawn, exported, undone and saved', async ({ app }) => {
    // a long one, with a paste that may wait on the clipboard other tests share
    test.slow();
    await newNote(app);
    await app.keyboard.type('make this bold');
    // part of plain text: the note gets paragraphs, the selection its own formatting
    await selectLeft(app, 4);
    await app.keyboard.press('ControlOrMeta+b');
    const field = app.locator('.rich-editor .re-field[data-block="0"]');
    await expect(app.locator('.rich-editor')).toBeFocused();
    await expect(field.locator('[data-b]')).toHaveText('bold');

    // "this", from the edit bar: italic, a colour and a highlight
    await app.keyboard.press('ArrowRight');
    for (let i = 0; i < 5; i++) await app.keyboard.press('ArrowLeft');
    await selectLeft(app, 4);
    const bar = app.getByTestId('edit-bar');
    await bar.locator('[data-edit="italic"]').click();
    await expect(bar.locator('[data-edit="italic"]')).toHaveAttribute('aria-pressed', 'true');
    await bar.locator('[data-edit="color"]').click();
    await bar.locator('[data-mark-color="#e03131"]').click();
    await bar.locator('[data-edit="highlight"]').click();
    await bar.locator('[data-mark-color="#ffec99"]').click();
    await expect(app.locator('.rich-editor')).toBeFocused();
    await expect(field.locator('[data-i]')).toHaveText('this');
    // underline, with the shortcut, on the selection that is still there
    await app.keyboard.press('ControlOrMeta+u');
    await shot(app, 'marks-editing');
    await app.keyboard.press('Escape');

    let note = (await elements(app)).find((e) => e.type === 'sticky')!;
    expect(note.text).toBe('make this bold');
    expect(note.bold).toBeUndefined();
    expect(note.rich as Marked).toEqual([
      {
        t: 'p',
        text: 'make this bold',
        marks: [
          { from: 5, to: 9, i: true, u: true, color: '#e03131', hl: '#ffec99' },
          { from: 10, to: 14, b: true },
        ],
      },
    ]);
    const scene = app.locator(`svg.scene [data-id="${note.id}"]`);
    await expect(scene.locator('tspan[data-mark="b"]')).toHaveText('bold');
    await expect(scene.locator('tspan[fill="#e03131"]')).toHaveText('this');
    await expect(scene.locator('[data-mark-highlight]')).toHaveCount(1);
    await shot(app, 'marks');

    const svg = await app.evaluate(
      async ([id, paths]) => {
        const { exportSvg } = (await import(/* @vite-ignore */ paths[0])) as { exportSvg: (els: unknown[], o: object) => Promise<{ svg: string }> };
        const { useStore } = (await import(/* @vite-ignore */ paths[1])) as Store;
        return (await exportSvg(useStore.getState().elements.filter((e: { id: string }) => e.id === id), { background: true, dark: false })).svg;
      },
      [note.id, ['/src/lib/export.ts', STORE]] as const,
    );
    expect(svg).toMatch(/<tspan[^>]*font-weight="700"[^>]*>bold<\/tspan>/);
    expect(svg).toContain('#ffec99');

    // undo takes the last format back
    await app.locator('.canvas-container').focus();
    await app.keyboard.press('ControlOrMeta+z');
    note = (await elements(app)).find((e) => e.type === 'sticky')!;
    expect(JSON.stringify(note.rich)).not.toContain('"u":true');
    await app.keyboard.press('ControlOrMeta+Shift+z');

    // copy and paste keeps the formatting
    expect((await state(app)).selectedIds).toEqual([note.id]);
    await expect(async () => {
      await app.keyboard.press('ControlOrMeta+c');
      await app.keyboard.press('ControlOrMeta+v');
      await expect.poll(async () => (await elements(app)).filter((e) => e.type === 'sticky').length, { timeout: 2000 }).toBeGreaterThan(1);
    }).toPass();
    const notes = (await elements(app)).filter((e) => e.type === 'sticky');
    expect(notes[notes.length - 1].rich).toEqual(notes[0].rich);

    // saved with the board, and back after a reload
    await expect.poll(async () => (await savedBoards(app)).some((s) => s.includes('"hl":"#ffec99"'))).toBe(true);
    await app.reload();
    await expect(app.locator('.toolbar')).toBeVisible();
    await expect(app.locator('svg.scene tspan[data-mark="b"]', { hasText: 'bold' })).toHaveCount(notes.length);
  });

  test('turning bold off in part of a bold note keeps the rest bold', async ({ app }) => {
    await newNote(app);
    await app.keyboard.type('all bold');
    // nothing selected: the whole note goes bold
    await app.keyboard.press('ArrowRight');
    await app.keyboard.press('ControlOrMeta+b');
    expect((await elements(app)).find((e) => e.type === 'sticky')!.bold).toBe(true);
    await selectLeft(app, 4);
    await app.keyboard.press('ControlOrMeta+b');
    await app.keyboard.press('Escape');
    const note = (await elements(app)).find((e) => e.type === 'sticky')!;
    expect(note.bold).toBeUndefined();
    expect(note.rich as Marked).toEqual([{ t: 'p', text: 'all bold', marks: [{ from: 0, to: 4, b: true }] }]);
  });

  test('a cell of a note table and of a table shape take formatting', async ({ app }) => {
    // a table in a note
    await newNote(app);
    await app.getByTestId('edit-bar').locator('[data-edit="table"]').click();
    await app.getByTestId('table-insert').click();
    await app.keyboard.type('alpha beta');
    await selectLeft(app, 4);
    await app.getByTestId('edit-bar').locator('[data-edit="strike"]').click();
    // (the note's empty first line stays above the table)
    await expect(app.locator('.rich-editor [data-cell="1:0:0"] [data-s]')).toHaveText('beta');
    await app.keyboard.press('Escape');
    const note = (await elements(app)).find((e) => e.type === 'sticky')!;
    const t = (note.rich as Marked).find((b) => b.t === 'table')!;
    expect(t.marks).toEqual([[[{ from: 6, to: 10, s: true }], null, null], [null, null, null], [null, null, null]]);
    await expect(app.locator(`svg.scene [data-id="${note.id}"] tspan[data-mark="s"]`)).toHaveText('beta');

    // a table shape: the cell, then a row added above keeps the marks with their cell
    await app.locator('.canvas-container').focus();
    await runCommand(app, 'Insert table');
    await expect(app.locator('.table-editor [data-cell="s:0:0"]')).toBeFocused();
    await app.keyboard.type('Owner');
    await selectLeft(app, 5);
    await app.keyboard.press('ControlOrMeta+i');
    await expect(app.locator('.table-editor [data-cell="s:0:0"] [data-i]')).toHaveText('Owner');
    await app.getByTestId('edit-bar').locator('[data-edit="rowAbove"]').click();
    await app.keyboard.press('Escape');
    const shape = (await elements(app)).find((e) => e.type === 'table')! as unknown as { id: string; table: { rows: string[][]; marks: unknown } };
    expect(shape.table.rows[1][0]).toBe('Owner');
    expect(shape.table.marks).toEqual([
      [null, null, null],
      [[{ from: 0, to: 5, i: true }], null, null],
      [null, null, null],
      [null, null, null],
    ]);
    await expect(app.locator(`svg.scene [data-id="${shape.id}"] tspan[data-mark="i"]`)).toHaveText('Owner');
  });

  test('a link on part of a note: added with ⌘K, edited, removed, drawn and opened with ⌘-click', async ({ app }) => {
    await newNote(app);
    await app.keyboard.type('read the docs');
    const field = app.locator('.rich-editor .re-field[data-block="0"]');
    const bar = app.getByTestId('edit-bar');
    const input = bar.locator('[data-link-input]');

    // nothing selected and no link here: nothing to link yet
    await app.keyboard.press('ArrowRight');
    await expect(bar.locator('[data-edit="link"]')).toHaveAttribute('aria-disabled', 'true');

    // ⌘K on the selection: type the address, Enter
    await selectLeft(app, 4);
    await app.keyboard.press('ControlOrMeta+k');
    await expect(input).toBeFocused();
    await app.keyboard.type('example.com/docs');
    await app.keyboard.press('Enter');
    await expect(app.locator('.rich-editor')).toBeFocused();
    await expect(field.locator('[data-href="https://example.com/docs"]')).toHaveText('docs');

    // the caret inside the link: the edit bar shows it, refuses a bad address, and removes it
    await app.keyboard.press('ArrowRight');
    await app.keyboard.press('ArrowLeft');
    await app.keyboard.press('ArrowLeft');
    await bar.locator('[data-edit="link"]').click();
    await expect(input).toHaveValue('https://example.com/docs');
    await input.fill('javascript:alert(1)');
    await input.press('Enter');
    await expect(bar.locator('.mark-link-error')).toBeVisible();
    await shot(app, 'link-menu');
    await bar.locator('[data-link-remove]').click();
    // its only formatting gone, the note is plain text again, the caret where it was
    const plain = app.locator('.text-editor');
    await expect(plain).toBeFocused();
    expect(await plain.evaluate((t: HTMLTextAreaElement) => [t.selectionStart, t.selectionEnd])).toEqual([11, 11]);
    expect((await elements(app)).find((e) => e.type === 'sticky')!.rich).toBeUndefined();

    // linked again, with the button this time
    await app.keyboard.press('ArrowRight');
    await app.keyboard.press('ArrowRight');
    await selectLeft(app, 4);
    await bar.locator('[data-edit="link"]').click();
    await input.fill('example.com/docs');
    await bar.locator('[data-link-apply]').click();
    await expect(field.locator('[data-href]')).toHaveText('docs');
    await shot(app, 'link-editing');
    await app.keyboard.press('Escape');

    const note = (await elements(app)).find((e) => e.type === 'sticky')!;
    expect(note.rich as Marked).toEqual([{ t: 'p', text: 'read the docs', marks: [{ from: 9, to: 13, href: 'https://example.com/docs' }] }]);
    const link = app.locator(`svg.scene [data-id="${note.id}"] a[data-href="https://example.com/docs"]`);
    await expect(link.locator('tspan')).toHaveText('docs');

    // a plain click selects the note; ⌘-click (Ctrl-click) opens the link in a new tab
    await app.evaluate(() => {
      const w = window as unknown as { opened: string[] };
      w.opened = [];
      window.open = ((url: string) => {
        w.opened.push(url);
        return null;
      }) as typeof window.open;
    });
    const box = (await app.locator(`svg.scene [data-id="${note.id}"] [data-link-hit]`).boundingBox())!;
    const [lx, ly] = [box.x + box.width / 2, box.y + box.height / 2];
    const url = app.url();
    await app.mouse.click(lx, ly);
    expect(app.url()).toBe(url);
    expect((await state(app)).selectedIds).toEqual([note.id]);
    expect(await app.evaluate(() => (window as unknown as { opened: string[] }).opened)).toEqual([]);
    await app.keyboard.down('ControlOrMeta');
    await app.mouse.click(lx, ly);
    await app.keyboard.up('ControlOrMeta');
    expect(await app.evaluate(() => (window as unknown as { opened: string[] }).opened)).toEqual(['https://example.com/docs']);
    expect(app.url()).toBe(url);
    await shot(app, 'link');

    // saved with the board
    await expect.poll(async () => (await savedBoards(app)).some((b) => b.includes('"href":"https://example.com/docs"'))).toBe(true);
  });
});
