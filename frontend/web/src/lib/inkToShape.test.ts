import { describe, expect, it } from 'vitest';
import type { Point, XElement } from '../types';
import { DEFAULT_STYLE } from './constants';
import { createElement } from './element';
import { inkToShape, tidyStroke } from './inkToShape';

/** A pen stroke through the given corners, as the canvas records it (points from where it started). */
function stroke(corners: Point[], props: Partial<XElement> = {}): XElement {
  const pts: Point[] = [];
  for (let i = 1; i < corners.length; i++) {
    const [a, b] = [corners[i - 1], corners[i]];
    const n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 6));
    for (let k = i === 1 ? 0 : 1; k <= n; k++) pts.push([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]);
  }
  const [x, y] = pts[0];
  return createElement('freedraw', { x, y, points: pts.map(([px, py]) => [px - x, py - y] as Point), ...props });
}

const ctx = (elements: XElement[] = [], zoom = 1) => ({ style: { ...DEFAULT_STYLE, backgroundColor: '#ffec99', fillStyle: 'solid' as const, roughness: 1 }, elements, zoom });

describe('inkToShape', () => {
  it('a rectangle keeps the ink’s colour, width, opacity and group, and takes the panel’s fill', () => {
    const ink = stroke([[100, 100], [300, 100], [300, 200], [100, 200], [100, 100]], { strokeColor: '#e03131', strokeWidth: 4, opacity: 60, groupIds: ['g1'] });
    const el = inkToShape(ink, ctx())!;
    expect(el).toMatchObject({ type: 'rectangle', x: 100, y: 100, width: 200, height: 100, angle: 0, strokeColor: '#e03131', strokeWidth: 4, opacity: 60, groupIds: ['g1'] });
    expect(el).toMatchObject({ backgroundColor: '#ffec99', fillStyle: 'solid', roughness: 1, strokeStyle: 'solid' });
    expect(el.id).not.toBe(ink.id);
  });

  it('a triangle', () => {
    expect(inkToShape(stroke([[200, 100], [300, 260], [100, 260], [200, 100]]), ctx())?.type).toBe('triangle');
  });

  it('a line', () => {
    const el = inkToShape(stroke([[10, 20], [310, 20]]), ctx())!;
    expect(el).toMatchObject({ type: 'line', x: 10, y: 20, points: [[0, 0], [300, 0]], startArrowhead: 'none', endArrowhead: 'none' });
  });

  it('an arrow points where its head was drawn', () => {
    const el = inkToShape(stroke([[100, 200], [400, 200], [370, 180], [400, 200], [370, 222]]), ctx())!;
    expect(el).toMatchObject({ type: 'arrow', x: 100, y: 200, startArrowhead: 'none', endArrowhead: 'arrow', routing: 'straight' });
    expect(el.points![1][0]).toBeCloseTo(300, 0);
    expect(el.points![1][1]).toBeCloseTo(0, 0);
  });

  it('an arrow has a head even when the panel’s arrowheads are off', () => {
    const el = inkToShape(stroke([[0, 0], [300, 0], [270, -22], [300, 0], [270, 22]]), { ...ctx(), style: { ...DEFAULT_STYLE, endArrowhead: 'none' } })!;
    expect(el.endArrowhead).toBe('arrow');
  });

  it('an arrow drawn from one shape onto another connects them', () => {
    const a = createElement('rectangle', { id: 'a', x: 0, y: 150, width: 120, height: 100 });
    const b = createElement('ellipse', { id: 'b', x: 380, y: 150, width: 120, height: 100 });
    const el = inkToShape(stroke([[100, 200], [400, 200], [370, 180], [400, 200], [370, 222]]), ctx([a, b]))!;
    expect(el.startBinding?.elementId).toBe('a');
    expect(el.endBinding?.elementId).toBe('b');
  });

  it('a line doesn’t attach to shapes (as with the Line tool)', () => {
    const a = createElement('rectangle', { id: 'a', x: 0, y: 0, width: 120, height: 100 });
    const el = inkToShape(stroke([[60, 50], [400, 50]]), ctx([a]))!;
    expect(el.type).toBe('line');
    expect(el.startBinding ?? null).toBeNull();
  });

  it('a stroke too small on screen stays ink, at any zoom', () => {
    const tiny = stroke([[0, 0], [8, 0], [8, 6], [0, 6], [0, 0]]);
    expect(inkToShape(tiny, ctx())).toBeNull();
    // the same stroke zoomed in 4× is 40px across on screen
    expect(inkToShape(tiny, ctx([], 4))?.type).toBe('rectangle');
  });

  it('a scribble stays ink', () => {
    expect(inkToShape(stroke([[0, 0], [90, 20], [10, 50], [100, 80], [5, 110], [80, 120], [0, 0]]), ctx())).toBeNull();
  });

  it('only pen strokes', () => {
    expect(inkToShape(createElement('rectangle', { width: 100, height: 100 }), ctx())).toBeNull();
  });
});

describe('tidyStroke', () => {
  it('measures the points from the stroke’s top-left corner', () => {
    const el = tidyStroke(createElement('freedraw', { x: 50, y: 50, points: [[0, 0], [-20, 10], [30, -5]] }));
    expect(el).toMatchObject({ x: 30, y: 45, points: [[20, 5], [0, 15], [50, 0]] });
  });
});
