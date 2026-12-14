import { describe, expect, it } from 'vitest';
import { fuzzyMatch, rankItems } from './fuzzy';

const items = [
  { id: 'zoomIn', label: 'Zoom in' },
  { id: 'zoomOut', label: 'Zoom out' },
  { id: 'zoomFit', label: 'Zoom to fit', keywords: 'whole board' },
  { id: 'redo', label: 'Redo' },
  { id: 'rect', label: 'Rectangle', keywords: 'box square shape' },
  { id: 'export', label: 'Export image…', keywords: 'png svg' },
  { id: 'darkMode', label: 'Toggle dark mode' },
  { id: 'align', label: 'Align left' },
];
const ids = (q: string, recent?: string[]) => rankItems(items, q, recent).map((r) => r.item.id);

describe('fuzzyMatch', () => {
  it('matches letters in order, ignoring case and spaces', () => {
    expect(fuzzyMatch('ZI', 'Zoom in')).not.toBeNull();
    expect(fuzzyMatch('zoom in', 'Zoom in')).not.toBeNull();
    expect(fuzzyMatch('iz', 'Zoom in')).toBeNull();
    expect(fuzzyMatch('xyz', 'Zoom in')).toBeNull();
  });

  it('places letters on word starts when it can', () => {
    // "zi" should land on Z(oom) and i(n), not an i inside a word
    expect(fuzzyMatch('zi', 'Zoom in')!.indices).toEqual([0, 5]);
    expect(fuzzyMatch('tdm', 'Toggle dark mode')!.indices).toEqual([0, 7, 12]);
  });

  it('returns no indices and a zero score for an empty query', () => {
    expect(fuzzyMatch('  ', 'Anything')).toEqual({ score: 0, indices: [] });
  });

  it('scores a prefix above a scattered match', () => {
    expect(fuzzyMatch('red', 'Redo')!.score).toBeGreaterThan(fuzzyMatch('red', 'Rectangle drawn')?.score ?? -Infinity);
  });
});

describe('rankItems', () => {
  it('ranks prefix and word-start matches first', () => {
    expect(ids('zo')[0]).toMatch(/^zoom/);
    expect(ids('red')[0]).toBe('redo');
    expect(ids('zf')[0]).toBe('zoomFit');
    expect(ids('dark')[0]).toBe('darkMode');
  });

  it('matches keywords when the label does not', () => {
    expect(ids('png')).toEqual(['export']);
    expect(ids('square')).toEqual(['rect']);
  });

  it('prefers the label over a keyword match', () => {
    const r = rankItems(items, 'rect');
    expect(r[0].item.id).toBe('rect');
    expect(r[0].indices).toEqual([0, 1, 2, 3]);
  });

  it('drops scattered-letter matches when something contains the whole query', () => {
    const list = [
      { id: 'dup', label: 'Duplicate' },
      { id: 'tpl', label: 'Insert template: UML deployment diagram', keywords: 'UML & data uml deployment nodes servers devices artifacts infrastructure' },
    ];
    expect(rankItems(list, 'duplicate').map((r) => r.item.id)).toEqual(['dup']);
    // with nothing containing it whole, scattered matches still count
    expect(rankItems(list, 'dpldgm').map((r) => r.item.id)).toEqual(['tpl']);
    // short queries stay fully fuzzy
    expect(ids('zi')[0]).toBe('zoomIn');
  });

  it('drops items that do not match', () => {
    expect(ids('qqq')).toEqual([]);
  });

  it('lists recent items first, most recent first, when there is no query', () => {
    expect(ids('', ['align', 'redo']).slice(0, 3)).toEqual(['align', 'redo', 'zoomIn']);
    expect(ids('')).toEqual(items.map((i) => i.id));
  });

  it('uses recent use to break near-ties', () => {
    expect(ids('zoom')[0]).toBe('zoomIn');
    expect(ids('zoom', ['zoomOut'])[0]).toBe('zoomOut');
  });
});
