import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { absolutePoints, createElement } from './element';
import { getElementBounds, updateBoundArrows } from './geometry';
import { expandSelection, layoutShapes, shapesFlow } from './autoLayout';
import { autoLayout } from './autoLayoutRun';
import { useStore } from '../store/store';
import { applyCode } from '../dsl/apply';
import { diagramCode, diagramElements, diagramIds } from '../dsl/diagrams';
import { loadIcons } from '../icons/registry';
import type { XElement } from '../types';

const box = (id: string, x: number, y: number, props: Partial<XElement> = {}) => createElement('rectangle', { id, x, y, width: 120, height: 60, ...props });
const link = (id: string, from: string, to: string, props: Partial<XElement> = {}) =>
  createElement('arrow', { id, x: 0, y: 0, points: [[0, 0], [10, 10]], startBinding: { elementId: from }, endBinding: { elementId: to }, ...props });

const byId = (els: XElement[]) => new Map(els.map((e) => [e.id, e]));
const mid = (e: XElement) => [e.x + e.width / 2, e.y + e.height / 2];

function overlaps(els: XElement[]): [string, string][] {
  const out: [string, string][] = [];
  for (let i = 0; i < els.length; i++)
    for (let j = i + 1; j < els.length; j++) {
      const a = getElementBounds(els[i]);
      const b = getElementBounds(els[j]);
      if (a.minX < b.maxX && b.minX < a.maxX && a.minY < b.maxY && b.minY < a.maxY) out.push([els[i].id, els[j].id]);
    }
  return out;
}

/** Distance from a point to a shape's box (0 inside or on it). */
function distToBox(p: number[], e: XElement) {
  const b = getElementBounds(e);
  const dx = Math.max(b.minX - p[0], 0, p[0] - b.maxX);
  const dy = Math.max(b.minY - p[1], 0, p[1] - b.maxY);
  return Math.hypot(dx, dy);
}

/** Every connector still starts on its start shape and ends on its end shape. */
function expectBound(els: XElement[]) {
  const m = byId(els);
  for (const a of els.filter((e) => e.type === 'arrow' && e.startBinding && e.endBinding)) {
    const pts = absolutePoints(a);
    expect(distToBox(pts[0], m.get(a.startBinding!.elementId)!), `${a.id} start`).toBeLessThan(10);
    expect(distToBox(pts[pts.length - 1], m.get(a.endBinding!.elementId)!), `${a.id} end`).toBeLessThan(10);
  }
}

// a jumbled flowchart: start → check → (yes | no), yes → done, no → check
const jumble = () => updateBoundArrows([
  box('start', 600, 400),
  box('check', 0, 0),
  box('yes', 900, -300),
  box('no', 100, 700),
  box('done', -400, 300),
  link('e1', 'start', 'check'),
  link('e2', 'check', 'yes'),
  link('e3', 'check', 'no'),
  link('e4', 'yes', 'done'),
]);
const shapes = (els: XElement[]) => els.filter((e) => e.type === 'rectangle');

describe('auto-layout of shapes joined by arrows', () => {
  it('top to bottom: each step sits below the one before it', () => {
    const res = layoutShapes(jumble(), null, 'down')!;
    const m = byId(res.elements);
    const y = (id: string) => mid(m.get(id)!)[1];
    expect(y('start')).toBeLessThan(y('check'));
    expect(y('check')).toBeLessThan(y('yes'));
    expect(y('check')).toBeLessThan(y('no'));
    expect(y('yes')).toBeLessThan(y('done'));
    // the two branches sit side by side, on one row
    expect(y('yes')).toBe(y('no'));
    expect(overlaps(shapes(res.elements))).toEqual([]);
    expectBound(res.elements);
  });

  it('left to right: each step sits to the right of the one before it', () => {
    const res = layoutShapes(jumble(), null, 'right')!;
    const m = byId(res.elements);
    const x = (id: string) => mid(m.get(id)!)[0];
    expect(x('start')).toBeLessThan(x('check'));
    expect(x('check')).toBeLessThan(x('yes'));
    expect(x('yes')).toBe(x('no'));
    expect(x('yes')).toBeLessThan(x('done'));
    expect(overlaps(shapes(res.elements))).toEqual([]);
    expectBound(res.elements);
  });

  it('keeps every connector bound to the same shapes', () => {
    const before = jumble();
    const res = layoutShapes(before, null, 'down')!;
    const m = byId(res.elements);
    for (const a of before.filter((e) => e.type === 'arrow')) {
      expect(m.get(a.id)!.startBinding).toEqual(a.startBinding);
      expect(m.get(a.id)!.endBinding).toEqual(a.endBinding);
    }
  });

  it('starts where the shapes were (their top-left corner)', () => {
    const before = jumble();
    const res = layoutShapes(before, null, 'down')!;
    const corner = (els: XElement[]) => [Math.min(...shapes(els).map((e) => e.x)), Math.min(...shapes(els).map((e) => e.y))];
    expect(corner(res.elements)).toEqual(corner(before));
  });

  it('lays out a larger graph without overlaps, with labels and shapes of different sizes', () => {
    const els: XElement[] = [];
    for (let i = 0; i < 12; i++) els.push(box(`n${i}`, (i * 137) % 500, (i * 89) % 400, { width: 80 + (i % 4) * 40, height: 40 + (i % 3) * 30 }));
    const edges = [[0, 1], [0, 2], [0, 3], [1, 4], [2, 4], [3, 5], [4, 6], [5, 6], [6, 7], [7, 8], [7, 9], [8, 10], [9, 10], [10, 11], [11, 0]];
    edges.forEach(([a, b], i) => els.push(link(`l${i}`, `n${a}`, `n${b}`, { text: i % 3 ? '' : 'a long label' })));
    for (const dir of ['down', 'right'] as const) {
      const res = layoutShapes(els, null, dir)!;
      expect(overlaps(shapes(res.elements))).toEqual([]);
      expectBound(res.elements);
    }
  });

  it('fans out several connectors between the same two shapes', () => {
    const res = layoutShapes([box('a', 0, 0), box('b', 300, 300), link('x', 'a', 'b'), link('y', 'a', 'b')], null, 'down')!;
    const m = byId(res.elements);
    expect(m.get('x')!.points).toHaveLength(3);
    expect(m.get('x')!.points![1]).not.toEqual(m.get('y')!.points![1]);
    expectBound(res.elements);
  });

  it('moves a group as one, keeping its shapes where they are in it', () => {
    const els = [box('a', 0, 0, { groupIds: ['g'] }), box('a2', 0, 80, { groupIds: ['g'] }), box('b', 500, -400), link('x', 'b', 'a')];
    const res = layoutShapes(els, null, 'down')!;
    const m = byId(res.elements);
    expect(m.get('a2')!.x - m.get('a')!.x).toBe(0);
    expect(m.get('a2')!.y - m.get('a')!.y).toBe(80);
    expect(mid(m.get('b')!)[1]).toBeLessThan(m.get('a')!.y);
  });
});

describe('what auto-layout touches', () => {
  it('with nothing selected, leaves shapes that no arrow joins alone', () => {
    const els = [...jumble(), box('loose', 2000, 2000), createElement('text', { id: 'note', x: -900, y: -900, text: 'hi' })];
    const res = layoutShapes(els, null, 'down')!;
    const m = byId(res.elements);
    expect(m.get('loose')).toBe(els.find((e) => e.id === 'loose'));
    expect(m.get('note')).toBe(els.find((e) => e.id === 'note'));
  });

  it('with a selection, moves only what is selected', () => {
    const els = jumble();
    const res = layoutShapes(els, new Set(['start', 'check', 'e1']), 'down')!;
    const m = byId(res.elements);
    for (const id of ['yes', 'no', 'done']) expect(m.get(id)).toBe(els.find((e) => e.id === id));
    expect(mid(m.get('start')!)[1]).toBeLessThan(mid(m.get('check')!)[1]);
    expectBound(res.elements);
  });

  it('with one shape selected, lays out everything joined to it', () => {
    const els = [...jumble(), box('p', 3000, 0), box('q', 3500, 500), link('pq', 'p', 'q')];
    const res = layoutShapes(els, new Set(['yes']), 'down')!;
    const m = byId(res.elements);
    expect(m.get('p')).toBe(els.find((e) => e.id === 'p'));
    expect(mid(m.get('start')!)[1]).toBeLessThan(mid(m.get('done')!)[1]);
  });

  it('never moves locked shapes, frames or diagrams from code', () => {
    const els = [
      box('a', 0, 0, { locked: true }),
      box('b', 300, 300),
      box('c', 600, 0),
      createElement('frame', { id: 'f', x: -100, y: -100, width: 1000, height: 800 }),
      box('d', 50, 900, { meta: { source: 'code', diagram: 'D' } }),
      link('ab', 'a', 'b'),
      link('bc', 'b', 'c'),
      link('cd', 'c', 'd'),
    ];
    const res = layoutShapes(els, null, 'down')!;
    const m = byId(res.elements);
    for (const id of ['a', 'f', 'd']) expect(m.get(id)).toBe(els.find((e) => e.id === id));
    expect(mid(m.get('b')!)[1]).toBeLessThan(mid(m.get('c')!)[1]);
  });

  it('has nothing to do with fewer than two shapes', () => {
    expect(layoutShapes([box('a', 0, 0)], null, 'down')).toBeNull();
    expect(layoutShapes([box('a', 0, 0), box('b', 9, 9)], null, 'down')).toBeNull();
  });

  it('takes in the rest of a selected shape’s group', () => {
    const els = [box('a', 0, 0, { groupIds: ['g'] }), box('b', 0, 0, { groupIds: ['g'] }), box('c', 0, 0)];
    expect([...expandSelection(els, ['a'])].sort()).toEqual(['a', 'b']);
  });
});

describe('which way shapes flow', () => {
  it('reads it from where their arrows run, top to bottom when there are none', () => {
    const across = updateBoundArrows([box('a', 0, 0), box('b', 400, 80), link('ab', 'a', 'b')], new Set(['a', 'b']));
    const down = updateBoundArrows([box('a', 0, 0), box('b', 60, 300), link('ab', 'a', 'b')], new Set(['a', 'b']));
    expect(shapesFlow(across, null)).toBe('right');
    expect(shapesFlow(down, null)).toBe('down');
    expect(shapesFlow([box('a', 0, 0), box('b', 400, 0)], null)).toBe('down');
  });
});

describe('auto-layout on the board', () => {
  beforeAll(() => loadIcons(), 60_000);
  beforeEach(() => {
    useStore.setState({ elements: [], code: '', codeDiagram: null, selectedIds: [], past: [], future: [], viewOnly: false, presenting: null });
  });
  const board = () => useStore.getState();

  it('sets a diagram’s direction in its code and redraws it in place, as one undo step', async () => {
    const id = (await applyCode('direction right\nWeb > API > Database', false, 'replace')).diagram!;
    const before = board().elements;
    const pastBefore = board().past.length;
    const corner = (els: XElement[]) => {
      const d = diagramElements(els, diagramIds(els)[0]);
      return [Math.min(...d.map((e) => e.x)), Math.min(...d.map((e) => e.y))];
    };
    const res = await autoLayout('down');
    expect(res).toMatchObject({ diagrams: 1, fixed: 0 });
    const s = board();
    expect(diagramCode(s.elements, id, s.code)).toBe('direction down\nWeb > API > Database');
    const nodes = diagramElements(s.elements, id).filter((e) => e.type !== 'arrow');
    const ys = ['Web', 'API', 'Database'].map((t) => nodes.find((e) => e.text === t)!.y);
    expect(ys[0]).toBeLessThan(ys[1]);
    expect(ys[1]).toBeLessThan(ys[2]);
    expect(corner(s.elements)).toEqual(corner(before));
    expect(s.past.length).toBe(pastBefore + 1);
    s.undo();
    expect(board().elements).toBe(before);
  });

  it('lays out hand-drawn shapes and diagrams together with nothing selected', async () => {
    await applyCode('flowchart TD\n  A --> B', false, 'replace');
    const hand = jumble().map((e) => (e.type === 'arrow' ? e : { ...e, x: e.x + 5000 }));
    board().set({ elements: [...board().elements, ...hand] });
    const res = await autoLayout('right');
    expect(res.diagrams).toBe(1);
    expect(res.shapes).toBeGreaterThan(0);
    const s = board();
    expect(diagramCode(s.elements, diagramIds(s.elements)[0], s.code)).toBe('flowchart LR\n  A --> B');
    const m = byId(s.elements);
    expect(mid(m.get('start')!)[0]).toBeLessThan(mid(m.get('check')!)[0]);
    expectBound(s.elements);
  });

  it('Auto keeps each diagram’s direction and tidies the shapes the way their arrows run', async () => {
    await applyCode('flowchart LR\n  A --> B --> C', false, 'replace');
    // hand-drawn: a chain running across, jumbled up and down
    const hand = updateBoundArrows([box('p', 5000, 0), box('q', 5400, 200), box('r', 5800, -100), link('pq', 'p', 'q'), link('qr', 'q', 'r')], new Set(['p', 'q', 'r']));
    board().set({ elements: [...board().elements, ...hand] });
    const res = await autoLayout('auto');
    expect(res.diagrams).toBe(1);
    const s = board();
    expect(diagramCode(s.elements, diagramIds(s.elements)[0], s.code)).toBe('flowchart LR\n  A --> B --> C');
    const m = byId(s.elements);
    expect(mid(m.get('p')!)[0]).toBeLessThan(mid(m.get('q')!)[0]);
    expect(mid(m.get('q')!)[0]).toBeLessThan(mid(m.get('r')!)[0]);
    expect(mid(m.get('p')!)[1]).toBeCloseTo(mid(m.get('r')!)[1], 0);
    expectBound(s.elements);
  });

  it('leaves a diagram with a set layout alone and says so', async () => {
    await applyCode('sequence\nAlice > Bob: hi', false, 'replace');
    const before = board().elements;
    const res = await autoLayout('right');
    expect(res).toMatchObject({ diagrams: 0, fixed: 1 });
    expect(board().elements).toBe(before);
    expect(board().toasts.at(-1)?.message).toMatch(/set layout/);
  });

  it('does nothing on a board opened to view only', async () => {
    board().set({ elements: jumble(), viewOnly: true });
    const before = board().elements;
    await autoLayout('down');
    expect(board().elements).toBe(before);
  });
});
