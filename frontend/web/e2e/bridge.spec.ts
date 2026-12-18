import { deflateRawSync } from 'node:zlib';
import type { Frame, Page } from '@playwright/test';
import { test, expect as base, menuRow, openMenu } from './fixtures';

// the first diagram loads the icon sets, which takes a while on a cold dev server
const expect = base.configure({ timeout: 30_000 });
test.describe.configure({ timeout: 90_000 });
// the note page and the app are both on this machine here, and Chrome asks before one local page
// frames another; a real note app frames the public app, where it doesn't
// (a Chrome flag: WebKit won't start with it, and doesn't ask)
test.use({
  launchOptions: [
    async ({ launchOptions, browserName }, use) =>
      use(browserName === 'chromium' ? { ...launchOptions, args: [...(launchOptions.args ?? []), '--disable-features=LocalNetworkAccessChecks'] } : launchOptions),
    { scope: 'worker' },
  ],
});

/**
 * Canvas inside a note app (docs/note-app-plugins.md): the editor bridge (src/lib/bridge.ts) that a
 * plugin drives from the page around the frame, a snapshot embed drawn from its code that hands the
 * page its picture, and the Obsidian code block in the Share dialog.
 */

const board = { type: 'canvas-board', version: 1, name: 'Plan', elements: [], code: 'Web > API > Database' };

type Seen = { source: string; type: string; id?: string; board?: { type: string; name: string; elements: unknown[]; code?: string }; svg?: string };

/**
 * A note app's page on another origin, as the plugin builds it (plugins/obsidian/src/bridge.ts):
 * Canvas in a frame; when it's ready, the board is sent; everything it says is kept in `seen`.
 */
async function notesPage(page: Page, src: string, load?: object) {
  // another origin than the app's (localhost), and still a local one, which may frame localhost
  const notes = new URL(src).origin.replace('localhost', '127.0.0.1');
  await page.route(`${notes}/note.html`, (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: `<!DOCTYPE html><html><head><meta name="viewport" content="width=device-width"><title>Notes</title></head>
<body style="margin:0"><iframe id="f" src="${src}" style="width:100vw;height:100vh;border:0"></iframe>
<script>
  window.seen = [];
  const f = document.getElementById('f');
  addEventListener('message', (ev) => {
    if (ev.source !== f.contentWindow || ev.data?.source !== 'canvas-bridge') return;
    seen.push(ev.data);
    if (ev.data.type === 'ready' && ${JSON.stringify(!!load)}) f.contentWindow.postMessage(${JSON.stringify(load ?? null)}, new URL(f.src).origin);
  });
</script></body></html>`,
    }),
  );
  await page.goto(`${notes}/note.html`);
}

const seen = (page: Page) => page.evaluate(() => (window as unknown as { seen: Seen[] }).seen);
const last = async (page: Page, type: string) => (await seen(page)).filter((m) => m.type === type).at(-1);
const canvasFrame = (page: Page) => expect.poll(() => page.frames().find((f) => f.url().includes('bridge=1'))).toBeTruthy().then(() => page.frames().find((f) => f.url().includes('bridge=1'))!);

test.describe('Canvas in a note app', () => {
  test('edits a note’s board in a frame and sends it back as it changes', async ({ page, baseURL }) => {
    await notesPage(page, `${baseURL}/?bridge=1`, { source: 'canvas-bridge', type: 'load', id: 'Boards/plan.xdraw', app: 'Obsidian', board });
    const frame = page.frameLocator('#f');

    // the board arrives, drawn from its code, with a banner saying whose it is
    await expect(frame.getByTestId('bridge-banner')).toContainText('Editing a board from Obsidian');
    await expect.poll(() => frame.locator('.canvas-container svg text').count()).toBeGreaterThan(2);
    await expect.poll(async () => (await last(page, 'loaded'))?.id).toBe('Boards/plan.xdraw');
    // no welcome or tour in someone else's page
    await expect(frame.locator('.onboarding, .tour')).toHaveCount(0);

    // an edit goes back to the page: the board under the neutral type, and a picture of it
    const inFrame: Frame = await canvasFrame(page);
    const before = await inFrame.evaluate(async () => (await import('/src/store/store.ts' as string)).useStore.getState().elements.length);
    await inFrame.evaluate(async () => {
      const { useStore } = await import('/src/store/store.ts' as string);
      const { createElement } = await import('/src/lib/element.ts' as string);
      const s = useStore.getState();
      s.addElements([createElement('rectangle', { x: 0, y: 400, width: 120, height: 60 }, s.style)]);
    });
    await expect.poll(async () => (await last(page, 'change'))?.board?.elements.length).toBe(before + 1);
    const change = (await last(page, 'change'))!;
    expect(change.id).toBe('Boards/plan.xdraw');
    expect(change.board!.type).toBe('canvas-board');
    expect(change.board!.code).toBe(board.code);
    expect(change.svg).toMatch(/^<svg /);

    // Done sends it once more, and says it's saved there
    await frame.getByTestId('bridge-done').click();
    await expect.poll(async () => (await last(page, 'done'))?.board?.elements.length).toBe(before + 1);
    await expect(frame.getByTestId('bridge-banner')).toContainText('Saved in Obsidian');
  });

  test('shows none of this browser’s boards before the page sends one', async ({ page, baseURL }) => {
    await notesPage(page, `${baseURL}/?bridge=1`);
    const frame = page.frameLocator('#f');
    await expect(frame.getByTestId('bridge-banner')).toContainText('Waiting for the board');
    await expect.poll(async () => (await last(page, 'ready'))?.type).toBe('ready');
    const inFrame = await canvasFrame(page);
    expect(await inFrame.evaluate(async () => (await import('/src/store/store.ts' as string)).useStore.getState().boardId)).toBeNull();
  });

  test('a snapshot of only code is drawn, and hands its picture to the page', async ({ page, baseURL }) => {
    const packed = deflateRawSync(Buffer.from(JSON.stringify(board))).toString('base64url');
    await notesPage(page, `${baseURL}/?embed=1&notify=1#share=${packed}`);
    const frame = page.frameLocator('#f');
    await expect(frame.getByTestId('embed')).toBeVisible();
    await expect.poll(() => frame.locator('.canvas-container svg text').count()).toBeGreaterThan(2);
    await expect.poll(async () => (await last(page, 'rendered'))?.svg?.slice(0, 5)).toBe('<svg ');
  });

  test('the Share dialog copies a board as an Obsidian code block', async ({ app }) => {
    await app.evaluate(async () => {
      const { applyCode } = await import('/src/dsl/apply.ts' as string);
      const { useStore } = await import('/src/store/store.ts' as string);
      await applyCode('Web > API > Database', false, 'replace');
      useStore.getState().set({ boardName: 'Stack' });
    });
    await openMenu(app);
    await menuRow(app, 'Share').click();
    await app.getByTestId('embed-section').getByRole('radio', { name: 'Obsidian', exact: true }).click();
    const value = await app.getByTestId('embed-code').inputValue();
    const [open, json, close] = value.split('\n');
    expect(open).toBe('```canvas-board');
    expect(close).toBe('```');
    const file = JSON.parse(json);
    expect(file).toMatchObject({ type: 'canvas-board', name: 'Stack' });
    expect(file.elements.length).toBeGreaterThan(2);
    await expect(app.getByRole('button', { name: 'Copy embed code' })).toBeEnabled();
  });
});
