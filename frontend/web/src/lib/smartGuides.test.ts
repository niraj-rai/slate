import { describe, expect, it } from 'vitest';
import { createElement } from './element';
import type { Bounds } from './geometry';
import {
  formatGap,
  guideTargets,
  guidesFor,
  nearView,
  neighbourGaps,
  shiftBounds,
  snapMove,
  snapResize,
  spacingCandidates,
  viewBounds,
  type AlignGuide,
  type GapGuide,
  type SizeGuide,
} from './smartGuides';

const B = (x: number, y: number, w: number, h: number): Bounds => ({ minX: x, minY: y, maxX: x + w, maxY: y + h });

describe('snapMove: edges and centres', () => {
  const target = B(100, 100, 100, 50);

  it('snaps a left edge to a left edge within reach', () => {
    const r = snapMove(B(104, 300, 80, 40), [target], 6, { spacing: false });
    expect(r).toMatchObject({ dx: -4, snappedX: true, snappedY: false });
  });

  it('snaps centre to centre', () => {
    // centre 147 → 150
    const r = snapMove(B(127, 300, 40, 40), [target], 6, { spacing: false });
    expect(r.dx).toBe(3);
  });

  it('snaps a right edge to a left edge (touching)', () => {
    const r = snapMove(B(15, 100, 80, 50), [target], 6, { spacing: false });
    expect(r.dx).toBe(5);
    // the top and bottom already line up: nothing to correct, but it counts as snapped
    expect(r).toMatchObject({ dy: 0, snappedY: true });
  });

  it('leaves the box alone beyond reach', () => {
    const r = snapMove(B(120, 300, 20, 40), [target], 6, { spacing: false });
    expect(r).toMatchObject({ dx: 0, dy: 0, snappedX: false, snappedY: false });
  });

  it('picks the nearest of several lines', () => {
    const r = snapMove(B(0, 0, 50, 50), [B(-3, 200, 10, 10), B(2, 400, 10, 10)], 6, { spacing: false });
    expect(r.dx).toBe(2);
  });

  it('keeps a locked axis where it is', () => {
    const r = snapMove(B(104, 103, 80, 40), [target], 6, { lockX: true, spacing: false });
    expect(r).toMatchObject({ dx: 0, snappedX: false, dy: 2, snappedY: true });
  });

  it('scales the reach with zoom through its caller (board units)', () => {
    // 6 screen px at 0.5 zoom is 12 board units
    expect(snapMove(B(110, 300, 20, 40), [target], 6 / 0.5, { spacing: false }).dx).toBe(-10);
    expect(snapMove(B(110, 300, 20, 40), [target], 6 / 2, { spacing: false }).snappedX).toBe(false);
  });
});

describe('equal spacing', () => {
  // a row of two boxes with a 40 gap between them
  const a = B(0, 0, 100, 50);
  const b = B(140, 0, 100, 50);

  it('lists the gaps between neighbours in a row', () => {
    expect(neighbourGaps([b, a], 'x').map((p) => p.gap)).toEqual([40]);
  });

  it('ignores shapes that are not in the same row', () => {
    expect(neighbourGaps([a, B(140, 200, 100, 50)], 'x')).toEqual([]);
  });

  it('offers the row gap after the last box', () => {
    // box at 283: gap to b would be 43, 40 wanted
    expect(spacingCandidates(B(283, 0, 60, 50), [a, b], 'x', 6)).toContain(-3);
  });

  it('offers the row gap before the first box', () => {
    expect(spacingCandidates(B(-98, 0, 60, 50), [a, b], 'x', 6)).toContain(-2);
  });

  it('offers the middle between two neighbours', () => {
    // between a (ends 100) and c (starts 300), a 60-wide box centres at 170
    const c = B(300, 0, 100, 50);
    expect(spacingCandidates(B(167, 10, 60, 30), [a, c], 'x', 6)).toContain(3);
  });

  it('snaps to equal spacing when no edge is nearer', () => {
    const r = snapMove(B(283, 0, 60, 25), [a, b], 6);
    // top already aligned with a and b; x moves to 280 for a 40 gap
    expect(r.dx).toBe(-3);
  });

  it('shows equal spacing with every matching gap', () => {
    const box = B(280, 0, 60, 50);
    const g = guidesFor(box, [a, b], 0.5).filter((x): x is GapGuide => x.kind === 'gap');
    expect(g).toHaveLength(1);
    expect(g[0]).toMatchObject({ axis: 'x', gap: 40, equal: true });
    expect(g[0].spans.map((s) => [s.from, s.to])).toEqual([
      [240, 280],
      [100, 140],
    ]);
  });

  it('shows the box centred between two neighbours as equal spacing', () => {
    const c = B(300, 0, 100, 50);
    const g = guidesFor(B(170, 10, 60, 30), [a, c], 0.5).find((x): x is GapGuide => x.kind === 'gap');
    expect(g).toMatchObject({ gap: 70, equal: true });
    expect(g!.spans).toHaveLength(2);
  });

  it('works in columns too', () => {
    const top = B(0, 0, 50, 100);
    const below = B(0, 130, 50, 100);
    const r = snapMove(B(0, 262, 50, 40), [top, below], 6);
    expect(r.dy).toBe(-2);
    const g = guidesFor(shiftBounds(B(0, 262, 50, 40), 0, r.dy), [top, below], 0.5).find((x): x is GapGuide => x.kind === 'gap');
    expect(g).toMatchObject({ axis: 'y', gap: 30, equal: true });
  });

  it('needs three shapes: one gap alone is a plain distance', () => {
    const g = guidesFor(B(150, 0, 50, 50), [a], 0.5, { distances: 500 }).filter((x): x is GapGuide => x.kind === 'gap');
    expect(g).toEqual([{ kind: 'gap', axis: 'x', gap: 50, equal: false, spans: [{ from: 100, to: 150, at: 25 }] }]);
    expect(guidesFor(B(150, 0, 50, 50), [a], 0.5).some((x) => x.kind === 'gap')).toBe(false);
  });

  it('leaves out distances beyond the reach', () => {
    expect(guidesFor(B(900, 0, 50, 50), [a], 0.5, { distances: 500 }).some((x) => x.kind === 'gap')).toBe(false);
  });
});

describe('guidesFor: alignment lines', () => {
  it('draws one line per lined-up edge, spanning both boxes', () => {
    const g = guidesFor(B(100, 300, 50, 50), [B(100, 0, 80, 40)], 0.5).filter((x): x is AlignGuide => x.kind === 'align');
    expect(g).toEqual([{ kind: 'align', axis: 'x', at: 100, from: 0, to: 350, marks: [300, 350, 0, 40] }]);
  });

  it('merges every box touching the same line', () => {
    const g = guidesFor(B(100, 300, 50, 50), [B(100, 0, 80, 40), B(60, 600, 80, 40)], 0.5).filter((x): x is AlignGuide => x.kind === 'align');
    // left edges at 100 and the third box's centre at 100
    expect(g).toHaveLength(1);
    expect(g[0]).toMatchObject({ at: 100, from: 0, to: 640 });
  });

  it('shows centre lines', () => {
    const g = guidesFor(B(75, 300, 50, 50), [B(0, 0, 200, 40)], 0.5).filter((x): x is AlignGuide => x.kind === 'align');
    expect(g.map((x) => x.at)).toEqual([100]);
  });

  it('counts within half a pixel as lined up', () => {
    expect(guidesFor(B(100.3, 300, 50, 50), [B(100, 0, 80, 40)], 0.5).some((x) => x.kind === 'align')).toBe(true);
    expect(guidesFor(B(101, 300, 50, 50), [B(100, 0, 80, 40)], 0.5).some((x) => x.kind === 'align')).toBe(false);
  });
});

describe('snapResize and sizes', () => {
  const t = B(0, 0, 120, 80);

  it('snaps the dragged right edge to another edge', () => {
    const r = snapResize(B(300, 200, 116, 40), { x: 1, y: 0 }, [B(0, 0, 420, 10)], 6);
    expect(r).toMatchObject({ dx: 4, snappedX: true, snappedY: false });
  });

  it('snaps the dragged left edge so the width matches', () => {
    // left edge dragged: width 117 → 120 means moving the left edge by -3
    const r = snapResize(B(303, 200, 117, 40), { x: -1, y: 0 }, [t], 6);
    expect(r.dx).toBe(-3);
  });

  it('snaps the bottom edge so the height matches', () => {
    const r = snapResize(B(300, 200, 50, 84), { x: 0, y: 1 }, [t], 6);
    expect(r).toMatchObject({ dy: -4, snappedY: true, snappedX: false });
  });

  it('marks matching widths and heights', () => {
    const g = guidesFor(B(300, 200, 120, 80), [t, B(0, 400, 120, 30)], 0.5, { sizes: true }).filter((x): x is SizeGuide => x.kind === 'size');
    expect(g.map((x) => [x.dim, x.size, x.boxes.length])).toEqual([
      ['width', 120, 3],
      ['height', 80, 2],
    ]);
  });

  it('leaves size marks out unless asked', () => {
    expect(guidesFor(B(300, 200, 120, 80), [t], 0.5).some((x) => x.kind === 'size')).toBe(false);
  });
});

describe('guideTargets', () => {
  const rect = (id: string, x: number, groupIds: string[] = [], extra = {}) => createElement('rectangle', { id, x, y: 0, width: 50, height: 50, groupIds, ...extra });

  it('leaves out the moving shapes and connectors', () => {
    const els = [rect('a', 0), rect('b', 100), createElement('arrow', { id: 'c', x: 0, y: 0, points: [[0, 0], [100, 0]] })];
    expect(guideTargets(els, new Set(['a'])).map((t) => t.id)).toEqual(['b']);
  });

  it('treats a group as one box', () => {
    const els = [rect('a', 0, ['g']), rect('b', 100, ['g']), rect('c', 300)];
    const ts = guideTargets(els, new Set());
    expect(ts.map((t) => t.id)).toEqual(['c', 'group:g']);
    expect(ts[1].b).toEqual(B(0, 0, 150, 50));
  });

  it('splits a group when some of its shapes are moving', () => {
    const els = [rect('a', 0, ['g']), rect('b', 100, ['g'])];
    expect(guideTargets(els, new Set(['a'])).map((t) => t.id)).toEqual(['b']);
  });

  it('uses the bounding box of a rotated shape', () => {
    const [t] = guideTargets([rect('a', 0, [], { angle: Math.PI / 4 })], new Set());
    const half = (50 * Math.SQRT2) / 2;
    expect(t.b.minX).toBeCloseTo(25 - half);
    expect(t.b.maxY).toBeCloseTo(25 + half);
  });

  it('keeps frames as targets', () => {
    const f = createElement('frame', { id: 'f', x: 0, y: 0, width: 400, height: 300 });
    expect(guideTargets([f], new Set()).map((t) => t.id)).toEqual(['f']);
  });
});

describe('view filtering and labels', () => {
  it('turns the viewport into board bounds', () => {
    expect(viewBounds(800, 600, { x: -100, y: 50, zoom: 2 })).toEqual({ minX: 50, minY: -25, maxX: 450, maxY: 275 });
  });

  it('keeps targets near the view and drops far ones', () => {
    const view = B(0, 0, 100, 100);
    const ts = [
      { id: 'in', b: B(10, 10, 5, 5) },
      { id: 'margin', b: B(130, 10, 5, 5) },
      { id: 'far', b: B(1000, 10, 5, 5) },
    ];
    expect(nearView(ts, view).map((t) => t.id)).toEqual(['in', 'margin']);
  });

  it('formats gaps', () => {
    expect(formatGap(40)).toBe('40');
    expect(formatGap(39.96)).toBe('40');
    expect(formatGap(7.25)).toBe('7.3');
    expect(formatGap(123.4)).toBe('123');
  });
});
