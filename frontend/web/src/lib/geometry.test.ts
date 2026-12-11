import { describe, expect, it } from 'vitest';
import type { Point, XElement } from '../types';
import { createElement, absolutePoints } from './element';
import {
  ANCHORS,
  anchorPoint,
  arrowLabelSize,
  bindingAt,
  boundaryPoint,
  getElementBounds,
  hitTest,
  nearestAnchor,
  polylineLength,
  polylineMidpoint,
  updateBoundArrows,
  type Bounds,
} from './geometry';

const box = (id: string, x: number, y: number, w = 140, h = 70): XElement => createElement('rectangle', { id, x, y, width: w, height: h });
const SIDES: Record<string, Point> = { top: [0.5, 0], right: [1, 0.5], bottom: [0.5, 1], left: [0, 0.5] };
const NORMALS: Record<string, Point> = { top: [0, -1], right: [1, 0], bottom: [0, 1], left: [-1, 0] };

/** Connects `a` (side `from`) to `b` (side `to`) with an elbow arrow and returns its routed points. */
function route(a: XElement, b: XElement, from: string, to: string): Point[] {
  const arrow = createElement('arrow', {
    id: 'arrow',
    points: [
      [0, 0],
      [10, 10],
    ],
    routing: 'elbow',
    startBinding: { elementId: a.id, anchor: SIDES[from] },
    endBinding: { elementId: b.id, anchor: SIDES[to] },
  });
  const out = updateBoundArrows([a, b, arrow]);
  return absolutePoints(out.find((e) => e.id === 'arrow')!);
}

/** True if the open segment p→q passes through the inside of the box. */
function crossesInside(p: Point, q: Point, b: Bounds) {
  const e = 1;
  return Math.max(p[0], q[0]) > b.minX + e && Math.min(p[0], q[0]) < b.maxX - e && Math.max(p[1], q[1]) > b.minY + e && Math.min(p[1], q[1]) < b.maxY - e;
}

const dir = (p: Point, q: Point): Point => [Math.sign(Math.round(q[0] - p[0])), Math.sign(Math.round(q[1] - p[1]))];

describe('connection points', () => {
  const a = box('A', 100, 100, 200, 100);

  it('offers the four side middles', () => {
    expect(ANCHORS).toEqual([
      [0.5, 0],
      [1, 0.5],
      [0.5, 1],
      [0, 0.5],
    ]);
  });

  it('puts an anchored end just outside the side it is on', () => {
    const [x, y] = anchorPoint(a, [0.5, 1]); // bottom middle
    expect(x).toBeCloseTo(200);
    expect(y).toBeGreaterThan(200);
    expect(y).toBeLessThan(210);
  });

  it('snaps to the nearest connection point within the radius only', () => {
    expect(nearestAnchor(a, [201, 198], 16)).toEqual([0.5, 1]);
    expect(nearestAnchor(a, [150, 150], 16)).toBeNull();
  });

  it('pins a binding near a connection point and floats elsewhere', () => {
    expect(bindingAt(a, [299, 151], 1)).toEqual({ elementId: 'A', anchor: [1, 0.5] });
    expect(bindingAt(a, [160, 140], 1)).toEqual({ elementId: 'A' });
  });

  it('follows the shape when it moves', () => {
    const arrow = createElement('arrow', { id: 'x', points: [[0, 0], [50, 0]], startBinding: { elementId: 'A', anchor: [0.5, 1] } });
    const moved = { ...a, x: a.x + 300 };
    const [start] = absolutePoints(updateBoundArrows([moved, arrow]).find((e) => e.id === 'x')!);
    expect(start[0]).toBeCloseTo(500);
  });
});

describe('elbow routing', () => {
  // source box at the origin, target placed so each pair of sides is tested, including awkward ones
  const cases: [string, string, number, number][] = [
    ['right', 'left', 260, 0],
    ['bottom', 'top', 0, 200],
    ['right', 'top', 240, 160],
    ['bottom', 'left', 220, 180],
    ['left', 'right', 260, 40], // target is on the "wrong" side: must go around
    ['top', 'bottom', 60, 200],
    ['right', 'right', 240, 160],
    ['bottom', 'bottom', 230, 0],
  ];

  for (const [from, to, dx, dy] of cases) {
    it(`routes ${from} → ${to} orthogonally without cutting through either shape`, () => {
      const a = box('A', 0, 0);
      const b = box('B', dx, dy);
      const pts = route(a, b, from, to);
      expect(pts.length).toBeGreaterThanOrEqual(2);
      // every segment is horizontal or vertical
      for (let i = 1; i < pts.length; i++) {
        const [p, q] = [pts[i - 1], pts[i]];
        expect(Math.abs(p[0] - q[0]) < 0.01 || Math.abs(p[1] - q[1]) < 0.01).toBe(true);
      }
      // ends sit on the chosen connection points
      expect(pts[0][0]).toBeCloseTo(anchorPoint(a, SIDES[from])[0]);
      expect(pts[0][1]).toBeCloseTo(anchorPoint(a, SIDES[from])[1]);
      expect(pts[pts.length - 1][0]).toBeCloseTo(anchorPoint(b, SIDES[to])[0]);
      expect(pts[pts.length - 1][1]).toBeCloseTo(anchorPoint(b, SIDES[to])[1]);
      // leaves straight out of the start side and enters straight into the end side
      expect(dir(pts[0], pts[1])).toEqual(NORMALS[from]);
      expect(dir(pts[pts.length - 1], pts[pts.length - 2])).toEqual(NORMALS[to]);
      // no segment passes through either box
      const boxes = [getElementBounds(a), getElementBounds(b)];
      for (let i = 1; i < pts.length; i++) for (const bb of boxes) expect(crossesInside(pts[i - 1], pts[i], bb)).toBe(false);
    });
  }

  it('picks facing sides for floating elbow ends', () => {
    const a = box('A', 0, 0);
    const b = box('B', 400, 0);
    const arrow = createElement('arrow', { id: 'arrow', points: [[0, 0], [10, 10]], routing: 'elbow', startBinding: { elementId: 'A' }, endBinding: { elementId: 'B' } });
    const pts = absolutePoints(updateBoundArrows([a, b, arrow]).find((e) => e.id === 'arrow')!);
    expect(pts[0][0]).toBeGreaterThanOrEqual(140); // right side of A
    expect(pts[pts.length - 1][0]).toBeLessThanOrEqual(400); // left side of B
    expect(pts[0][1]).toBeCloseTo(35);
  });
});

describe('straight bindings', () => {
  it('clips floating ends to the shape outlines', () => {
    const a = box('A', 0, 0, 100, 100);
    const b = createElement('ellipse', { id: 'B', x: 300, y: 0, width: 100, height: 100 });
    const arrow = createElement('arrow', { id: 'arrow', points: [[0, 0], [10, 0]], startBinding: { elementId: 'A' }, endBinding: { elementId: 'B' } });
    const pts = absolutePoints(updateBoundArrows([a, b, arrow]).find((e) => e.id === 'arrow')!);
    expect(pts[0][0]).toBeGreaterThanOrEqual(100);
    expect(pts[0][0]).toBeLessThan(110);
    expect(pts[1][0]).toBeGreaterThan(290);
    expect(pts[1][0]).toBeLessThanOrEqual(300);
  });

  it('finds the outline point toward a target', () => {
    const a = box('A', 0, 0, 100, 100);
    const [x, y] = boundaryPoint(a, [50, 500]);
    expect(x).toBeCloseTo(50);
    expect(y).toBeGreaterThanOrEqual(100);
  });
});

describe('polylines and labels', () => {
  it('measures length and midpoint', () => {
    const pts: Point[] = [
      [0, 0],
      [100, 0],
      [100, 100],
    ];
    expect(polylineLength(pts)).toBe(200);
    expect(polylineMidpoint(pts)).toEqual([100, 0]);
  });

  it('sizes arrow label backdrops by their longest line', () => {
    const one = arrowLabelSize('hello', 14);
    const two = arrowLabelSize('hello\nworld!', 14);
    expect(one.width).toBeCloseTo(5 * 14 * 0.55 + 12);
    expect(two.width).toBeCloseTo(6 * 14 * 0.55 + 12);
    expect(two.height).toBeGreaterThan(one.height);
  });
});

describe('triangles', () => {
  const tri = createElement('triangle', { x: 0, y: 0, width: 100, height: 80 });

  it('are hit inside and on their outline, not in the corners of their box', () => {
    expect(hitTest(tri, [50, 50], 2)).toBe(true);
    expect(hitTest(tri, [50, 1], 2)).toBe(true);
    expect(hitTest(tri, [5, 5], 2)).toBe(false);
    expect(hitTest(tri, [95, 10], 2)).toBe(false);
  });

  it('take arrows on their slanted sides', () => {
    // towards the left middle of the box: the left side is at x = 25 there
    const p = boundaryPoint(tri, [-100, 40]);
    expect(p[0]).toBeGreaterThan(15);
    expect(p[0]).toBeLessThan(25);
    expect(p[1]).toBeCloseTo(40);
    // straight down: the base
    expect(boundaryPoint(tri, [50, 300])[1]).toBeGreaterThan(80);
  });

  it('turn with their angle', () => {
    const down = { ...tri, angle: Math.PI };
    expect(hitTest(down, [50, 75], 2)).toBe(true);
    expect(hitTest(down, [5, 75], 2)).toBe(false);
  });
});
