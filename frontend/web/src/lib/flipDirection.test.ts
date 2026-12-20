import { beforeEach, describe, expect, it } from 'vitest';
import type { Point, XElement } from '../types';
import { absolutePoints, createElement, flipLinear, mutate } from './element';
import { renderedPoints, updateBoundArrows } from './geometry';
import { arrowLabelLayout } from '../render/textLayout';
import { useStore } from '../store/store';
import { canFlip, getAction } from '../actions/registry';
import { buildContextMenu } from '../canvas/contextMenuModel';

const flip = (el: XElement) => mutate(el, flipLinear(el));
/** The drawn route in board coordinates. */
const route = (el: XElement): Point[] => renderedPoints(el).map(([x, y]) => [el.x + x, el.y + y]);
/** Same points, give or take float round-off. */
function samePoints(got: Point[], want: Point[]) {
  expect(got).toHaveLength(want.length);
  got.forEach((p, i) => {
    expect(p[0]).toBeCloseTo(want[i][0]);
    expect(p[1]).toBeCloseTo(want[i][1]);
  });
}

const a = createElement('rectangle', { id: 'A', x: 0, y: 0, width: 100, height: 60 });
const b = createElement('rectangle', { id: 'B', x: 300, y: 200, width: 100, height: 60 });

function connector(props: Partial<XElement> = {}): XElement {
  const el = createElement('arrow', {
    id: 'arr',
    startBinding: { elementId: 'A' },
    endBinding: { elementId: 'B', anchor: [0, 0.5] },
    startArrowhead: 'dot',
    endArrowhead: 'triangle',
    points: [
      [0, 0],
      [100, 0],
    ],
    text: 'sends',
    ...props,
  });
  return updateBoundArrows([a, b, el]).find((e) => e.id === el.id)!;
}

describe('flipLinear', () => {
  it('reverses the points and swaps the bindings, so the arrowheads move to the other ends', () => {
    const el = connector();
    const f = flip(el);
    samePoints(absolutePoints(f), [...absolutePoints(el)].reverse());
    expect(f.points![0]).toEqual([0, 0]);
    expect(f.startBinding).toEqual({ elementId: 'B', anchor: [0, 0.5] });
    expect(f.endBinding).toEqual({ elementId: 'A' });
    // the head is still the end's, and the end is now at A: the arrow points at A
    expect(f.endArrowhead).toBe('triangle');
    expect(f.startArrowhead).toBe('dot');
    samePoints([absolutePoints(f).at(-1)!], [absolutePoints(el)[0]]);
  });

  it('gives an unbound end no binding', () => {
    const el = createElement('line', { points: [[0, 0], [50, 20]], startBinding: { elementId: 'A' }, endBinding: undefined });
    const f = flip(el);
    expect(f.startBinding).toBeNull();
    expect(f.endBinding).toEqual({ elementId: 'A' });
  });

  it('keeps an elbow route and a curved line on the same path', () => {
    for (const routing of ['elbow', 'curved'] as const) {
      const el = connector({ routing });
      const f = flip(el);
      samePoints(route(f), [...route(el)].reverse());
    }
  });

  it('keeps the label where it is', () => {
    const el = connector({ routing: 'elbow' });
    const f = flip(el);
    const before = arrowLabelLayout(el);
    const after = arrowLabelLayout(f);
    expect(f.x + after.cx).toBeCloseTo(el.x + before.cx);
    expect(f.y + after.boxY).toBeCloseTo(el.y + before.boxY);
  });

  it('flipping twice gives the connector back', () => {
    const el = connector({ routing: 'elbow' });
    const twice = flip(flip(el));
    samePoints(absolutePoints(twice), absolutePoints(el));
    expect(twice.startBinding).toEqual(el.startBinding);
    expect(twice.endArrowhead).toBe(el.endArrowhead);
  });
});

describe('flipDirection (store, command, menu)', () => {
  beforeEach(() => {
    useStore.setState({ elements: [], selectedIds: [], past: [], future: [], viewOnly: false });
  });

  it('flips every selected connector as one undo step, and undo puts them back', () => {
    const one = connector({ id: 'one' });
    const two = connector({ id: 'two', routing: 'elbow' });
    useStore.setState({ elements: [a, b, one, two], selectedIds: ['one', 'two'] });
    const before = useStore.getState().elements;
    useStore.getState().flipDirection();
    const after = useStore.getState().elements;
    for (const id of ['one', 'two']) {
      const el = after.find((e) => e.id === id)!;
      expect(el.startBinding?.elementId).toBe('B');
      expect(el.endBinding?.elementId).toBe('A');
    }
    // the elbow's bends stay where they were
    samePoints(route(after.find((e) => e.id === 'two')!), [...route(two)].reverse());
    expect(useStore.getState().past).toHaveLength(1);
    useStore.getState().undo();
    expect(useStore.getState().elements).toBe(before);
  });

  it('is offered only when every selected element is an arrow or line, and leaves locked ones', () => {
    const el = connector();
    const locked = connector({ id: 'locked', locked: true });
    const s = { elements: [a, b, el, locked], viewOnly: false };
    expect(canFlip({ ...s, selectedIds: ['arr'] })).toBe(true);
    expect(canFlip({ ...s, selectedIds: ['arr', 'A'] })).toBe(false);
    expect(canFlip({ ...s, selectedIds: ['locked'] })).toBe(false);
    expect(canFlip({ ...s, selectedIds: ['arr'], viewOnly: true })).toBe(false);

    const menu = (selectedIds: string[]) => buildContextMenu('selection', { ...s, selectedIds, grid: false, snap: false }).some((e) => e.kind === 'action' && e.id === 'flipDirection');
    expect(menu(['arr'])).toBe(true);
    expect(menu(['arr', 'A'])).toBe(false);

    useStore.setState({ elements: s.elements, selectedIds: ['arr', 'locked'] });
    getAction('flipDirection')!.run();
    const els = useStore.getState().elements;
    expect(els.find((e) => e.id === 'arr')!.startBinding?.elementId).toBe('B');
    expect(els.find((e) => e.id === 'locked')!.startBinding?.elementId).toBe('A');
    expect(getAction('flipDirection')!.keys).toBe('⇧F');
  });
});
