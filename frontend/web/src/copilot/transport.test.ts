import { describe, expect, it } from 'vitest';
import type { CopilotMessage } from '@slate/ui/src/copilot';
import { linkElements } from './transport';

const reply = (blocks: CopilotMessage['blocks']): CopilotMessage => ({ id: 'm1', role: 'assistant', text: 'Two of them.', createdAt: '2026-12-03T10:00:00Z', blocks });

describe('citations of elements on the board', () => {
  const onBoard = (id: string) => id === 'api' || id === 'a b';

  it('are linked so a click selects them, whether or not the model wrote the link', () => {
    const linked = linkElements(reply([{ kind: 'citations', citations: [{ id: 'api', label: 'API' }, { id: 'a b', label: 'Spaced' }] }]), onBoard);

    expect(linked.blocks).toEqual([
      { kind: 'citations', citations: [{ id: 'api', label: 'API', url: '/board/elements/api' }, { id: 'a b', label: 'Spaced', url: '/board/elements/a%20b' }] },
    ]);
  });

  it('leaves a citation that has a link, or isn’t on the board, as it came', () => {
    const elsewhere = { id: 'kb-1', label: 'A knowledge article', url: '/help/kb-1' };
    const unknown = { id: 'ghost', label: 'Not here' };

    const linked = linkElements(reply([{ kind: 'citations', citations: [elsewhere, unknown] }, { kind: 'text', text: 'Hi.' }]), onBoard);

    expect(linked.blocks).toEqual([{ kind: 'citations', citations: [elsewhere, unknown] }, { kind: 'text', text: 'Hi.' }]);
  });

  it('leaves a reply with no citations untouched', () => {
    const plain = reply(undefined);
    expect(linkElements(plain, onBoard)).toBe(plain);
  });
});

describe('the models on offer', () => {
  it('are asked of the server with the token and the board’s workspace, and the choice goes with the turn', async () => {
    const { canvasCopilotTransport, WORKSPACE_HEADER } = await import('./transport');
    const seen: { url: string; headers: Record<string, string>; body?: string }[] = [];
    const realFetch = globalThis.fetch;
    globalThis.fetch = (async (url: string, init: RequestInit) => {
      seen.push({ url, headers: init.headers as Record<string, string>, body: init.body as string | undefined });
      const json = url.endsWith('/models')
        ? { models: [{ id: 'claude-opus-5-5', label: 'Claude Opus 5.5' }, { id: 'claude-haiku-5-5', label: 'Claude Haiku 5.5' }], default: 'claude-opus-5-5' }
        : { conversationId: 'c1', message: { id: 'm1', role: 'assistant', text: 'Hi.', createdAt: '2026-12-08T10:00:00Z' } };
      return new Response(JSON.stringify(json), { status: 200, headers: { 'content-type': 'application/json' } });
    }) as typeof fetch;
    try {
      const transport = canvasCopilotTransport(async () => 'token-1', undefined, () => 'ws-1');

      const list = await transport.listModels!();
      expect(list.default).toBe('claude-opus-5-5');
      expect(seen[0].url).toMatch(/\/platform\/copilot\/models$/);
      expect(seen[0].headers.Authorization).toBe('Bearer token-1');
      expect(seen[0].headers[WORKSPACE_HEADER]).toBe('ws-1');

      await transport.send({ text: 'Hi', model: 'claude-haiku-5-5' }, { signal: new AbortController().signal });
      expect(JSON.parse(seen[1].body!).model).toBe('claude-haiku-5-5');
    } finally {
      globalThis.fetch = realFetch;
    }
  });
});
