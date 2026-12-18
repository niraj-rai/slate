import { describe, expect, it } from 'vitest';
import { BRIDGE_SOURCE, bridgeBoards, bridgeFile, bridgeRequested, parseLoad, replyOrigin } from './bridge';
import { isBoardFile } from './boardFile';
import type { XDrawFile } from '../types';

const file = { type: 'canvas-board', version: 1, name: 'Plan', elements: [] } as unknown as XDrawFile;

function memory(): Pick<Storage, 'getItem' | 'setItem'> {
  const m = new Map<string, string>();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v) };
}

describe('board files', () => {
  it('reads this app’s own type and the neutral one, nothing else', () => {
    expect(isBoardFile({ type: 'slate', elements: [] })).toBe(true);
    expect(isBoardFile({ type: 'canvas-board', elements: [] })).toBe(true);
    expect(isBoardFile({ type: 'excalidraw', elements: [] })).toBe(false);
    expect(isBoardFile({ type: 'canvas-board' })).toBe(false);
    expect(isBoardFile(null)).toBe(false);
  });
});

describe('editor bridge', () => {
  const framed = { parent: {}, self: {} };
  it('is asked for in the address, and only inside a frame', () => {
    expect(bridgeRequested({ search: '?bridge=1' }, framed)).toBe(true);
    expect(bridgeRequested({ search: '?bridge=0' }, framed)).toBe(false);
    expect(bridgeRequested({ search: '' }, framed)).toBe(false);
    const top = {};
    expect(bridgeRequested({ search: '?bridge=1' }, { parent: top, self: top })).toBe(false);
  });

  it('takes a load message with a board or only code', () => {
    expect(parseLoad({ source: BRIDGE_SOURCE, type: 'load', id: 'notes/plan.xdraw', app: 'Obsidian', board: file })).toEqual({
      id: 'notes/plan.xdraw',
      name: undefined,
      app: 'Obsidian',
      board: file,
      code: undefined,
    });
    expect(parseLoad({ source: BRIDGE_SOURCE, type: 'load', id: 'x', code: 'a -> b' })?.code).toBe('a -> b');
  });

  it('ignores anything else, and a board that isn’t one', () => {
    expect(parseLoad({ type: 'load', id: 'x' })).toBeNull();
    expect(parseLoad({ source: BRIDGE_SOURCE, type: 'change', id: 'x' })).toBeNull();
    expect(parseLoad({ source: BRIDGE_SOURCE, type: 'load', id: '  ' })).toBeNull();
    expect(parseLoad({ source: BRIDGE_SOURCE, type: 'load', id: 'x', board: { type: 'other', elements: [] } })?.board).toBeUndefined();
    expect(parseLoad('load')).toBeNull();
  });

  it('keeps names short', () => {
    const m = parseLoad({ source: BRIDGE_SOURCE, type: 'load', id: 'x', app: 'A'.repeat(100), name: 'N'.repeat(500) })!;
    expect(m.app).toHaveLength(40);
    expect(m.name).toHaveLength(200);
  });

  it('answers the page at its own origin', () => {
    expect(replyOrigin('app://obsidian.md')).toBe('app://obsidian.md');
    expect(replyOrigin('null')).toBe('*');
  });

  it('hands boards back under the neutral type', () => {
    expect(bridgeFile({ ...file, type: 'slate' }).type).toBe('canvas-board');
  });

  it('remembers which local board holds each of the page’s boards', () => {
    const store = memory();
    expect(bridgeBoards.get('a', store)).toBeUndefined();
    bridgeBoards.set('a', 'b1', store);
    bridgeBoards.set('c', 'b2', store);
    expect(bridgeBoards.get('a', store)).toBe('b1');
    expect(bridgeBoards.get('c', store)).toBe('b2');
  });
});
