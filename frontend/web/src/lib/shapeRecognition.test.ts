import { describe, expect, it } from 'vitest';
import type { Point } from '../types';
import { recogniseStroke, resample, simplify, triangleBox, type RecognisedShape } from './shapeRecognition';

// ---------- sample strokes, drawn the way a hand draws them ----------

/** A repeatable random wobble, so a failing sample fails every time. */
function wobble(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296 - 0.5;
  };
}

/** Pointer samples every ~`step` units along the corners given, each nudged by up to `jitter`. */
function hand(corners: Point[], { jitter = 2, step = 5, seed = 1 } = {}): Point[] {
  const rnd = wobble(seed);
  const out: Point[] = [];
  for (let i = 1; i < corners.length; i++) {
    const [a, b] = [corners[i - 1], corners[i]];
    const n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / step));
    for (let k = i === 1 ? 0 : 1; k <= n; k++) {
      const t = k / n;
      out.push([a[0] + (b[0] - a[0]) * t + rnd() * jitter, a[1] + (b[1] - a[1]) * t + rnd() * jitter]);
    }
  }
  return out;
}

/** Points round an ellipse from `from` through `sweep` radians. */
function arc(cx: number, cy: number, rx: number, ry: number, { from = -Math.PI / 2, sweep = Math.PI * 2, turn = 0, n = 80 } = {}): Point[] {
  return Array.from({ length: n + 1 }, (_, i) => {
    const t = from + (sweep * i) / n;
    const x = rx * Math.cos(t);
    const y = ry * Math.sin(t);
    return [cx + x * Math.cos(turn) - y * Math.sin(turn), cy + x * Math.sin(turn) + y * Math.cos(turn)] as Point;
  });
}

const turnAll = (pts: Point[], c: Point, a: number): Point[] =>
  pts.map(([x, y]) => [c[0] + (x - c[0]) * Math.cos(a) - (y - c[1]) * Math.sin(a), c[1] + (x - c[0]) * Math.sin(a) + (y - c[1]) * Math.cos(a)]);

const deg = (rad: number) => (rad * 180) / Math.PI;

function expectBox(r: RecognisedShape | null, kind: string, box: { x: number; y: number; width: number; height: number }, tol = 8) {
  expect(r?.kind).toBe(kind);
  if (!r || !('width' in r)) return;
  expect(Math.abs(r.x - box.x)).toBeLessThan(tol);
  expect(Math.abs(r.y - box.y)).toBeLessThan(tol);
  expect(Math.abs(r.width - box.width)).toBeLessThan(tol * 2);
  expect(Math.abs(r.height - box.height)).toBeLessThan(tol * 2);
}

// ---------- helpers ----------

describe('resample and simplify', () => {
  it('spaces points evenly along the path', () => {
    const pts = resample([[0, 0], [10, 0], [10, 10]], 5);
    expect(pts).toHaveLength(5);
    expect(pts[2][0]).toBeCloseTo(10);
    expect(pts[2][1]).toBeCloseTo(0);
    expect(pts[4]).toEqual([10, 10]);
  });

  it('keeps the corners and drops small wobbles', () => {
    const v = simplify(hand([[0, 0], [100, 0], [100, 100]], { jitter: 2 }), 6);
    expect(v).toHaveLength(3);
    expect(v[1][0]).toBeGreaterThan(95);
  });
});

// ---------- closed shapes ----------

describe('closed shapes', () => {
  it('a rough rectangle, overshooting where it closes', () => {
    const r = recogniseStroke(hand([[100, 100], [300, 104], [298, 220], [102, 218], [100, 100], [140, 101]], { jitter: 4 }));
    expectBox(r, 'rectangle', { x: 100, y: 100, width: 200, height: 120 });
    expect(r && 'angle' in r && r.angle).toBe(0);
  });

  it('a rectangle that stops a little short of its start', () => {
    const r = recogniseStroke(hand([[100, 100], [300, 100], [300, 220], [100, 220], [100, 130]], { jitter: 3, seed: 7 }));
    expectBox(r, 'rectangle', { x: 100, y: 100, width: 200, height: 120 });
  });

  it('a rectangle with rounded corners and started mid-side', () => {
    const corners: Point[] = [[200, 50], [380, 50], [395, 65], [395, 165], [380, 180], [20, 180], [5, 165], [5, 65], [20, 50], [200, 50]];
    expectBox(recogniseStroke(hand(corners, { jitter: 3, seed: 3 })), 'rectangle', { x: 5, y: 50, width: 390, height: 130 }, 10);
  });

  it('a nearly square rectangle becomes a square', () => {
    const r = recogniseStroke(hand([[0, 0], [150, 0], [150, 140], [0, 140], [0, 0]], { jitter: 2 }));
    expect(r?.kind).toBe('rectangle');
    if (r && 'width' in r) expect(r.width).toBeCloseTo(r.height);
  });

  it('a rectangle drawn at a slant keeps its slant', () => {
    const pts = turnAll(hand([[0, 0], [240, 0], [240, 120], [0, 120], [0, 0]], { jitter: 3, seed: 5 }), [120, 60], Math.PI / 6);
    const r = recogniseStroke(pts);
    expect(r?.kind).toBe('rectangle');
    if (r && 'angle' in r) {
      expect(deg(r.angle)).toBeCloseTo(30, -1);
      expect(r.width).toBeGreaterThan(220);
      expect(r.height).toBeLessThan(140);
    }
  });

  it('a slightly tilted rectangle straightens up', () => {
    const pts = turnAll(hand([[0, 0], [240, 0], [240, 120], [0, 120], [0, 0]], { jitter: 3 }), [120, 60], (4 * Math.PI) / 180);
    const r = recogniseStroke(pts);
    expect(r?.kind).toBe('rectangle');
    if (r && 'angle' in r) expect(r.angle).toBe(0);
  });

  it('an ellipse', () => {
    const pts = hand(arc(200, 150, 120, 60), { jitter: 4, step: 6 });
    expectBox(recogniseStroke(pts), 'ellipse', { x: 80, y: 90, width: 240, height: 120 });
  });

  it('a wobbly circle with an overshoot becomes a true circle', () => {
    const pts = hand(arc(0, 0, 80, 74, { sweep: Math.PI * 2.15 }), { jitter: 5, step: 6, seed: 9 });
    const r = recogniseStroke(pts);
    expect(r?.kind).toBe('ellipse');
    if (r && 'width' in r) {
      expect(r.width).toBeCloseTo(r.height);
      expect(r.width).toBeGreaterThan(140);
      expect(r.width).toBeLessThan(175);
    }
  });

  it('a circle drawn anticlockwise from any point', () => {
    const pts = hand(arc(50, 50, 60, 60, { from: 2, sweep: -Math.PI * 2 }), { jitter: 3, seed: 4 });
    expect(recogniseStroke(pts)?.kind).toBe('ellipse');
  });

  it('an ellipse drawn at a slant keeps its slant', () => {
    const pts = hand(arc(0, 0, 140, 60, { turn: Math.PI / 4 }), { jitter: 3 });
    const r = recogniseStroke(pts);
    expect(r?.kind).toBe('ellipse');
    if (r && 'angle' in r) {
      expect(Math.abs(deg(r.angle))).toBeCloseTo(45, -1);
      expect(Math.max(r.width, r.height)).toBeGreaterThan(260);
    }
  });

  it('a diamond', () => {
    const r = recogniseStroke(hand([[200, 100], [300, 180], [200, 260], [100, 180], [200, 100]], { jitter: 4 }));
    expectBox(r, 'diamond', { x: 100, y: 100, width: 200, height: 160 });
    expect(r && 'angle' in r && r.angle).toBe(0);
  });

  it('an upright triangle', () => {
    const r = recogniseStroke(hand([[200, 100], [300, 260], [100, 258], [200, 100]], { jitter: 4 }));
    expectBox(r, 'triangle', { x: 100, y: 100, width: 200, height: 160 });
    expect(r && 'angle' in r && r.angle).toBe(0);
  });

  it('an upside-down triangle turns half a turn', () => {
    const r = recogniseStroke(hand([[100, 100], [300, 100], [200, 260], [100, 100]], { jitter: 3 }));
    expect(r?.kind).toBe('triangle');
    if (r && 'angle' in r) {
      expect(Math.abs(r.angle)).toBeCloseTo(Math.PI);
      expect(r.width).toBeGreaterThan(185);
      expect(r.height).toBeGreaterThan(145);
    }
  });

  it('a triangle pointing right', () => {
    const r = recogniseStroke(hand([[100, 100], [260, 180], [100, 260], [100, 100]], { jitter: 3 }));
    expect(r?.kind).toBe('triangle');
    if (r && 'angle' in r) expect(deg(r.angle)).toBeCloseTo(90);
  });

  it('a right-angled triangle is still a triangle', () => {
    expect(recogniseStroke(hand([[100, 100], [100, 260], [280, 260], [100, 100]], { jitter: 3 }))?.kind).toBe('triangle');
  });

  it('is the same shape at any zoom', () => {
    const big = hand([[0, 0], [2000, 0], [2000, 1200], [0, 1200], [0, 0]], { jitter: 30, step: 40 });
    const small = big.map(([x, y]) => [x / 40, y / 40] as Point);
    expect(recogniseStroke(big)?.kind).toBe('rectangle');
    expect(recogniseStroke(small, { minSize: 10 })?.kind).toBe('rectangle');
  });
});

describe('triangleBox', () => {
  it('puts the apex at the top middle of an upright box', () => {
    const b = triangleBox([[50, 0], [100, 80], [0, 80]]);
    expect(b).toMatchObject({ cx: 50, cy: 40, w: 100, h: 80, angle: 0 });
  });
});

// ---------- lines and arrows ----------

describe('lines and arrows', () => {
  it('a shaky horizontal line', () => {
    const r = recogniseStroke(hand([[100, 100], [400, 106]], { jitter: 4 }));
    expect(r?.kind).toBe('line');
    if (r && 'start' in r) {
      expect(r.start[0]).toBeLessThan(105);
      expect(r.end[0]).toBeGreaterThan(395);
    }
  });

  it('a diagonal line', () => {
    expect(recogniseStroke(hand([[0, 0], [200, 150]], { jitter: 3 }))?.kind).toBe('line');
  });

  it('an arrow: shaft, one barb, back to the tip, the other barb', () => {
    const r = recogniseStroke(hand([[100, 200], [400, 200], [370, 180], [400, 200], [370, 222]], { jitter: 2 }));
    expect(r?.kind).toBe('arrow');
    if (r && 'start' in r) {
      expect(r.start[0]).toBeLessThan(110);
      expect(r.end[0]).toBeGreaterThan(390);
    }
  });

  it('an arrow with an open triangle head', () => {
    const r = recogniseStroke(hand([[100, 100], [100, 350], [80, 320], [122, 322]], { jitter: 2 }));
    expect(r?.kind).toBe('arrow');
    if (r && 'start' in r) expect(r.end[1]).toBeGreaterThan(340);
  });

  it('an arrow with a closed head', () => {
    expect(recogniseStroke(hand([[0, 0], [300, 0], [270, -22], [270, 22], [300, 0]], { jitter: 2 }))?.kind).toBe('arrow');
  });

  it('an arrow whose head was drawn first points at the head', () => {
    const r = recogniseStroke(hand([[370, 180], [400, 200], [370, 222], [400, 200], [100, 200]], { jitter: 2 }));
    expect(r?.kind).toBe('arrow');
    if (r && 'start' in r) {
      expect(r.start[0]).toBeLessThan(110);
      expect(r.end[0]).toBeGreaterThan(390);
    }
  });
});

// ---------- near misses: these stay ink ----------

describe('near misses stay ink', () => {
  const ink: [string, Point[]][] = [
    ['a dot', hand([[0, 0], [3, 2], [1, 4]], { jitter: 0.5, step: 1 })],
    ['a tiny square', hand([[0, 0], [6, 0], [6, 6], [0, 6], [0, 0]], { jitter: 0.3, step: 1 })],
    ['a “C”, open by a quarter', hand(arc(0, 0, 80, 80, { from: Math.PI / 4, sweep: Math.PI * 1.5 }), { jitter: 2 })],
    ['a “U”', hand([[0, 0], [0, 150], [120, 150], [120, 0]], { jitter: 2 })],
    ['an “L”', hand([[0, 0], [0, 200], [150, 200]], { jitter: 2 })],
    ['a tick', hand([[0, 60], [30, 100], [120, 0]], { jitter: 2 })],
    ['a “V” with even arms', hand([[0, 0], [60, 150], [120, 0]], { jitter: 2 })],
    ['a zigzag', hand([[0, 0], [40, 60], [80, 0], [120, 60], [160, 0], [200, 60]], { jitter: 2 })],
    ['a wave', Array.from({ length: 80 }, (_, i) => [i * 4, Math.sin(i / 6) * 30] as Point)],
    ['a spiral', Array.from({ length: 160 }, (_, i) => { const t = i / 12; return [Math.cos(t) * t * 10, Math.sin(t) * t * 10] as Point; })],
    ['a five-pointed star', hand(Array.from({ length: 6 }, (_, i) => { const t = -Math.PI / 2 + (i * 4 * Math.PI) / 5; return [Math.cos(t) * 100, Math.sin(t) * 100] as Point; }), { jitter: 2 })],
    ['a figure eight', Array.from({ length: 120 }, (_, i) => { const t = (i / 119) * Math.PI * 2; return [Math.sin(t) * 100, Math.sin(t) * Math.cos(t) * 80] as Point; })],
    ['a scribble', hand([[0, 0], [90, 20], [10, 50], [100, 80], [5, 110], [80, 120], [0, 0]], { jitter: 3 })],
    ['a line there and back', hand([[0, 0], [200, 10], [2, 4]], { jitter: 2 })],
    ['an “S”', [...arc(0, -50, 50, 50, { from: 0, sweep: -Math.PI * 1.5 }).reverse(), ...arc(0, 50, 50, 50, { from: -Math.PI / 2, sweep: Math.PI * 1.5 })]],
    ['a heart', hand([[0, 40], [-60, -10], [-40, -50], [0, -20], [40, -50], [60, -10], [0, 40]], { jitter: 2 })],
    ['a lopsided blob', hand([[0, 0], [160, 20], [200, 120], [60, 60], [20, 160], [0, 0]], { jitter: 3 })],
    ['a line with a hook (one barb)', hand([[0, 0], [300, 0], [270, -25]], { jitter: 2 })],
    ['a line with barbs on the same side', hand([[0, 0], [300, 0], [270, -25], [300, 0], [260, -10]], { jitter: 2 })],
    ['a curved line', arc(0, 0, 200, 200, { from: Math.PI, sweep: Math.PI / 2 })],
  ];
  it.each(ink)('%s', (_, pts) => {
    expect(recogniseStroke(pts)).toBeNull();
  });

  it('a stroke of one or two points', () => {
    expect(recogniseStroke([[0, 0]])).toBeNull();
    expect(recogniseStroke([[0, 0], [100, 0]])).toBeNull();
    expect(recogniseStroke([[5, 5], [5, 5], [5, 5]])).toBeNull();
  });
});

// ---------- many hands ----------

describe('across many hands', () => {
  const seeds = Array.from({ length: 60 }, (_, i) => i + 1);
  const nudge = (seed: number, by: number) => {
    const r = wobble(seed * 101);
    return () => r() * by;
  };
  const drawings: [string, (seed: number) => Point[]][] = [
    ['rectangle', (s) => { const d = nudge(s, 16); return hand([[d(), d()], [220 + d(), d()], [220 + d(), 130 + d()], [d(), 130 + d()], [d() + 5, d() + 10]], { jitter: 4, seed: s }); }],
    ['ellipse', (s) => hand(arc(0, 0, 110 + nudge(s, 20)(), 60, { sweep: Math.PI * 2 * (1 + nudge(s + 1, 0.1)()) }), { jitter: 5, step: 6, seed: s })],
    ['diamond', (s) => { const d = nudge(s, 14); return hand([[100 + d(), d()], [200 + d(), 80 + d()], [100 + d(), 160 + d()], [d(), 80 + d()], [100 + d(), d() + 5]], { jitter: 4, seed: s }); }],
    ['triangle', (s) => { const d = nudge(s, 16); return hand([[100 + d(), d()], [200 + d(), 160 + d()], [d(), 160 + d()], [100 + d(), d() + 6]], { jitter: 4, seed: s }); }],
    ['line', (s) => hand([[0, 0], [250, nudge(s, 200)()]], { jitter: 4, seed: s })],
    ['arrow', (s) => { const d = nudge(s, 8); return hand([[0, 0], [300, d()], [265 + d(), -25 + d()], [300, 0], [265 + d(), 25 + d()]], { jitter: 3, seed: s }); }],
  ];
  it.each(drawings)('every %s is recognised', (kind, draw) => {
    const misses = seeds.filter((s) => recogniseStroke(draw(s))?.kind !== kind);
    expect(misses).toEqual([]);
  });

  it('scribbles through six or eight random points stay ink', () => {
    let shapes = 0;
    for (const corners of [6, 8])
      for (const s of seeds) {
        const r = wobble(s * 31 + corners);
        const v = Array.from({ length: corners }, () => [r() * 300, r() * 300] as Point);
        if (recogniseStroke(hand([...v, v[0]], { jitter: 3, seed: s }))) shapes++;
      }
    expect(shapes).toBeLessThanOrEqual(3);
  });
});
