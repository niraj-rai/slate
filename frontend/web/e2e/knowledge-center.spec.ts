import type { Page, Route } from '@playwright/test';
import { test, expect, isTouch, openMenu, menuRow, reloadApp } from './fixtures';

/**
 * The knowledge center (Help → Diagram guide), Explain this diagram, and handing a question to
 * Copilot from either. Copilot's API is answered here: no model is called.
 */

/** Opens the Help menu (the "?" button) and picks an entry. */
async function helpMenu(page: Page, entry: string) {
  await page.locator('.help-btn').click();
  await page.locator('.help-menu .menu-item').filter({ hasText: entry }).click();
}

/** The board's rendered element that shows this text. */
const onBoard = (page: Page, text: string) => page.locator('.canvas-container g[data-id]').filter({ has: page.locator('text', { hasText: new RegExp(`^${text.replace(/[?]/g, '\\?')}$`) }) }).last();

test.describe('Knowledge center', () => {
  test.setTimeout(90_000);
  test('explains a diagram type, its notation, and inserts the example', async ({ app }) => {
    await helpMenu(app, 'Diagram guide');
    const guide = app.getByTestId('diagram-guide');
    await expect(guide).toBeVisible();
    await guide.locator('[data-guide="sequence"]').click();
    await expect(guide.getByRole('heading', { name: 'Sequence diagram' })).toBeVisible();
    // the notation: sync vs async messages, lifelines, activation bars
    for (const name of ['Lifeline', 'Activation bar', 'Synchronous message', 'Asynchronous message', 'Reply']) await expect(guide.locator('dt', { hasText: new RegExp(`^${name}$`) })).toBeVisible();
    // the example is drawn by the app's own diagram engine
    await guide.locator('.guide-example').scrollIntoViewIfNeeded();
    // (the icon sets load first)
    await expect(guide.locator('.guide-example svg g[data-id]').first()).toBeAttached({ timeout: 45_000 });

    // searching narrows the list
    await guide.getByPlaceholder('Search diagram types').fill('crow');
    await expect(guide.locator('[data-guide]')).toHaveCount(1);
    await guide.locator('[data-guide="erd"]').click();
    await expect(guide.locator('dt', { hasText: 'Many (crow’s foot)' })).toBeVisible();

    await guide.getByTestId('guide-insert').click();
    await expect(app.locator('.help-center')).toHaveCount(0);
    await expect(app.getByText('Example added to the board')).toBeVisible();
    await expect.poll(() => app.locator('.canvas-container').innerText(), { timeout: 45_000 }).toContain('order_items');
  });

  test('Explain this diagram reads the board, and what a selected object means', async ({ app }) => {
    await helpMenu(app, 'Diagram guide');
    await app.getByTestId('diagram-guide').locator('[data-guide="flowchart"]').click();
    await app.getByTestId('guide-insert').click();
    await expect.poll(() => app.locator('.canvas-container').innerText(), { timeout: 45_000 }).toContain('Valid?');
    await app.keyboard.press('Escape');
    const touch = await isTouch(app);
    // on a phone or tablet the panel covers the board, and there's no pointer to hover: select first
    if (touch) await onBoard(app, 'Valid?').click();

    await helpMenu(app, 'Explain this diagram');
    const panel = app.getByTestId('explain-panel');
    await expect(panel.locator('.explain-diagram')).toHaveAttribute('data-kind', 'flowchart');
    await expect(panel).toContainText('This looks like a Flowchart.');

    if (!touch) {
      // pointing at a shape explains it; selecting it keeps it
      await onBoard(app, 'Valid?').hover();
      await expect(panel.getByTestId('explain-object')).toContainText('Under the pointer');
      await onBoard(app, 'Valid?').click();
    }
    const object = panel.getByTestId('explain-object');
    await expect(object).toContainText('Selected');
    await expect(object).toContainText('Decision');
    await expect(object).toContainText('“yes” → Process order');

    // from the panel to the guide for this kind
    await panel.getByRole('button', { name: 'Open the guide' }).click();
    await expect(app.getByTestId('diagram-guide').getByRole('heading', { name: 'Flowchart' })).toBeVisible();
  });

  test('the guide covers the rest of UML, and inserts a deployment example', async ({ app }) => {
    await helpMenu(app, 'Diagram guide');
    const guide = app.getByTestId('diagram-guide');
    for (const id of ['deployment', 'object', 'package', 'timing', 'communication', 'interaction', 'composite', 'profile']) await expect(guide.locator(`[data-guide="${id}"]`)).toHaveCount(1);
    await guide.locator('[data-guide="deployment"]').click();
    await expect(guide.getByRole('heading', { name: 'UML deployment diagram' })).toBeVisible();
    await expect(guide).toContainText('Communication path');
    await app.getByTestId('guide-insert').click();
    await expect.poll(() => app.locator('.canvas-container').innerText(), { timeout: 45_000 }).toContain('orders-service.jar');
  });

  test('Explain names a board made from a template after the template', async ({ app }) => {
    await openMenu(app);
    await menuRow(app, 'Templates').click();
    await app.locator('.tpl-search input').fill('value stream');
    await app.locator('.tpl-card').first().locator('.tpl-actions .primary').click();
    await expect(app.locator('.scene [data-id]').first()).toBeAttached({ timeout: 45_000 });

    await helpMenu(app, 'Explain this diagram');
    const about = app.getByTestId('explain-panel').locator('.explain-diagram');
    await expect(about).toHaveAttribute('data-template', 'value-stream');
    await expect(about).toContainText('This looks like a Value stream map.');
    await expect(about).not.toContainText('Flowchart');
    // the template names its guide, so the button opens the value stream map's, not the flowchart's
    await about.getByRole('button', { name: 'Open the guide' }).click();
    await expect(app.getByTestId('diagram-guide').getByRole('heading', { name: 'Value stream map' })).toBeVisible();
  });
});

/* ---------- Ask Copilot ---------- */

interface Turn {
  text: string;
  context?: { extra?: { shows?: string; selected?: string[] } };
}

/** Signed in, with Copilot on the server: the API answered here, each turn kept. */
async function fakeCopilot(page: Page) {
  const turns: Turn[] = [];
  const reply = (route: Route, status: number, body?: unknown) => route.fulfill({ status, contentType: 'application/json', body: body === undefined ? '' : JSON.stringify(body) });
  const user = { id: 'u_1', email: 'ada@example.test', firstName: 'Ada', lastName: 'L', roles: ['canvas.member'], mfaEnabled: false };
  await page.route((url) => /^\/(v1|platform)\//.test(url.pathname), async (route) => {
    const req = route.request();
    const path = new URL(req.url()).pathname;
    if (path === '/v1/canvas/client-configuration')
      return reply(route, 200, {
        edition: 'Cloud',
        anonymous: { enabled: true },
        signIn: { enabled: true },
        storage: { locations: ['browser', 'cloud'] },
        liveSessions: { relayUrl: null },
        copilot: { enabled: true },
        organisations: { enabled: false, signUp: false, inviteCodeRequired: false, needsApproval: false },
      });
    if (path === '/v1/canvas/session/refresh') return reply(route, 200, { kind: 'session', accessToken: 'token-1', expiresAt: new Date(Date.now() + 1_800_000).toISOString(), user });
    if (path === '/platform/auth/me') return reply(route, 200, { ...user, tenantSlug: 'personal', permissions: ['canvas.boards.view', 'platform.copilot.use'] });
    if (path === '/platform/workspaces' || path === '/v1/canvas/boards' || path === '/v1/canvas/boards/shared' || path === '/platform/copilot/conversations') return reply(route, 200, []);
    if (path === '/platform/copilot/models') return reply(route, 200, { models: [], default: 'test-model' });
    if (path === '/platform/copilot/turns') {
      const body = req.postDataJSON() as Turn;
      turns.push(body);
      const message = { conversationId: 'c1', title: body.text, message: { id: 'm1', role: 'assistant', text: 'It is a decision.', blocks: [], createdAt: new Date().toISOString(), error: null } };
      return route.fulfill({ status: 200, contentType: 'text/event-stream', body: `event: text\ndata: ${JSON.stringify({ text: 'It is a decision.' })}\n\nevent: message\ndata: ${JSON.stringify(message)}\n\n` });
    }
    return reply(route, 404, { title: 'Not found' });
  });
  return turns;
}

test.describe('Ask Copilot from the knowledge center', () => {
  test.setTimeout(90_000);
  test('hands the selected object to the existing Copilot as one question', { tag: '@server' }, async ({ app }) => {
    const turns = await fakeCopilot(app);
    await reloadApp(app);
    await helpMenu(app, 'Diagram guide');
    await app.getByTestId('diagram-guide').locator('[data-guide="flowchart"]').click();
    await app.getByTestId('guide-insert').click();
    await expect.poll(() => app.locator('.canvas-container').innerText(), { timeout: 45_000 }).toContain('Valid?');
    // the inserted example is selected as a whole: select just the decision
    await app.keyboard.press('Escape');
    await onBoard(app, 'Valid?').click();

    await helpMenu(app, 'Explain this diagram');
    const ask = app.getByTestId('explain-panel').getByTestId('ask-copilot');
    await ask.getByRole('textbox').fill('What happens when it fails?');
    // nothing is sent until the person presses Ask
    expect(turns).toHaveLength(0);
    const send = ask.getByRole('button', { name: 'Ask', exact: true });
    // the question is the app's own rounded text box, level with the Ask button and as tall
    const field = ask.locator('.ask-field');
    await expect(field).toHaveCSS('border-top-left-radius', '8px');
    const [f, b] = [(await field.boundingBox())!, (await send.boundingBox())!];
    expect(Math.abs(f.height - b.height)).toBeLessThanOrEqual(1);
    expect(Math.abs(f.y - b.y)).toBeLessThanOrEqual(1);
    await send.click();

    const frame = app.frameLocator('[data-testid="copilot-frame"]');
    await expect(frame.getByText('It is a decision.')).toBeVisible();
    expect(turns).toHaveLength(1);
    expect(turns[0].text).toBe('About “Valid?”: What happens when it fails?');
    // with the board and the selected object, through the Copilot that's already there
    expect(turns[0].context?.extra?.selected).toHaveLength(1);
    expect(turns[0].context?.extra?.shows).toMatch(/diamond shape: "Valid\?" \(selected\)/);
  });
});
