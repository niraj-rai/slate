import type { FrameLocator, Page, Route } from '@playwright/test';
import { test, expect, drawRectangle, menuRow, openMenu, ASSISTANT_SHORT, reloadApp } from './fixtures';

/**
 * Copilot's answers you can act on: a card of changes with Apply and Undo, library items to insert,
 * next steps, Markdown with code and folded sections, and what the person attaches to a message.
 * Signed in the server's reply is answered here; signed out Anthropic's API is, tool use included.
 * Nothing here reaches a real model.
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

interface TurnBody {
  text: string;
  context?: { extra?: Record<string, string | string[] | undefined> };
}

const custom = (renderer: string, data: unknown, title?: string) => ({ kind: 'custom', renderer, ...(title ? { title } : {}), data });

/** Signed in: every turn is answered with the next of `answers` (the last one repeats). */
async function server(page: Page, answers: { text: string; blocks: unknown[] }[]) {
  const turns: TurnBody[] = [];
  const reply = (route: Route, status: number, body?: unknown) => route.fulfill({ status, contentType: 'application/json', body: body === undefined ? '' : JSON.stringify(body) });
  await page.route((url) => /^\/(v1|platform)\//.test(url.pathname), async (route) => {
    const req = route.request();
    const path = new URL(req.url()).pathname;
    if (path === '/v1/canvas/client-configuration') return reply(route, 200, config(true));
    if (path === '/v1/canvas/session/refresh') return reply(route, 200, session());
    if (path === '/platform/auth/me') return reply(route, 200, { ...user, tenantSlug: 'personal', permissions: ['canvas.boards.view', 'platform.copilot.use'] });
    if (path === '/platform/workspaces') return reply(route, 200, []);
    if (path === '/v1/canvas/boards' || path === '/v1/canvas/boards/shared') return reply(route, 200, []);
    if (path === '/platform/copilot/conversations') return reply(route, 200, []);
    if (path === '/platform/copilot/models') return reply(route, 200, { models: [], default: 'qwen3:1.7b' });
    if (path === '/platform/copilot/turns') {
      const body = req.postDataJSON() as TurnBody;
      turns.push(body);
      const answer = answers[Math.min(turns.length, answers.length) - 1];
      const message = {
        conversationId: 'c1',
        title: body.text,
        message: { id: `m${turns.length}`, role: 'assistant', text: answer.text, blocks: answer.blocks, createdAt: new Date().toISOString(), error: null },
      };
      const sse = (event: string, data: unknown) => `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
      return route.fulfill({ status: 200, contentType: 'text/event-stream', body: sse('text', { text: answer.text }) + sse('message', message) });
    }
    return reply(route, 404, { title: 'Not found' });
  });
  return turns;
}

async function openCopilot(page: Page) {
  if (page.viewportSize()!.width > 600) await page.getByTestId('copilot-button').click();
  else {
    await openMenu(page);
    await menuRow(page, ASSISTANT_SHORT).click();
  }
  return page.frameLocator('[data-testid="copilot-frame"]');
}

async function ask(frame: FrameLocator, question: string) {
  await frame.getByRole('textbox').fill(question);
  await frame.getByRole('textbox').press('Enter');
}

const boardText = (page: Page) => page.locator('.canvas-container').innerText();
const elementCount = (page: Page) => page.locator('svg.scene [data-id]').count();

/** Closes the panel where it covers the board (phones), so the board's own controls can be pressed. */
async function uncover(page: Page, frame: FrameLocator) {
  if (page.viewportSize()!.width <= 900) await frame.getByRole('button', { name: 'Close the assistant' }).click();
}

const plan = {
  summary: 'Adds a small flow.',
  ops: [
    { op: 'add', ref: 'a', shape: 'rectangle', text: 'Checkout', fill: 'blue' },
    { op: 'add', ref: 'b', shape: 'rectangle', text: 'Payment', near: 'a', side: 'right' },
    { op: 'connect', from: 'a', to: 'b', label: 'pays' },
  ],
};

test.describe('Copilot’s cards, signed in', () => {
  test('a card of changes says what it will do; Apply makes them as one step, and Undo takes them off', { tag: '@server' }, async ({ app }) => {
    await server(app, [{ text: 'Here is the plan.', blocks: [custom('canvas.changes', plan)] }]);
    await reloadApp(app);
    const frame = await openCopilot(app);
    await ask(frame, 'Add a checkout flow');

    const card = frame.getByTestId('copilot-changes');
    await expect(card).toContainText('Adds a small flow.');
    await expect(card.getByTestId('copilot-change')).toHaveCount(3);
    expect(await boardText(app)).not.toContain('Checkout');

    await card.getByTestId('copilot-apply').click();
    await expect.poll(() => boardText(app)).toContain('Payment');
    expect(await boardText(app)).toContain('Checkout');

    // Undo on the card takes all three off
    await card.getByTestId('copilot-undo').click();
    await expect.poll(() => boardText(app)).not.toContain('Checkout');
    expect(await boardText(app)).not.toContain('Payment');

    // applied again, the board's own undo takes the whole plan off at once
    await card.getByTestId('copilot-apply').click();
    await expect.poll(() => boardText(app)).toContain('Payment');
    await uncover(app, frame);
    await app.getByRole('button', { name: /^Undo/ }).click();
    await expect.poll(() => boardText(app)).not.toContain('Checkout');
    expect(await boardText(app)).not.toContain('Payment');
  });

  test('changes that delete ask first', { tag: '@server' }, async ({ app }) => {
    await server(app, [{ text: 'Clearing it.', blocks: [custom('canvas.changes', { ops: [{ op: 'action', id: 'clear' }] })] }]);
    await reloadApp(app);
    await drawRectangle(app);
    await app.keyboard.press('Escape');
    await expect.poll(() => elementCount(app)).toBe(1);

    const frame = await openCopilot(app);
    await ask(frame, 'Clear the board');
    const card = frame.getByTestId('copilot-changes');
    await card.getByTestId('copilot-apply').click();
    const confirm = card.getByRole('alertdialog', { name: 'Confirm the changes' });
    await expect(confirm).toBeVisible();
    await expect.poll(() => elementCount(app)).toBe(1);

    await confirm.getByRole('button', { name: 'Apply anyway' }).click();
    await expect.poll(() => elementCount(app)).toBe(0);
    await card.getByTestId('copilot-undo').click();
    await expect.poll(() => elementCount(app)).toBe(1);
  });

  test('library items it offers go on the board one by one, and come off again', { tag: '@server' }, async ({ app }) => {
    await server(app, [{ text: 'These fit.', blocks: [custom('canvas.library', { items: [{ kind: 'shape', id: 'bpmn-task' }, { kind: 'shape', id: 'bpmn-start' }] })] }]);
    await reloadApp(app);
    const frame = await openCopilot(app);
    await ask(frame, 'BPMN shapes?');

    const items = frame.getByTestId('copilot-library-item');
    await expect(items).toHaveCount(2);
    await items.first().getByRole('button', { name: /^Insert / }).click();
    await expect.poll(() => boardText(app)).toContain('Task');
    await items.first().getByRole('button', { name: /^Take .* off the board$/ }).click();
    await expect.poll(() => elementCount(app)).toBe(0);
  });

  test('next steps ask the next question, or do it on the board', { tag: '@server' }, async ({ app }) => {
    const turns = await server(app, [
      {
        text: 'Done.',
        blocks: [
          custom('canvas.next-steps', {
            steps: [
              { label: 'Explain it', prompt: 'Explain this board' },
              { label: 'Add a note', ops: [{ op: 'add', shape: 'sticky', text: 'Remember the refunds' }] },
            ],
          }),
        ],
      },
      { text: 'It is a payments board.', blocks: [] },
    ]);
    await reloadApp(app);
    const frame = await openCopilot(app);
    await ask(frame, 'Hello');

    const steps = frame.getByTestId('copilot-next-steps');
    await expect(steps).toBeVisible();
    await steps.getByTestId('copilot-next-do').getByRole('button', { name: 'Do it' }).click();
    await expect.poll(() => boardText(app)).toContain('Remember the refunds');

    await steps.getByTestId('copilot-next-ask').click();
    await expect.poll(() => turns.length).toBe(2);
    expect(turns[1].text).toBe('Explain this board');
    await expect(frame.getByText('It is a payments board.')).toBeVisible();
  });

  test('Markdown answers show code to copy and sections that fold', { tag: '@server' }, async ({ app }) => {
    const text = 'Two ways:\n\n```mermaid\nflowchart LR\n  A --> B\n```\n\n<details><summary>Why it works</summary>\n\nBecause **arrows** join them.\n</details>';
    await server(app, [{ text, blocks: [] }]);
    await reloadApp(app);
    const frame = await openCopilot(app);
    await ask(frame, 'Show me');

    await expect(frame.getByTestId('copilot-markdown')).toBeVisible();
    const code = frame.getByTestId('copilot-code');
    await expect(code).toContainText('A --> B');
    await expect(code.getByRole('button', { name: 'Copy the code' })).toBeVisible();
    const section = frame.getByTestId('copilot-section');
    await expect(section).toContainText('Why it works');
    await expect(section.getByText('Because')).toBeHidden();
    await section.getByRole('button', { name: /Why it works/ }).click();
    await expect(section.getByText('Because')).toBeVisible();
  });

  test('the selection goes with the message as a chip that can be taken off, and so does a file', { tag: '@server' }, async ({ app }) => {
    const turns = await server(app, [{ text: 'Seen.', blocks: [] }]);
    await reloadApp(app);
    await drawRectangle(app);
    const frame = await openCopilot(app);

    const chip = frame.getByTestId('copilot-chip-selection');
    await expect(chip).toContainText('1 selected element');
    await frame.getByTestId('copilot-add-context').click();
    await frame.getByTestId('copilot-file-input').setInputFiles({ name: 'notes.md', mimeType: 'text/markdown', buffer: Buffer.from('# Notes\nRefunds take 3 days.') });
    await expect(frame.getByTestId('copilot-chip-file')).toContainText('notes.md');
    await ask(frame, 'What is this?');
    await expect.poll(() => turns.length).toBe(1);
    expect(turns[0].context?.extra?.selected).toHaveLength(1);
    expect(turns[0].context?.extra?.attached).toContain('Refunds take 3 days.');
    // a file goes with one message; the selection stays until taken off
    await expect(frame.getByTestId('copilot-chip-file')).toHaveCount(0);

    await chip.getByRole('button', { name: /^Remove/ }).click();
    await expect(frame.getByTestId('copilot-chip-selection-off')).toBeVisible();
    await ask(frame, 'And now?');
    await expect.poll(() => turns.length).toBe(2);
    expect(turns[1].context?.extra?.selected ?? []).toEqual([]);
  });

  test('an empty board suggests where to start', { tag: '@server' }, async ({ app }) => {
    await server(app, [{ text: 'Sure.', blocks: [] }]);
    await reloadApp(app);
    const frame = await openCopilot(app);
    await expect(frame.getByRole('button', { name: /template/i }).first()).toBeVisible();
  });
});

test.describe('Copilot’s cards in the browser, on the person’s own key', () => {
  const events = (blocks: unknown[], stop: string) =>
    [
      ['message_start', { type: 'message_start', message: { id: 'msg_1', type: 'message', role: 'assistant', model: 'claude-opus-5-5', content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 10, output_tokens: 1 } } }],
      ...blocks.flatMap((b, index) => {
        const block = b as { type: string; text?: string; id?: string; name?: string; input?: unknown };
        return block.type === 'text'
          ? [
              ['content_block_start', { type: 'content_block_start', index, content_block: { type: 'text', text: '' } }],
              ['content_block_delta', { type: 'content_block_delta', index, delta: { type: 'text_delta', text: block.text } }],
              ['content_block_stop', { type: 'content_block_stop', index }],
            ]
          : [
              ['content_block_start', { type: 'content_block_start', index, content_block: { type: 'tool_use', id: block.id, name: block.name, input: {} } }],
              ['content_block_delta', { type: 'content_block_delta', index, delta: { type: 'input_json_delta', partial_json: JSON.stringify(block.input) } }],
              ['content_block_stop', { type: 'content_block_stop', index }],
            ];
      }),
      ['message_delta', { type: 'message_delta', delta: { stop_reason: stop, stop_sequence: null }, usage: { output_tokens: 40 } }],
      ['message_stop', { type: 'message_stop' }],
    ]
      .map(([event, data]) => `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)
      .join('');

  async function signedOut(page: Page) {
    const asked: { messages: { role: string; content: unknown }[]; tools?: { name: string }[] }[] = [];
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
      asked.push(req.postDataJSON());
      // first round: the model proposes changes with the tool; then it answers
      const body =
        asked.length === 1
          ? events([{ type: 'tool_use', id: 'toolu_1', name: 'canvas_propose_changes', input: plan }], 'tool_use')
          : events([{ type: 'text', text: JSON.stringify({ reply: 'Here is the flow, ready to apply.', blocks: [custom('canvas.next-steps', { steps: [{ label: 'Make it a swimlane', prompt: 'Make it a swimlane' }] })] }) }], 'end_turn');
      return route.fulfill({ status: 200, headers: { ...cors, 'content-type': 'text/event-stream' }, body });
    });
    await page.addInitScript(() => localStorage.setItem('slate:ai', JSON.stringify({ apiKey: 'sk-ant-e2e-test' })));
    return asked;
  }

  test('changes it proposes with its tool come as a card to apply and undo', async ({ app }) => {
    const asked = await signedOut(app);
    await reloadApp(app);
    const frame = await openCopilot(app);
    await expect(app.getByTestId('copilot-frame')).toHaveAttribute('src', '/copilot.html?mode=browser');
    await ask(frame, 'Add a checkout flow');

    await expect(frame.getByText('Here is the flow, ready to apply.')).toBeVisible();
    expect(asked).toHaveLength(2);
    expect(asked[0].tools?.map((t) => t.name)).toContain('canvas_propose_changes');
    // the tool's result went back to the model before it answered
    expect(JSON.stringify(asked[1].messages.at(-1)?.content)).toContain('toolu_1');

    const card = frame.getByTestId('copilot-changes');
    await expect(card.getByTestId('copilot-change')).toHaveCount(3);
    await expect(frame.getByTestId('copilot-next-steps')).toContainText('Make it a swimlane');
    await card.getByTestId('copilot-apply').click();
    await expect.poll(() => boardText(app)).toContain('Payment');
    await card.getByTestId('copilot-undo').click();
    await expect.poll(() => boardText(app)).not.toContain('Payment');
  });

  test('Auto-layout from its quick actions keeps a flow that runs left to right', async ({ app }) => {
    await signedOut(app);
    await reloadApp(app);
    // a flow drawn left to right, a little out of line: Start → Check → Done
    await app.evaluate(async () => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const load = (path: string) => import(/* @vite-ignore */ path) as Promise<any>;
      const { useStore } = await load('/src/store/store.ts');
      const { createElement } = await load('/src/lib/element.ts');
      const { updateBoundArrows } = await load('/src/lib/geometry.ts');
      const { initApp } = await load('/src/store/boards.ts');
      // the app's start-up opens the last board, and its (empty) shapes would replace these if it
      // finished after them: the run that gave the panel an empty board, so nothing to lay out
      await initApp();
      const box = (id: string, x: number, y: number) => createElement('rectangle', { id, x, y, width: 140, height: 64, text: id, roughness: 0 });
      const link = (id: string, a: string, b: string) => createElement('arrow', { id, x: 0, y: 0, points: [[0, 0], [1, 1]], startBinding: { elementId: a }, endBinding: { elementId: b }, roughness: 0 });
      useStore.getState().set({ elements: updateBoundArrows([box('Start', 0, 0), box('Check', 420, 90), box('Done', 820, -40), link('e1', 'Start', 'Check'), link('e2', 'Check', 'Done')]), selectedIds: [] });
    });
    await expect.poll(() => elementCount(app)).toBe(5);
    const frame = await openCopilot(app);
    await frame.getByTestId('copilot-add-context').click();
    // offered once the panel has the board: it's off for an empty one
    const autoLayout = frame.getByTestId('copilot-context-menu').getByRole('menuitem', { name: 'Auto-layout in the way it flows' });
    await expect(autoLayout).toBeEnabled();
    await autoLayout.click();

    const at = () =>
      app.evaluate(async () => {
        const { useStore } = await import(/* @vite-ignore */ String('/src/store/store.ts'));
        const els = useStore.getState().elements as { id: string; x: number; y: number }[];
        return Object.fromEntries(els.map((e) => [e.id, [Math.round(e.x), Math.round(e.y)]]));
      });
    // laid out in a row, still left to right
    await expect.poll(async () => {
      const p = await at();
      return p.Start[0] < p.Check[0] && p.Check[0] < p.Done[0] && p.Start[1] === p.Check[1] && p.Check[1] === p.Done[1];
    }).toBe(true);
  });
});

/**
 * The message box's settings open over the panel at every width. Docked in its frame the panel is
 * a fixed layer above what it portals to <body>, so the dialog once opened behind it: open, visible
 * to every check that doesn't look at what is painted on top, and unseen.
 */
test.describe('Copilot’s settings', () => {
  async function signedOutWithKey(page: Page) {
    const reply = (route: Route, status: number, body?: unknown) => route.fulfill({ status, contentType: 'application/json', body: body === undefined ? '' : JSON.stringify(body) });
    await page.route((url) => /^\/(v1|platform)\//.test(url.pathname), (route) => {
      const path = new URL(route.request().url()).pathname;
      if (path === '/v1/canvas/client-configuration') return reply(route, 200, config(false));
      return reply(route, 401, {});
    });
    await page.evaluate(() => localStorage.setItem('slate:ai', JSON.stringify({ apiKey: 'sk-ant-e2e-test' })));
    await reloadApp(page);
  }

  async function opensOverThePanel(page: Page) {
    const frame = await openCopilot(page);
    const before = await frame.getByTestId('copilot-settings-summary').innerText();
    await frame.getByTestId('copilot-settings').click();
    const dialog = frame.getByTestId('copilot-settings-dialog');
    await expect(dialog.getByTestId('copilot-mode')).toBeVisible();

    // inside the frame, and the frame inside the window
    const box = (await dialog.boundingBox())!;
    const panel = (await page.getByTestId('copilot-frame').boundingBox())!;
    const view = page.viewportSize()!;
    expect(box.x).toBeGreaterThanOrEqual(Math.max(panel.x, 0) - 1);
    expect(box.y).toBeGreaterThanOrEqual(Math.max(panel.y, 0) - 1);
    expect(box.x + box.width).toBeLessThanOrEqual(Math.min(panel.x + panel.width, view.width) + 1);
    expect(box.y + box.height).toBeLessThanOrEqual(Math.min(panel.y + panel.height, view.height) + 1);

    // and painted on top: with every element hit-testable (a modal dialog turns that off for what
    // is behind it), what is under its corners and middle is the dialog
    const covered = await page
      .frames()
      .find((f) => f.url().includes('copilot.html'))!
      .evaluate(() => {
        const style = document.createElement('style');
        style.textContent = '*{pointer-events:auto!important}';
        document.head.append(style);
        const d = document.querySelector('[data-testid="copilot-settings-dialog"]')!;
        const r = d.getBoundingClientRect();
        const points: [number, number][] = [[r.left + 8, r.top + 8], [r.right - 8, r.top + 8], [r.left + r.width / 2, r.top + r.height / 2], [r.left + 8, r.bottom - 8], [r.right - 8, r.bottom - 8]];
        const out = points.filter(([x, y]) => !d.contains(document.elementFromPoint(x, y)));
        style.remove();
        return out;
      });
    expect(covered, 'parts of the settings drawn under something else').toEqual([]);

    // and they work
    await dialog.getByTestId('copilot-mode-auto').click();
    await dialog.press('Escape');
    await expect(frame.getByTestId('copilot-settings-summary')).not.toHaveText(before);
  }

  test('open over the panel, inside it', async ({ app }) => {
    await signedOutWithKey(app);
    await opensOverThePanel(app);
  });

  test('leave the message box its width: the text across it, the buttons under it', async ({ app }) => {
    await signedOutWithKey(app);
    const frame = await openCopilot(app);
    const box = frame.locator('textarea');
    await box.fill('Create a new architecture diagram for a model training pipeline, with alerts and remediation.');
    const text = (await box.boundingBox())!;
    const around = (await box.locator('xpath=..').boundingBox())!;
    expect(text.width).toBeGreaterThan(around.width * 0.85);
    // the settings button sits below the text, not beside it
    const settings = (await frame.getByTestId('copilot-settings').boundingBox())!;
    expect(settings.y).toBeGreaterThanOrEqual(text.y + text.height - 1);
  });

  test('open over the panel in dark mode', async ({ app }) => {
    await signedOutWithKey(app);
    // just after the reload the shortcut can come before the app listens for it: press until dark
    await expect(async () => {
      if ((await app.locator('html').getAttribute('data-theme')) !== 'dark') await app.keyboard.press('Alt+Shift+KeyD');
      await expect(app.locator('html')).toHaveAttribute('data-theme', 'dark', { timeout: 1_000 });
    }).toPass({ timeout: 15_000 });
    await opensOverThePanel(app);
  });

  test.describe('right to left', () => {
    test.use({ locale: 'ar' });
    test('open over the panel in Arabic', async ({ app }) => {
      // on a phone Copilot opens from the main menu, by its English name in these helpers
      test.skip(app.viewportSize()!.width <= 600);
      await signedOutWithKey(app);
      await expect(app.locator('html')).toHaveAttribute('dir', 'rtl');
      await opensOverThePanel(app);
    });
  });
});
