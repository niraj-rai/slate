import { afterEach, describe, expect, it, vi } from 'vitest';
import { createElement } from '../lib/element';
import { describeForCopilot, ELEMENT_LINK, MOST_DESCRIBED, received } from './copilotBridge';
import { attachCopilotFrame, copilotReady, toggleCopilot, useCopilotDock } from '../store/copilotDock';

describe('a board, as Copilot reads it', () => {
  const api = createElement('rectangle', { id: 'api', text: 'Payments\nAPI', x: 10, y: 10, width: 100, height: 60 });
  const db = createElement('rectangle', { id: 'db', text: 'Ledger DB', icon: { id: 'database' } as never, x: 300, y: 10, width: 100, height: 60 });
  const frame = createElement('frame', { id: 'f', name: 'Backend', x: 0, y: 0, width: 500, height: 200 });
  const flow = createElement('arrow', { id: 'flow', text: 'writes', startBinding: { elementId: 'api' } as never, endBinding: { elementId: 'db' } as never });
  const ink = createElement('freedraw', { id: 'ink' });

  it('names each element by its id, so an answer can cite it, and marks the selection', () => {
    const described = describeForCopilot([frame, api, db, flow, ink], 'flowchart\nApi > Db', ['db']);

    expect(described).toContain('[f] group/frame: "Backend"');
    expect(described).toContain('[api] rectangle shape: "Payments API" in "Backend"');
    expect(described).toContain('[db] rectangle shape: "Ledger DB" (icon database) in "Backend" (selected)');
    expect(described).toContain('[flow] connection: Payments API -> Ledger DB [writes]');
    expect(described).not.toContain('ink');
    expect(described).toContain('```xdraw\nflowchart\nApi > Db\n```');
  });

  it('says an empty board is empty, and cuts a huge one and says so', () => {
    expect(describeForCopilot([], '')).toBe('(the board is empty)');

    const many = Array.from({ length: 2000 }, (_, i) => createElement('sticky', { id: `n${i}`, text: `A long note, number ${i}` }));
    const described = describeForCopilot(many, '');
    expect(described.length).toBeLessThan(MOST_DESCRIBED + 40);
    expect(described).toMatch(/\(cut: there was more\)$/);
  });

  it('knows a citation of an element from any other link', () => {
    expect(ELEMENT_LINK.exec('/board/elements/api')?.[1]).toBe('api');
    expect(ELEMENT_LINK.exec('/account/team')).toBeNull();
    expect(ELEMENT_LINK.exec('/board/elements/a/../../account')).toBeNull();
  });
});

describe('messages between the board and the frame', () => {
  const event = (data: unknown, origin = location.origin) => new MessageEvent('message', { data, origin });

  it('takes only ours, from this origin', () => {
    expect(received(event({ type: 'copilot:ready' }))).toEqual({ type: 'copilot:ready' });
    expect(received(event({ type: 'copilot:ready' }, 'https://elsewhere.example'))).toBeNull();
    expect(received(event({ type: 'something-else' }))).toBeNull();
    expect(received(event('copilot:ready'))).toBeNull();
    expect(received(event(null))).toBeNull();
  });
});

describe('opening Copilot', () => {
  afterEach(() => {
    attachCopilotFrame(null);
    useCopilotDock.setState({ wanted: false, state: 'closed' });
  });

  it('loads the frame on the first open, and opens the panel once the frame is listening', () => {
    const postMessage = vi.fn();
    toggleCopilot();
    expect(useCopilotDock.getState().wanted).toBe(true);

    attachCopilotFrame({ postMessage } as unknown as Window);
    expect(postMessage).not.toHaveBeenCalled();
    copilotReady();
    expect(postMessage).toHaveBeenCalledWith({ type: 'copilot:open' }, location.origin);
  });

  it('closes an open panel', () => {
    const postMessage = vi.fn();
    attachCopilotFrame({ postMessage } as unknown as Window);
    copilotReady();
    useCopilotDock.setState({ wanted: true, state: 'docked' });

    toggleCopilot();

    expect(postMessage).toHaveBeenLastCalledWith({ type: 'copilot:close' }, location.origin);
  });
});
