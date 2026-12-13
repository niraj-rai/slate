import AxeBuilder from '@axe-core/playwright';
import type { Page, Route } from '@playwright/test';
import { test, expect as base, menuRow, openMenu } from './fixtures';

// drawing the first diagram loads the icon sets, which takes a while on a cold dev server
const expect = base.configure({ timeout: 30_000 });

/**
 * Embedding boards in other pages (src/lib/embed.ts): the Share dialog's embed code, the read-only
 * viewer it opens in an <iframe> on someone else's page, and a cloud board's live embed.
 */

const FLOW = 'flowchart LR\n  Idea --> Sketch --> Review --> Ship';
// …and the first diagram on a phone-sized page, under load, can take longer than a test's usual 30 s
test.describe.configure({ timeout: 90_000 });

const SHOTS = process.env.EMBED_SHOTS; // a folder to save the PR's screenshots in

/** Draws a Mermaid diagram on the board, as the code panel would. */
async function drawFlow(page: Page) {
  await page.evaluate(async (code) => {
    const load = (path: string) => import(path);
    const { applyCode } = await load('/src/dsl/apply.ts');
    const { useStore } = await load('/src/store/store.ts');
    await applyCode(code, false, 'replace');
    useStore.getState().set({ boardName: 'Release flow' });
  }, FLOW);
  await expect.poll(() => page.locator('.canvas-container svg text').count()).toBeGreaterThan(3);
}

async function openShare(page: Page) {
  await openMenu(page);
  await menuRow(page, 'Share').click();
  await expect(page.getByTestId('embed-section')).toBeVisible();
}

const code = (page: Page) => page.getByTestId('embed-code');
const format = (page: Page, name: string) => page.getByTestId('embed-section').getByRole('radio', { name, exact: true });

/** Someone else's page (a wiki, say) with the copied embed code pasted in. */
async function hostPage(page: Page, snippet: string) {
  await page.route('**/wiki-page.html', (route: Route) =>
    route.fulfill({
      contentType: 'text/html',
      body: `<!DOCTYPE html><html><head><meta name="viewport" content="width=device-width"><title>Team wiki</title></head><body style="font:15px system-ui;margin:16px;background:#fafafa"><h1 style="font-size:20px">Release process</h1><p>How a change gets from an idea to production:</p>${snippet}<p>Questions? Ask in #releases.</p></body></html>`,
    }),
  );
  await page.goto('/wiki-page.html');
  return page.frameLocator('iframe');
}

test.describe('embedding boards', () => {
  test('the Share dialog gives an iframe, an embed link, an HTML image and the Mermaid code', async ({ app }) => {
    await drawFlow(app);
    await openShare(app);

    // an iframe by default, of this app opened as a read-only embed of a snapshot of the board
    await expect(format(app, 'Iframe')).toHaveAttribute('aria-checked', 'true');
    await expect(code(app)).toHaveValue(/^<iframe src="http:\/\/localhost:\d+\/\?embed=1#share=[\w-]+" title="Release flow" width="100%" height="\d+"/);
    if (SHOTS) await app.screenshot({ path: `${SHOTS}/share-embed-${test.info().project.name}.png` });

    await format(app, 'Embed link').click();
    await app.getByRole('combobox', { name: 'Embed theme' }).selectOption('dark');
    await expect(code(app)).toHaveValue(/^http:\/\/localhost:\d+\/\?embed=1&theme=dark#share=[\w-]+$/);

    await format(app, 'HTML image').click();
    await expect(code(app)).toHaveValue(/^<figure [^>]*><svg style="max-width:100%;height:auto" xmlns="http:\/\/www\.w3\.org\/2000\/svg"/);
    await expect(app.getByRole('button', { name: 'Download .html' })).toBeEnabled();

    await format(app, 'Mermaid').click();
    await expect(code(app)).toHaveValue('```mermaid\n' + FLOW + '\n```');
    await expect(app.getByRole('button', { name: 'Copy embed code' })).toBeEnabled();
  });

  test('a board without Mermaid diagrams offers no Mermaid code', async ({ app }) => {
    await app.evaluate(async () => {
      const { applyCode } = await import('/src/dsl/apply.ts' as string);
      await applyCode('Web > API > Database', false, 'replace');
    });
    await openShare(app);
    await expect(format(app, 'Iframe')).toBeVisible();
    await expect(format(app, 'Mermaid')).toHaveCount(0);
  });

  test('the embed shows the board, read-only, in another page', async ({ app }) => {
    await drawFlow(app);
    await openShare(app);
    const snippet = await code(app).inputValue();
    expect(snippet).toContain('<iframe');

    const frame = await hostPage(app, snippet);
    const embed = frame.getByTestId('embed');
    await expect(embed).toBeVisible();
    await expect(frame.locator('.embed-bar')).toContainText('Release flow');
    await expect.poll(() => frame.locator('.canvas-container svg text').count()).toBeGreaterThan(3);
    // a viewer: no drawing tools, menus or style panel
    await expect(frame.locator('.toolbar')).toHaveCount(0);
    await expect(frame.locator('.main-menu')).toHaveCount(0);
    await expect(frame.locator('.style-panel')).toHaveCount(0);
    if (SHOTS) await app.screenshot({ path: `${SHOTS}/embed-in-page-${test.info().project.name}.png` });

    // opens in the app itself (importing a copy there), in a new tab
    const open = frame.getByTestId('embed-open');
    await expect(open).toHaveAttribute('target', '_blank');
    await expect(open).toHaveAttribute('href', /^http:\/\/localhost:\d+\/#share=[\w-]+$/);

    // read-only: deleting everything changes nothing, and nothing is kept in this browser
    const iframe = app.locator('iframe');
    const box = (await iframe.boundingBox())!;
    await app.mouse.click(box.x + box.width / 2, box.y + box.height / 3);
    await app.keyboard.press('ControlOrMeta+a');
    await app.keyboard.press('Delete');
    const inFrame = app.frames().find((f) => f.url().includes('embed=1'))!;
    const state = () =>
      inFrame.evaluate(async () => {
        const { useStore } = await import('/src/store/store.ts' as string);
        const s = useStore.getState();
        return { count: s.elements.length, viewOnly: s.viewOnly, boardId: s.boardId, zoom: s.viewport.zoom };
      });
    const before = await state();
    expect(before.count).toBeGreaterThan(3);
    expect(before.viewOnly).toBe(true);
    expect(before.boardId).toBeNull();

    // zoom in and back to fit
    await frame.getByRole('button', { name: 'Zoom in' }).click();
    await expect.poll(async () => (await state()).zoom).toBeGreaterThan(before.zoom);
    await frame.getByRole('button', { name: 'Fit the board' }).click();
    await expect.poll(async () => (await state()).zoom).toBeCloseTo(before.zoom, 3);
  });

  test('only what is selected can be embedded', async ({ app }) => {
    await drawFlow(app);
    await app.evaluate(async () => {
      const { useStore } = await import('/src/store/store.ts' as string);
      const { createElement } = await import('/src/lib/element.ts' as string);
      const s = useStore.getState();
      const note = createElement('rectangle', { x: 2000, y: 2000, width: 80, height: 40 });
      s.set({ elements: [...s.elements, note] });
      s.select([s.elements.find((e: { meta?: { source?: string } }) => e.meta?.source === 'code').id]);
    });
    await openShare(app);
    const whole = await code(app).inputValue();
    await app.getByLabel('Only what’s selected').check();
    await expect(code(app)).not.toHaveValue(whole);
    await expect(code(app)).toHaveValue(/^<iframe src=/);
  });

  test('the viewer passes the accessibility checks, light and dark', async ({ app }) => {
    await drawFlow(app);
    await openShare(app);
    await format(app, 'Embed link').click();
    const url = await code(app).inputValue();
    for (const theme of ['light', 'dark'] as const) {
      await app.goto(url.replace('embed=1', `embed=1&theme=${theme}`));
      await expect(app.locator('html')).toHaveAttribute('data-theme', theme);
      await expect.poll(() => app.locator('.canvas-container svg text').count()).toBeGreaterThan(3);
      await app.waitForTimeout(250);
      const { violations } = await new AxeBuilder({ page: app }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22a', 'wcag22aa']).analyze();
      expect(violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${theme} ${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);
    }
  });

  test('an embed with no board says so', async ({ page }) => {
    await page.goto('/?embed=1');
    await expect(page.getByRole('alert')).toContainText('Nothing to show');
    await expect(page.locator('.toolbar')).toHaveCount(0);
  });
});

test.describe('live embeds of cloud boards', () => {
  const TOKEN = 'tok_abcdefghijklmnopqrstuvwxyz0123456789';
  const content = {
    elements: [
      { id: 'e1', type: 'rectangle', x: 0, y: 0, width: 160, height: 80, angle: 0, strokeColor: '#1e1e1e', backgroundColor: '#a5d8ff', fillStyle: 'solid', strokeWidth: 2, roughness: 0, opacity: 1, seed: 1, text: 'Launch', fontSize: 20, fontFamily: 'sans', textAlign: 'center', groupIds: [] },
    ],
  };

  async function api(page: Page, linkOn: boolean) {
    const reply = (route: Route, status: number, body?: unknown) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body ?? {}) });
    await page.route(
      (url) => /^\/(v1|platform)\//.test(url.pathname),
      (route) => {
        const path = new URL(route.request().url()).pathname;
        if (path === '/v1/canvas/client-configuration')
          return reply(route, 200, { edition: 'Cloud', anonymous: { enabled: true }, signIn: { enabled: true }, storage: { locations: ['browser', 'cloud'] }, liveSessions: { relayUrl: null }, copilot: { enabled: false } });
        if (path === '/v1/canvas/session/refresh') return reply(route, 401);
        if (!linkOn) return reply(route, 404, { title: 'Not found' });
        if (path === `/v1/canvas/boards/links/${TOKEN}`)
          return reply(route, 200, { board: { id: 'b_link', name: 'Launch plan', createdAt: '', updatedAt: '', revision: 1, version: 1, elementCount: 1, workspaceId: 'w' }, role: 'Viewer', canJoin: false });
        if (path === `/v1/canvas/boards/links/${TOKEN}/content`) return reply(route, 200, content);
        return reply(route, 404, { title: 'Not found' });
      },
    );
  }

  test('a view link embeds the board as it is now', async ({ page }) => {
    await api(page, true);
    await page.goto(`/b/${TOKEN}?organisation=acme&embed=1`);
    await expect(page.getByTestId('embed')).toBeVisible();
    await expect(page.locator('.embed-bar')).toContainText('Launch plan');
    await expect(page.locator('.canvas-container')).toContainText('Launch');
    await expect(page.getByTestId('embed-open')).toHaveAttribute('href', new RegExp(`/b/${TOKEN}\\?organisation=acme$`));
    // the address stays as it is, so reloading the page shows the board again
    expect(page.url()).toContain(`/b/${TOKEN}`);
  });

  test('a link that was turned off says the board is unavailable', async ({ page }) => {
    await api(page, false);
    await page.goto(`/b/${TOKEN}?embed=1`);
    await expect(page.getByRole('alert')).toContainText('isn’t available');
  });
});
