import type { Page } from '@playwright/test';
import { test, expect as base, menuRow, openMenu } from './fixtures';

// the first diagram loads the icon sets, which takes a while on a cold dev server
const expect = base.configure({ timeout: 30_000 });
test.describe.configure({ timeout: 90_000 });

/**
 * PNG and SVG exports that carry their board (src/lib/sourceImage.ts): a picture that has been
 * through a note app or an email comes back as the board when it's dropped on the app or opened.
 */

const elementCount = (page: Page) => page.evaluate(async () => (await import('/src/store/store.ts' as string)).useStore.getState().elements.length);

async function drawStack(page: Page) {
  await page.evaluate(async () => {
    const { applyCode } = await import('/src/dsl/apply.ts' as string);
    const { useStore } = await import('/src/store/store.ts' as string);
    await applyCode('Web > API > Database', false, 'replace');
    useStore.getState().set({ boardName: 'Stack' });
  });
  await expect.poll(() => page.locator('.canvas-container svg text').count()).toBeGreaterThan(2);
}

/** Exports as PNG or SVG from the Export dialog and returns the file's bytes. */
async function exported(page: Page, kind: 'PNG' | 'SVG') {
  const [download] = await Promise.all([page.waitForEvent('download'), page.locator('.modal .row button', { hasText: new RegExp(`^${kind}$`) }).click()]);
  const chunks: Buffer[] = [];
  for await (const chunk of await download.createReadStream()) chunks.push(chunk as Buffer);
  return Buffer.concat(chunks);
}

async function newEmptyBoard(page: Page) {
  await page.evaluate(async () => {
    const { createBoard } = await import('/src/store/boards.ts' as string);
    await createBoard('Empty', [], '');
  });
  await expect.poll(() => elementCount(page)).toBe(0);
}

/** Drops a file on the canvas, as from the desktop. */
async function drop(page: Page, bytes: Buffer, name: string, type: string) {
  await page.evaluate(
    ({ b64, name, type }) => {
      const bin = atob(b64);
      const file = new File([Uint8Array.from(bin, (c) => c.charCodeAt(0))], name, { type });
      const dt = new DataTransfer();
      dt.items.add(file);
      const target = document.querySelector('.canvas-container')!;
      const at = { bubbles: true, cancelable: true, dataTransfer: dt, clientX: innerWidth / 2, clientY: innerHeight / 2 };
      target.dispatchEvent(new DragEvent('dragover', at));
      target.dispatchEvent(new DragEvent('drop', at));
    },
    { b64: bytes.toString('base64'), name, type },
  );
}

test.describe('pictures that carry their board', () => {
  test('an exported PNG and SVG come back as the board, by dropping or opening them', async ({ app }) => {
    await drawStack(app);
    const drawn = await elementCount(app);
    await openMenu(app);
    await menuRow(app, 'Export image').click();
    await expect(app.getByTestId('export-with-board')).toBeChecked();
    const png = await exported(app, 'PNG');
    const svg = (await exported(app, 'SVG')).toString('utf8');
    expect(png.subarray(1, 4).toString()).toBe('PNG');
    expect(png.includes(Buffer.from('tEXtcanvas-board\0'))).toBe(true);
    expect(svg).toMatch(/<metadata id="canvas-board" data-encoding="deflate-raw;base64">/);
    await app.keyboard.press('Escape');

    // dropped on a board: the board's elements, editable, not a picture
    await newEmptyBoard(app);
    await drop(app, png, 'Stack.png', 'image/png');
    await expect(app.getByText('Added the board kept in that picture')).toBeVisible();
    await expect.poll(() => elementCount(app)).toBe(drawn);
    expect(await app.evaluate(async () => (await import('/src/store/store.ts' as string)).useStore.getState().elements.some((e: { type: string }) => e.type === 'image'))).toBe(false);

    // opened from the menu: a board of its own, named as it was
    await openMenu(app);
    // Open is a group: a flyout with a mouse, in place on touch
    await menuRow(app, 'Open').click();
    const [chooser] = await Promise.all([app.waitForEvent('filechooser'), app.locator('.menu-item', { hasText: 'Open file' }).first().click()]);
    await chooser.setFiles({ name: 'Stack.svg', mimeType: 'image/svg+xml', buffer: Buffer.from(svg) });
    await expect.poll(() => app.evaluate(async () => (await import('/src/store/store.ts' as string)).useStore.getState().boardName)).toBe('Stack');
    await expect.poll(() => elementCount(app)).toBe(drawn);
  });

  test('a picture exported without its board drops in as a picture', async ({ app }) => {
    await drawStack(app);
    await openMenu(app);
    await menuRow(app, 'Export image').click();
    await app.getByTestId('export-with-board').uncheck();
    const png = await exported(app, 'PNG');
    expect(png.includes(Buffer.from('canvas-board'))).toBe(false);
    await app.keyboard.press('Escape');
    await newEmptyBoard(app);
    await drop(app, png, 'Stack.png', 'image/png');
    await expect.poll(() => app.evaluate(async () => (await import('/src/store/store.ts' as string)).useStore.getState().elements.map((e: { type: string }) => e.type))).toEqual(['image']);
  });
});
