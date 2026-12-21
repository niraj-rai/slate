import { beforeEach, describe, expect, it } from 'vitest';
import { useStore } from '../store/store';
import { createElement } from './element';
import { clearConversion, convertScope, convertToCode, isMockup, leftOutText, replaceDrawing, useConversion } from './convertToCode';
import type { XElement } from '../types';

const box = (id: string, text: string, x: number, extra: Partial<XElement> = {}) => createElement('rectangle', { id, text, x, y: 0, width: 120, height: 60, ...extra });
const arrow = (id: string, from: string, to: string) => createElement('arrow', { id, x: 60, y: 30, points: [[0, 0], [200, 0]], endArrowhead: 'arrow', startBinding: { elementId: from }, endBinding: { elementId: to } });

describe('convert to code', () => {
  beforeEach(() => {
    clearConversion();
    useStore.setState({ elements: [], selectedIds: [], panel: null, boardId: 'b1' });
  });

  it('reads the selection with its frame contents and the connectors between its shapes', () => {
    const frame = createElement('frame', { id: 'f', x: -20, y: -20, width: 600, height: 120, name: 'Area' });
    const els = [frame, box('a', 'A', 0), box('b', 'B', 300), box('c', 'C', 900), arrow('ab', 'a', 'b'), arrow('bc', 'b', 'c')];
    const scope = (sel: string[]) => convertScope({ elements: els, selectedIds: sel }).map((e) => e.id).sort();
    expect(scope(['a', 'b'])).toEqual(['a', 'ab', 'b']);
    expect(scope(['f'])).toEqual(['a', 'ab', 'b', 'f']);
    expect(scope([])).toHaveLength(6);
  });

  it('opens the code panel on the code, and says when there is nothing to convert', () => {
    useStore.setState({ elements: [createElement('text', { text: 'hello' })] });
    expect(convertToCode()).toBe(false);
    expect(useStore.getState().panel).toBeNull();

    useStore.setState({ elements: [box('a', 'Web', 0), box('b', 'Api', 300), arrow('ab', 'a', 'b'), createElement('text', { x: 0, y: 400, text: 'note' })] });
    expect(convertToCode()).toBe(true);
    expect(useStore.getState().panel).toBe('code');
    const conv = useConversion.getState().conv!;
    expect(conv.code).toContain('Web > Api');
    expect(leftOutText(conv)).toBe('Left out, and kept on the board as they are: Text boxes (1)');
  });

  it('replaces the drawing in one undo step, keeping what it left out', async () => {
    const note = createElement('text', { id: 'n', x: 0, y: 400, text: 'note' });
    useStore.setState({ elements: [box('a', 'Web', 0), box('b', 'Api', 300), arrow('ab', 'a', 'b'), note] });
    useStore.getState().record();
    convertToCode();
    const res = await replaceDrawing(useConversion.getState().conv!.code, false);
    expect(res.diagram).toBeTruthy();
    const els = useStore.getState().elements;
    expect(els.map((e) => e.id)).toContain('n');
    expect(els.filter((e) => e.meta?.diagram === res.diagram).map((e) => e.text).filter(Boolean).sort()).toEqual(['Api', 'Web']);
    expect(useConversion.getState().conv).toBeNull();
    useStore.getState().undo();
    expect(useStore.getState().elements.map((e) => e.id).sort()).toEqual(['a', 'ab', 'b', 'n']);
  });

  it('knows mockups by their part', () => {
    expect(isMockup(box('p', '', 0, { meta: { part: 'iphone-portrait' } }))).toBe(true);
    expect(isMockup(box('q', '', 0, { meta: { part: 'fc-process' } }))).toBe(false);
  });
});
