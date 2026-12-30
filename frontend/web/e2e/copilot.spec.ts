import type { Page, Route } from '@playwright/test';
import { test, expect, drawRectangle, menuRow, openMenu, ASSISTANT, ASSISTANT_SHORT, reloadApp } from './fixtures';

/**
 * Copilot beside the board (phase 3 slice 2): the platform's panel in its frame (copilot.html),
 * told what the board shows, answering as it's written, and a citation selecting the element it
 * names. The API is answered here; the server's tests cover the rest.
 */
const config = (copilot: boolean) => ({
  edition: 'Cloud',
  anonymous: { enabled: true },
  signIn: { enabled: true },
  storage: { locations: ['browser', 'cloud'] },
  liveSessions: { relayUrl: null },
  copilot: { enabled: copilot },
  organisations: { enabled: false, signUp: false, inviteCodeRequired: false, needsApproval: false },
});
const user = { id: 'u_1', email: 'ada@example.test', firstName: 'Ada', lastName: 'L', roles: ['canvas.member'], mfaEnabled: false };
const session = () => ({ kind: 'session', accessToken: 'token-1', expiresAt: new Date(Date.now() + 1_800_000).toISOString(), user });

interface Turn {
  accept: string | null;
  authorization: string | null;
  body: { text: string; model?: string; mode?: string; images?: { mediaType: string; data: string }[]; context?: { record?: { type: string }; extra?: { shows?: string; selected?: string[] } } };
}

/** A reply that offers something to put on the board: one block, as the server passes it on. */
const offering = (block: unknown) => ({ text: 'Here it is.', blocks: [block] });

async function fakeApi(
  page: Page,
  {
    copilot = true,
    permissions = ['canvas.boards.view', 'platform.copilot.use'],
    answer,
    models = { models: [], default: 'qwen3:1.7b' },
    drafts = [],
  }: {
    copilot?: boolean;
    permissions?: string[];
    answer?: { text: string; blocks: unknown[] };
    models?: { models: { id: string; label: string }[]; default: string };
    /** What the server streams of a block still being written, before the reply. */
    drafts?: { renderer: string; data: unknown }[];
  } = {},
) {
  const turns: Turn[] = [];
  const reply = (route: Route, status: number, body?: unknown) => route.fulfill({ status, contentType: 'application/json', body: body === undefined ? '' : JSON.stringify(body) });

  await page.route((url) => /^\/(v1|platform)\//.test(url.pathname), async (route) => {
    const req = route.request();
    const path = new URL(req.url()).pathname;
    if (path === '/v1/canvas/client-configuration') return reply(route, 200, config(copilot));
    if (path === '/v1/canvas/session/refresh') return reply(route, 200, session());
    if (path === '/platform/auth/me') return reply(route, 200, { ...user, tenantSlug: 'personal', permissions });
    if (path === '/platform/workspaces') return reply(route, 200, []);
    if (path === '/v1/canvas/boards' || path === '/v1/canvas/boards/shared') return reply(route, 200, []);
    if (path === '/platform/copilot/conversations') return reply(route, 200, []);
    if (path === '/platform/copilot/models') return reply(route, 200, models);
    if (path === '/platform/copilot/turns') {
      const body = req.postDataJSON() as Turn['body'];
      turns.push({ accept: await req.headerValue('accept'), authorization: await req.headerValue('authorization'), body });
      const id = /\[([^\]]+)\] rectangle shape/.exec(body.context?.extra?.shows ?? '')?.[1] ?? 'missing';
      const message = {
        conversationId: 'c1',
        title: body.text,
        message: {
          id: 'm1',
          role: 'assistant',
          text: answer?.text ?? 'One rectangle, on its own.',
          // no url, as a real model wrote it: the frame links a citation of an element on the board
          blocks: answer?.blocks ?? [{ kind: 'citations', citations: [{ id, label: 'The rectangle' }, { id: 'not-on-the-board', label: 'Something else' }] }],
          createdAt: new Date().toISOString(),
          error: null,
        },
      };
      const sse = (event: string, data: unknown) => `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
      return route.fulfill({
        status: 200,
        contentType: 'text/event-stream',
        body:
          (answer ? sse('text', { text: answer.text }) : sse('text', { text: 'One rectangle, ' }) + sse('text', { text: 'on its own.' })) +
          drafts.map((d) => sse('draft', d)).join('') +
          sse('message', message),
      });
    }
    return reply(route, 404, { title: 'Not found' });
  });
  return turns;
}

test.describe('Copilot beside the board', () => {
  test('offers the models the server lists, and a chosen one goes with the turn', { tag: '@server' }, async ({ app }) => {
    const turns = await fakeApi(app, {
      models: { models: [{ id: 'claude-opus-5-5', label: 'Claude Opus 5.5' }, { id: 'claude-sonnet-5-5', label: 'Claude Sonnet 5.5' }], default: 'claude-opus-5-5' },
    });
    await reloadApp(app);

    await openCopilot(app);
    const frame = app.frameLocator('[data-testid="copilot-frame"]');
    // the model is behind the gear in the message box; the line under it says which answers
    await expect(frame.getByTestId('copilot-settings-summary')).toHaveText('Interactive · Claude Opus 5.5');
    await frame.getByTestId('copilot-settings').click();
    const picker = frame.getByTestId('copilot-model');
    await expect(picker).toHaveValue('claude-opus-5-5');
    await frame.getByTestId('copilot-settings-dialog').press('Escape');
    // signed in, the key is the server's business: no key button
    await expect(frame.getByTestId('copilot-key-button')).toHaveCount(0);

    // the default answers unasked
    await frame.getByRole('textbox').fill('What is on this board?');
    await frame.getByRole('textbox').press('Enter');
    await expect(frame.getByText('One rectangle, on its own.')).toBeVisible();
    expect(turns[0].body.model).toBeUndefined();
    expect(turns[0].body.mode).toBe('interactive');

    await frame.getByTestId('copilot-settings').click();
    await picker.selectOption('claude-sonnet-5-5');
    await frame.getByTestId('copilot-settings-dialog').press('Escape');
    await frame.getByRole('textbox').fill('And now?');
    await frame.getByRole('textbox').press('Enter');
    await expect.poll(() => turns.length).toBe(2);
    expect(turns[1].body.model).toBe('claude-sonnet-5-5');
  });

  test('offers no picker when the server lists one model or none', { tag: '@server' }, async ({ app }) => {
    await fakeApi(app);
    await reloadApp(app);
    await openCopilot(app);
    const frame = app.frameLocator('[data-testid="copilot-frame"]');
    await expect(frame.getByRole('complementary', { name: ASSISTANT })).toBeVisible();
    // the gear still offers the modes, but no model to choose
    await frame.getByTestId('copilot-settings').click();
    await expect(frame.getByTestId('copilot-mode')).toBeVisible();
    await expect(frame.getByTestId('copilot-model')).toHaveCount(0);
  });

  test('in Auto a diagram goes on the board as it arrives, and one undo takes it off', { tag: '@server' }, async ({ app }) => {
    const turns = await fakeApi(app, {
      answer: offering({ kind: 'custom', renderer: 'canvas.diagram-preview', title: 'Payments', data: { code: 'flowchart\nApi > Ledger', mode: 'insert' } }),
    });
    await reloadApp(app);
    await openCopilot(app);
    const frame = app.frameLocator('[data-testid="copilot-frame"]');
    await frame.getByTestId('copilot-settings').click();
    await frame.getByTestId('copilot-mode-auto').click();
    await frame.getByTestId('copilot-settings-dialog').press('Escape');
    await expect(frame.getByTestId('copilot-settings-summary')).toHaveText('Auto');

    await frame.getByRole('textbox').fill('Draw the payments flow');
    await frame.getByRole('textbox').press('Enter');
    await expect.poll(() => turns.length).toBe(1);
    expect(turns[0].body.mode).toBe('auto');

    // nothing pressed: it is on the board once its preview has drawn
    await expect.poll(() => boardText(app), { timeout: 20_000 }).toContain('Ledger');
    await expect(frame.getByRole('button', { name: 'On the board' })).toBeDisabled();

    // on a phone the panel covers the board: close it first, then undo once
    await frame.getByRole('button', { name: 'Close the assistant' }).click();
    await app.getByRole('button', { name: /^Undo/ }).click();
    await expect.poll(() => boardText(app)).not.toContain('Ledger');
  });

  test('answers about the board in front of the person, and a citation selects what it names', { tag: '@server' }, async ({ app }) => {
    const turns = await fakeApi(app);
    await reloadApp(app);
    await drawRectangle(app);
    await app.keyboard.press('Escape');
    // the shape's quick toolbar shows while something is selected, on every screen
    await expect(app.locator('.quick-toolbar')).toHaveCount(0);

    await openCopilot(app);
    const frame = app.frameLocator('[data-testid="copilot-frame"]');
    await expect(frame.getByRole('complementary', { name: ASSISTANT })).toBeVisible();

    await frame.getByRole('textbox').fill('What is on this board?');
    await frame.getByRole('textbox').press('Enter');
    await expect(frame.getByText('One rectangle, on its own.')).toBeVisible();

    // asked as a stream, with the board's sign-in (handed over by the board, not refreshed again)
    expect(turns[0].accept).toContain('text/event-stream');
    expect(turns[0].authorization).toBe('Bearer token-1');
    // and told what the board shows, with each element's id
    expect(turns[0].body.context?.record?.type).toBe('board');
    expect(turns[0].body.context?.extra?.shows).toMatch(/^\[[^\]]+\] rectangle shape/);

    // a citation of something not on the board stays plain text
    await expect(frame.getByRole('button', { name: 'Something else' })).toHaveCount(0);
    await frame.getByRole('button', { name: 'The rectangle' }).click();
    await expect(app.locator('.quick-toolbar')).toBeVisible();
  });

  test('docks beside the board, which keeps its own controls, and closes', async ({ app }) => {
    await fakeApi(app);
    await reloadApp(app);
    const button = app.getByTestId('copilot-button');
    const frame = app.getByTestId('copilot-frame');

    await openCopilot(app);
    await expect(frame).toHaveClass(/copilot-docked/);

    if (app.viewportSize()!.width > 900) {
      // wide: the board narrows beside the panel, so nothing of it is underneath, Copilot's button included
      const board = await app.locator('.app').boundingBox();
      const panel = await frame.boundingBox();
      expect(board!.x + board!.width).toBeLessThanOrEqual(panel!.x + 1);
      await button.click();
    } else {
      // narrower: the panel covers the board, and closes from its own button
      await app.frameLocator('[data-testid="copilot-frame"]').getByRole('button', { name: 'Close the assistant' }).click();
    }

    await expect(frame).toHaveClass(/copilot-closed/);
    if (app.viewportSize()!.width > 600) await expect(button).toHaveAttribute('aria-pressed', 'false');
  });

  test('without a model it runs in the browser on the person’s own key; a role without it isn’t offered it at all', { tag: '@server' }, async ({ app }) => {
    await fakeApi(app, { copilot: false });
    await reloadApp(app);
    await openCopilot(app);
    await expect(app.getByTestId('copilot-frame')).toHaveAttribute('src', '/copilot.html?mode=browser');

    // signed in where Copilot answers, but the organisation's roles don't give it to this person
    await app.unrouteAll();
    await fakeApi(app, { permissions: ['canvas.boards.view'] });
    await reloadApp(app);
    await expect(app.locator('.top-right .pill').first()).toBeVisible();
    await expect(app.getByTestId('copilot-button')).toHaveCount(0);
  });

  test('in Auto the diagram being written is drawn faintly on the board, and goes if no diagram comes', { tag: '@server' }, async ({ app }) => {
    await fakeApi(app, {
      answer: { text: 'On second thoughts, no diagram.', blocks: [] },
      drafts: [
        { renderer: 'canvas.diagram-preview', data: { code: 'flowchart\nApi > Ledger\n', mode: 'insert' } },
        { renderer: 'canvas.diagram-preview', data: { code: 'flowchart\nApi > Ledger\nLedger > Bank\n', mode: 'insert' } },
      ],
    });
    await reloadApp(app);
    await openCopilot(app);
    const frame = app.frameLocator('[data-testid="copilot-frame"]');
    await frame.getByTestId('copilot-settings').click();
    await frame.getByTestId('copilot-mode-auto').click();
    await frame.getByTestId('copilot-settings-dialog').press('Escape');
    await frame.getByRole('textbox').fill('Draw the payments flow');
    await frame.getByRole('textbox').press('Enter');

    // a ghost, not the board: it isn't something undo, saving or a live session sees
    const ghost = app.getByTestId('copilot-draft');
    await expect(ghost).toContainText('Bank', { timeout: 20_000 });
    expect(await app.evaluate(() => document.querySelector('[data-testid="copilot-draft"]')?.closest('svg.scene') !== null)).toBe(true);
    await expect(app.getByRole('button', { name: /^Undo/ })).toBeDisabled();

    // the reply ended with no diagram: the ghost goes, and nothing was put on the board
    await expect(ghost).toHaveCount(0, { timeout: 10_000 });
    expect(await boardText(app)).not.toContain('Ledger');
  });

  test('a diagram it offers is drawn in the reply, and goes on the board when the person presses Insert', { tag: '@server' }, async ({ app }) => {
    await fakeApi(app, {
      answer: offering({ kind: 'custom', renderer: 'canvas.diagram-preview', title: 'Payments', data: { code: 'flowchart\nApi > Ledger', mode: 'insert' } }),
    });
    await reloadApp(app);
    const frame = await ask(app, 'Draw the payments flow');

    // drawn by the app's own engine, before anything is on the board
    // the first preview loads the diagram engine into the frame
    await expect(frame.getByRole('img', { name: 'A preview of the diagram' })).toBeVisible({ timeout: 20_000 });
    expect(await boardText(app)).not.toContain('Ledger');

    await frame.getByRole('button', { name: 'Insert on the board' }).click();
    await expect(app.getByText(`${ASSISTANT}’s diagram is on the board.`)).toBeVisible();
    await expect.poll(() => boardText(app)).toContain('Ledger');
    // pressed once: the reply's button is spent
    await expect(frame.getByRole('button', { name: 'On the board' })).toBeDisabled();
  });

  test('diagram code that can’t be drawn says why, and offers nothing to press', { tag: '@server' }, async ({ app }) => {
    await fakeApi(app, { answer: offering({ kind: 'custom', renderer: 'canvas.diagram-preview', data: { code: 'flowchart\ngroup Open {' } }) });
    await reloadApp(app);
    const frame = await ask(app, 'Draw something');

    await expect(frame.getByRole('alert')).toContainText('This diagram can’t be drawn', { timeout: 20_000 });
    await expect(frame.getByRole('button', { name: 'Insert on the board' })).toHaveCount(0);
    await frame.getByRole('button', { name: 'Show the code' }).click();
    await expect(frame.getByText('group Open {')).toBeVisible();
  });

  test('ideas it offers go on the board as sticky notes when the person presses Add', { tag: '@server' }, async ({ app }) => {
    await fakeApi(app, {
      answer: offering({
        kind: 'custom',
        renderer: 'canvas.stickies-preview',
        data: { topic: 'Onboarding', themes: [{ name: 'First day', ideas: ['Pair with a buddy', 'Ship a small fix'] }, { name: 'First month', ideas: ['Own a feature'] }] },
      }),
    });
    await reloadApp(app);
    const frame = await ask(app, 'Ideas for onboarding');

    await expect(frame.getByTestId('stickies-preview')).toContainText('Pair with a buddy');
    await frame.getByRole('button', { name: 'Add to the board' }).click();
    await expect(app.getByText('The ideas are on the board.')).toBeVisible();
    await expect.poll(() => boardText(app)).toContain('Own a feature');
  });

  test('a picture goes with the question', { tag: '@server' }, async ({ app }) => {
    const turns = await fakeApi(app);
    await reloadApp(app);
    await openCopilot(app);
    const frame = app.frameLocator('[data-testid="copilot-frame"]');
    await expect(frame.getByRole('button', { name: 'Attach an image' })).toBeVisible();

    await frame.getByTestId('copilot-image-input').setInputFiles({ name: 'sketch.png', mimeType: 'image/png', buffer: Buffer.from([0x89, 0x50, 0x4e, 0x47, 1, 2, 3]) });
    await expect(frame.getByRole('list', { name: 'Attached images' })).toBeVisible();
    await frame.getByRole('textbox').fill('Recreate this sketch as a diagram');
    await frame.getByRole('textbox').press('Enter');

    await expect.poll(() => turns.length).toBe(1);
    expect(turns[0].body.images).toEqual([{ mediaType: 'image/png', data: Buffer.from([0x89, 0x50, 0x4e, 0x47, 1, 2, 3]).toString('base64') }]);
  });
});

/** Opens Copilot and asks, returning the frame. */
async function ask(page: Page, question: string) {
  await openCopilot(page);
  const frame = page.frameLocator('[data-testid="copilot-frame"]');
  await frame.getByRole('textbox').fill(question);
  await frame.getByRole('textbox').press('Enter');
  await expect(frame.getByText('Here it is.')).toBeVisible();
  return frame;
}

/** The text on the board's elements, from its rendered SVG. */
const boardText = (page: Page) => page.locator('.canvas-container').innerText();

/**
 * Without an account: Copilot runs in the browser on the person's own Anthropic key, straight to
 * Anthropic's API, which is answered here in its own streaming format.
 */
test.describe('Copilot in the browser, on the person’s own key', () => {
  const anthropic = (text: string) =>
    [
      ['message_start', { type: 'message_start', message: { id: 'msg_1', type: 'message', role: 'assistant', model: 'claude-opus-5-5', content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 10, output_tokens: 1 } } }],
      ['content_block_start', { type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } }],
      ...[text.slice(0, 30), text.slice(30)].map((piece) => ['content_block_delta', { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: piece } }]),
      ['content_block_stop', { type: 'content_block_stop', index: 0 }],
      ['message_delta', { type: 'message_delta', delta: { stop_reason: 'end_turn', stop_sequence: null }, usage: { output_tokens: 40 } }],
      ['message_stop', { type: 'message_stop' }],
    ]
      .map(([event, data]) => `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)
      .join('');

  async function signedOut(page: Page) {
    const asked: { key: string | null; body: { model: string; messages: { content: unknown }[] } }[] = [];
    const reply = (route: Route, status: number, body?: unknown) => route.fulfill({ status, contentType: 'application/json', body: body === undefined ? '' : JSON.stringify(body) });
    await page.route((url) => /^\/(v1|platform)\//.test(url.pathname), (route) => {
      const path = new URL(route.request().url()).pathname;
      if (path === '/v1/canvas/client-configuration') return reply(route, 200, config(false));
      if (path === '/v1/canvas/session/refresh') return reply(route, 401, {});
      return reply(route, 404, { title: 'Not found' });
    });
    const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'POST, OPTIONS' };
    await page.route('https://api.anthropic.com/**', async (route) => {
      const req = route.request();
      if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
      asked.push({ key: await req.headerValue('authorization'), body: req.postDataJSON() });
      const answer = JSON.stringify({
        reply: 'Here is a diagram for you to add.',
        blocks: [{ kind: 'custom', renderer: 'canvas.diagram-preview', title: 'Payments', data: { code: 'flowchart\nApi > Ledger', mode: 'insert' } }],
      });
      return route.fulfill({ status: 200, headers: { ...cors, 'content-type': 'text/event-stream' }, body: anthropic(answer) });
    });
    return asked;
  }

  test('asks for a key, then answers straight from Anthropic, and Insert puts the diagram on the board', async ({ app }) => {
    const asked = await signedOut(app);
    await reloadApp(app);

    await openCopilot(app);
    const frame = app.frameLocator('[data-testid="copilot-frame"]');
    await expect(app.getByTestId('copilot-frame')).toHaveAttribute('src', '/copilot.html?mode=browser');

    // no key yet: the frame asks for one, kept where the old AI assistant kept it
    await expect(frame.getByTestId('copilot-key')).toBeVisible();
    await frame.getByLabel('Anthropic API key').fill('sk-ant-e2e-test');
    await frame.getByRole('button', { name: 'Save' }).click();
    await expect(frame.getByTestId('copilot-key')).toHaveCount(0);
    expect(await app.evaluate(() => JSON.parse(localStorage.getItem('slate:ai') ?? '{}').apiKey)).toBe('sk-ant-e2e-test');

    await frame.getByRole('textbox').fill('Draw the payments flow');
    await frame.getByRole('textbox').press('Enter');
    await expect(frame.getByText('Here is a diagram for you to add.')).toBeVisible();

    // sent to Anthropic only, with the person's key and the board in front of them
    expect(asked).toHaveLength(1);
    expect(asked[0].key).toBe('Bearer sk-ant-e2e-test');
    expect(asked[0].body.model).toBe('claude-opus-5-5');
    expect(JSON.stringify(asked[0].body.messages[0].content)).toContain('<record-text>');

    await frame.getByRole('button', { name: 'Insert on the board' }).click();
    await expect(app.getByText(`${ASSISTANT}’s diagram is on the board.`)).toBeVisible();
    await expect.poll(() => boardText(app)).toContain('Ledger');

    // another model, chosen behind the composer's gear, answers the next turn
    await frame.getByTestId('copilot-settings').click();
    await frame.getByTestId('copilot-model').selectOption('claude-haiku-5-5');
    await frame.getByTestId('copilot-settings-dialog').press('Escape');
    await frame.getByRole('textbox').fill('And again, smaller');
    await frame.getByRole('textbox').press('Enter');
    await expect.poll(() => asked.length).toBe(2);
    expect(asked[1].body.model).toBe('claude-haiku-5-5');

    // the key can be changed from Copilot, which shows only its last characters
    await frame.getByTestId('copilot-key-button').click();
    await expect(frame.getByLabel('Anthropic API key')).toHaveAttribute('placeholder', '•••• test');
    await frame.getByRole('button', { name: 'Remove the key' }).click();
    expect(await app.evaluate(() => JSON.parse(localStorage.getItem('slate:ai') ?? '{}').apiKey)).toBe('');
  });
});

/**
 * Opens Copilot as the person would: its button beside the board, or on a phone, where there's no
 * room for it there, the main menu.
 */
async function openCopilot(page: Page) {
  if (page.viewportSize()!.width > 600) return page.getByTestId('copilot-button').click();
  await openMenu(page);
  await menuRow(page, ASSISTANT_SHORT).click();
}
