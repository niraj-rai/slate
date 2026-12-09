import { describe, expect, it } from 'vitest';
import type { XElement } from '../types';
import { createElement } from './element';
import { currentFrame, findMatches, searchableText } from './find';
import { viewportFor } from './viewport';

const el = (type: XElement['type'], id: string, x: number, y: number, extra: Partial<XElement> = {}) =>
  createElement(type as never, { id, x, y, width: 100, height: 50, ...extra });

describe('searchableText', () => {
  it('reads labels, frame names and code box names once each', () => {
    expect(searchableText(el('rectangle', 'a', 0, 0, { text: 'API' }))).toEqual(['API']);
    expect(searchableText(el('frame', 'f', 0, 0, { name: 'Checkout' }))).toEqual(['Checkout']);
    expect(searchableText(el('rectangle', 'n', 0, 0, { text: 'Orders API', meta: { source: 'code', node: 'orders' } }))).toEqual(['Orders API', 'orders']);
    expect(searchableText(el('frame', 'g', 0, 0, { name: 'Backend', meta: { source: 'code', group: 'Backend' } }))).toEqual(['Backend']);
    expect(searchableText(el('rectangle', 't', 0, 0, { meta: { source: 'code', table: 'users' } }))).toEqual(['users']);
    expect(searchableText(el('rectangle', 'e', 0, 0, { text: '   ' }))).toEqual([]);
  });
});

describe('findMatches', () => {
  const board = [
    el('text', 'title', 0, 0, { text: 'Payment flow' }),
    el('rectangle', 'shape', 200, 100, { text: 'Payments API' }),
    el('arrow', 'arrow', 0, 300, { text: 'pays', points: [[0, 0], [100, 0]] }),
    el('frame', 'frame', 1000, 1000, { name: 'PAYMENT slide', width: 600, height: 400 }),
    el('sticky', 'note', 1100, 1100, { text: 'pay later' }),
    el('rectangle', 'code', 3000, 0, { text: 'Gateway', meta: { source: 'code', node: 'payment-gateway' } }),
    el('rectangle', 'other', 400, 0, { text: 'Inventory' }),
  ];

  it('finds text in every kind of element, ignoring case', () => {
    const ids = findMatches(board, 'PAY').map((m) => m.id);
    expect(ids.sort()).toEqual(['arrow', 'code', 'frame', 'note', 'shape', 'title']);
  });

  it('returns nothing for an empty query', () => {
    expect(findMatches(board, '   ')).toEqual([]);
  });

  it('reports the matched text and where the query starts', () => {
    const m = findMatches(board, 'gateway').find((x) => x.id === 'code')!;
    expect(m.text).toBe('Gateway');
    expect(m.start).toBe(0);
    const n = findMatches(board, 'ments').find((x) => x.id === 'shape')!;
    expect(n).toMatchObject({ text: 'Payments API', start: 3 });
  });

  it('reads the board top to bottom, left to right without a view', () => {
    expect(findMatches(board, 'pay').map((m) => m.id)).toEqual(['title', 'code', 'shape', 'arrow', 'frame', 'note']);
  });

  it('puts matches in the current frame first, then the rest of the view', () => {
    // looking at the frame: its contents first, then what else is on screen, then the rest
    const view = { minX: 900, minY: 900, maxX: 1700, maxY: 1500 };
    const ids = findMatches(board, 'pay', { view }).map((m) => m.id);
    expect(ids.slice(0, 2)).toEqual(['frame', 'note']);
    // looking at the top-left corner: the shape on screen comes before the frame off screen
    const corner = findMatches(board, 'pay', { view: { minX: -50, minY: -50, maxX: 350, maxY: 350 } }).map((m) => m.id);
    expect(corner.slice(0, 3)).toEqual(['title', 'shape', 'arrow']);
    expect(corner.indexOf('code')).toBeGreaterThan(corner.indexOf('arrow'));
  });
});

describe('currentFrame', () => {
  it('picks the smallest frame under the centre of the view', () => {
    const outer = el('frame', 'outer', 0, 0, { width: 1000, height: 1000 });
    const inner = el('frame', 'inner', 400, 400, { width: 200, height: 200 });
    expect(currentFrame([outer, inner], { minX: 0, minY: 0, maxX: 1000, maxY: 1000 })?.id).toBe('inner');
    expect(currentFrame([outer, inner], { minX: 0, minY: 0, maxX: 200, maxY: 200 })?.id).toBe('outer');
    expect(currentFrame([outer, inner], { minX: 2000, minY: 2000, maxX: 2200, maxY: 2200 })).toBeNull();
  });
});

describe('viewportFor', () => {
  const small = { minX: 100, minY: 100, maxX: 200, maxY: 150 };
  it('centres a match and keeps the zoom when it fits', () => {
    const v = viewportFor(small, { x: 0, y: 0, zoom: 1.5 }, 1000, 800);
    expect(v.zoom).toBe(1.5);
    expect(v.x + 150 * v.zoom).toBeCloseTo(500);
    expect(v.y + 125 * v.zoom).toBeCloseTo(400);
  });
  it('zooms in to 100% from far out and out for big matches', () => {
    expect(viewportFor(small, { x: 0, y: 0, zoom: 0.2 }, 1000, 800).zoom).toBe(1);
    expect(viewportFor({ minX: 0, minY: 0, maxX: 4000, maxY: 1000 }, { x: 0, y: 0, zoom: 1 }, 1000, 800).zoom).toBeCloseTo(840 / 4000);
  });
});
