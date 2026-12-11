/**
 * Shape recognition: turns a rough freehand stroke into the shape it was meant to be (a rectangle,
 * ellipse or circle, diamond, triangle, straight line or arrow), or says it is none of them, so it
 * stays ink. Pure geometry with no DOM, so it runs in unit tests on sample strokes.
 *
 * How it decides:
 * - the stroke is resampled to evenly spaced points, so a slow corner counts as much as a fast side;
 * - an open stroke is a line when it is nearly straight, an arrow when it is a straight shaft with a
 *   two-barbed head at one end; anything else open stays ink;
 * - a stroke that comes back near its start is fitted with each closed shape, and the best fit wins
 *   when the stroke runs close to that outline all the way round and the outline is drawn all the
 *   way round (a "C" with a wide gap, a star or a figure eight fits nothing well enough).
 */
import type { Point } from '../types';

export type RecognisedKind = 'rectangle' | 'ellipse' | 'diamond' | 'triangle' | 'line' | 'arrow';

export type RecognisedShape =
  | { kind: 'rectangle' | 'ellipse' | 'diamond' | 'triangle'; x: number; y: number; width: number; height: number; angle: number }
  | { kind: 'line' | 'arrow'; start: Point; end: Point };

export interface RecogniseOptions {
  /** Strokes smaller than this (world units, across the diagonal) stay ink: a dot, a tick, a tap. */
  minSize?: number;
}

const SAMPLES = 96;
/** Below this mean distance from the outline (as a share of the shape's size) a closed stroke counts as that shape. */
const MAX_MEAN_ERROR = 0.065;
/** No part of the stroke may wander further than this from the outline. */
const MAX_POINT_ERROR = 0.16;
/** Share of the outline the stroke has to pass near. */
const MIN_COVERAGE = 0.86;
/** Rotations this close to upright (or a quarter turn) snap to it. */
const UPRIGHT_SNAP = (8 * Math.PI) / 180;
/** Sides this close to equal make a circle or a square. */
const EQUAL_SIDES = 0.1;

const dist = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const sub = (a: Point, b: Point): Point => [a[0] - b[0], a[1] - b[1]];
const cross = (a: Point, b: Point) => a[0] * b[1] - a[1] * b[0];
const dot = (a: Point, b: Point) => a[0] * b[0] + a[1] * b[1];

function pathLength(pts: Point[]) {
  let len = 0;
  for (let i = 1; i < pts.length; i++) len += dist(pts[i - 1], pts[i]);
  return len;
}

/** `n` points spaced evenly along the path. */
export function resample(pts: Point[], n: number): Point[] {
  const total = pathLength(pts);
  if (total === 0) return [pts[0]];
  const step = total / (n - 1);
  const out: Point[] = [pts[0]];
  let carried = 0;
  for (let i = 1; i < pts.length && out.length < n; i++) {
    let a = pts[i - 1];
    const b = pts[i];
    let seg = dist(a, b);
    while (carried + seg >= step && out.length < n) {
      const t = (step - carried) / seg;
      const p: Point = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
      out.push(p);
      a = p;
      seg = dist(a, b);
      carried = 0;
    }
    carried += seg;
  }
  while (out.length < n) out.push(pts[pts.length - 1]);
  // rounding can leave the last sample short of the end: the end is where the stroke stopped
  out[n - 1] = pts[pts.length - 1];
  return out;
}

function distToSegment(p: Point, a: Point, b: Point) {
  const ab = sub(b, a);
  const len2 = dot(ab, ab);
  const t = len2 ? Math.max(0, Math.min(1, dot(sub(p, a), ab) / len2)) : 0;
  return dist(p, [a[0] + ab[0] * t, a[1] + ab[1] * t]);
}

function distToOutline(p: Point, poly: Point[]) {
  let d = Infinity;
  for (let i = 0; i < poly.length; i++) d = Math.min(d, distToSegment(p, poly[i], poly[(i + 1) % poly.length]));
  return d;
}

/** Ramer–Douglas–Peucker: the corners of a polyline, dropping wobbles smaller than `eps`. */
export function simplify(pts: Point[], eps: number): Point[] {
  if (pts.length < 3) return pts;
  let worst = 0;
  let at = 0;
  for (let i = 1; i < pts.length - 1; i++) {
    const d = distToSegment(pts[i], pts[0], pts[pts.length - 1]);
    if (d > worst) {
      worst = d;
      at = i;
    }
  }
  if (worst <= eps) return [pts[0], pts[pts.length - 1]];
  return [...simplify(pts.slice(0, at + 1), eps).slice(0, -1), ...simplify(pts.slice(at), eps)];
}

function bounds(pts: Point[]) {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const [x, y] of pts) {
    minX = Math.min(minX, x);
    minY = Math.min(minY, y);
    maxX = Math.max(maxX, x);
    maxY = Math.max(maxY, y);
  }
  return { minX, minY, maxX, maxY };
}

/** Convex hull (monotone chain), counter-clockwise in y-up terms. */
function hull(points: Point[]): Point[] {
  const pts = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (pts.length < 3) return pts;
  const half = (list: Point[]) => {
    const out: Point[] = [];
    for (const p of list) {
      while (out.length >= 2 && cross(sub(out[out.length - 1], out[out.length - 2]), sub(p, out[out.length - 2])) <= 0) out.pop();
      out.push(p);
    }
    return out;
  };
  const lower = half(pts);
  const upper = half([...pts].reverse());
  return [...lower.slice(0, -1), ...upper.slice(0, -1)];
}

const rotateAbout = (p: Point, c: Point, a: number): Point => {
  const cos = Math.cos(a);
  const sin = Math.sin(a);
  const dx = p[0] - c[0];
  const dy = p[1] - c[1];
  return [c[0] + dx * cos - dy * sin, c[1] + dx * sin + dy * cos];
};

/** An angle in (-π, π], snapped to the nearest quarter turn when close to it. */
function tidyAngle(a: number, quarter = Math.PI / 2): number {
  let r = Math.atan2(Math.sin(a), Math.cos(a));
  const nearest = Math.round(r / quarter) * quarter;
  if (Math.abs(r - nearest) < UPRIGHT_SNAP) r = nearest;
  if (Math.abs(r) < 1e-9) r = 0;
  return r <= -Math.PI + 1e-9 ? Math.PI : r;
}

// ---------------------------------------------------------------------------------------------
// candidate closed shapes

interface Box {
  cx: number;
  cy: number;
  w: number;
  h: number;
  angle: number;
}

interface Candidate {
  kind: 'rectangle' | 'ellipse' | 'diamond' | 'triangle';
  box: Box;
  /** The outline, in world coordinates, as a closed polygon. */
  outline: Point[];
  /** Small preference for the simpler reading when two fit about as well. */
  bias: number;
}

function boxCorners({ cx, cy, w, h, angle }: Box, local: Point[]): Point[] {
  return local.map(([fx, fy]) => rotateAbout([cx + (fx - 0.5) * w, cy + (fy - 0.5) * h], [cx, cy], angle));
}

const RECT: Point[] = [[0, 0], [1, 0], [1, 1], [0, 1]];
const DIAMOND: Point[] = [[0.5, 0], [1, 0.5], [0.5, 1], [0, 0.5]];
const ELLIPSE: Point[] = Array.from({ length: 72 }, (_, i) => {
  const t = (i / 72) * Math.PI * 2;
  return [0.5 + Math.cos(t) / 2, 0.5 + Math.sin(t) / 2] as Point;
});

/** The box of `pts` in a frame turned by `angle`. */
function boxAt(pts: Point[], angle: number): Box {
  const local = pts.map((p) => rotateAbout(p, [0, 0], -angle));
  const b = bounds(local);
  const [cx, cy] = rotateAbout([(b.minX + b.maxX) / 2, (b.minY + b.maxY) / 2], [0, 0], angle);
  return { cx, cy, w: b.maxX - b.minX, h: b.maxY - b.minY, angle };
}

/** Angle of the smallest-area box around the hull (one of the hull's edge directions). */
function minAreaAngle(h: Point[]): number {
  let best = 0;
  let bestArea = Infinity;
  for (let i = 0; i < h.length; i++) {
    const e = sub(h[(i + 1) % h.length], h[i]);
    if (!e[0] && !e[1]) continue;
    const a = Math.atan2(e[1], e[0]);
    const b = boxAt(h, a);
    if (b.w * b.h < bestArea) {
      bestArea = b.w * b.h;
      best = a;
    }
  }
  return best;
}

/** Direction of the longest spread of the points (principal axis). */
function principalAngle(pts: Point[]) {
  const n = pts.length;
  const mx = pts.reduce((s, p) => s + p[0], 0) / n;
  const my = pts.reduce((s, p) => s + p[1], 0) / n;
  let sxx = 0;
  let syy = 0;
  let sxy = 0;
  for (const [x, y] of pts) {
    sxx += (x - mx) ** 2;
    syy += (y - my) ** 2;
    sxy += (x - mx) * (y - my);
  }
  const angle = 0.5 * Math.atan2(2 * sxy, sxx - syy);
  const tr = sxx + syy;
  const det = Math.sqrt(((sxx - syy) / 2) ** 2 + sxy ** 2);
  const ratio = tr / 2 - det > 0 ? (tr / 2 + det) / (tr / 2 - det) : Infinity;
  return { angle, elongation: Math.sqrt(ratio) };
}

/** The largest triangle with corners on the hull. */
function largestTriangle(h: Point[]): [Point, Point, Point] | null {
  if (h.length < 3) return null;
  let best: [Point, Point, Point] | null = null;
  let bestArea = 0;
  for (let i = 0; i < h.length; i++)
    for (let j = i + 1; j < h.length; j++)
      for (let k = j + 1; k < h.length; k++) {
        const area = Math.abs(cross(sub(h[j], h[i]), sub(h[k], h[i])));
        if (area > bestArea) {
          bestArea = area;
          best = [h[i], h[j], h[k]];
        }
      }
  return best;
}

/**
 * The board's triangle is isosceles: apex at the top middle of its box, base along the bottom, turned
 * by its angle. This picks the drawn corner that makes the most even apex and turns the box to match.
 */
export function triangleBox(tri: [Point, Point, Point]): Box {
  let best: Box | null = null;
  let bestScore = Infinity;
  for (let i = 0; i < 3; i++) {
    const apex = tri[i];
    const p = tri[(i + 1) % 3];
    const q = tri[(i + 2) % 3];
    const base = dist(p, q);
    if (!base) continue;
    const u: Point = [(q[0] - p[0]) / base, (q[1] - p[1]) / base];
    let n: Point = [-u[1], u[0]];
    const mid: Point = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
    let height = dot(sub(apex, mid), n);
    if (height < 0) {
      n = [-n[0], -n[1]];
      height = -height;
    }
    const skew = Math.abs(dot(sub(apex, mid), u)) / base;
    // apex up: the box's "up" (0, -1) turned by the angle points from the base to the apex
    const angle = tidyAngle(Math.atan2(n[0], -n[1]));
    // prefer the evenest apex, then one that stands upright
    const score = skew + (angle === 0 ? 0 : 0.04);
    if (score < bestScore) {
      bestScore = score;
      best = { cx: mid[0] + (n[0] * height) / 2, cy: mid[1] + (n[1] * height) / 2, w: base, h: height, angle };
    }
  }
  return best!;
}

function closedCandidates(pts: Point[]): Candidate[] {
  const h = hull(pts);
  const upright = boxAt(pts, 0);
  const out: Candidate[] = [
    { kind: 'rectangle', box: upright, outline: boxCorners(upright, RECT), bias: 1 },
    { kind: 'ellipse', box: upright, outline: boxCorners(upright, ELLIPSE), bias: 1 },
    { kind: 'diamond', box: upright, outline: boxCorners(upright, DIAMOND), bias: 1 },
  ];
  // a rectangle drawn at a slant (any edge direction will do: keep the turn within ±45°)
  const edge = minAreaAngle(h);
  const ra = tidyAngle(edge - Math.round(edge / (Math.PI / 2)) * (Math.PI / 2));
  if (Math.abs(Math.sin(2 * ra)) > Math.sin(2 * UPRIGHT_SNAP)) {
    const box = boxAt(pts, ra);
    out.push({ kind: 'rectangle', box, outline: boxCorners(box, RECT), bias: 1.15 });
  }
  // an ellipse drawn at a slant (a circle has no direction to turn to)
  const pa = principalAngle(pts);
  if (pa.elongation > 1.25 && Math.abs(Math.sin(2 * pa.angle)) > Math.sin(2 * UPRIGHT_SNAP)) {
    const box = boxAt(pts, pa.angle);
    out.push({ kind: 'ellipse', box, outline: boxCorners(box, ELLIPSE), bias: 1.15 });
  }
  const tri = largestTriangle(h);
  if (tri) {
    const box = triangleBox(tri);
    // judged against the triangle as drawn; the board's version is the even one in the same box
    out.push({ kind: 'triangle', box, outline: tri, bias: 1 });
  }
  return out;
}

/** Where along the outline (0 to 1, from its first corner) the point nearest to `p` lies. */
function outlinePosition(p: Point, poly: Point[], cum: number[], perimeter: number) {
  let best = Infinity;
  let at = 0;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const ab = sub(poly[(i + 1) % poly.length], a);
    const len2 = dot(ab, ab);
    const t = len2 ? Math.max(0, Math.min(1, dot(sub(p, a), ab) / len2)) : 0;
    const d = dist(p, [a[0] + ab[0] * t, a[1] + ab[1] * t]);
    if (d < best) {
      best = d;
      at = (cum[i] + t * Math.sqrt(len2)) / perimeter;
    }
  }
  return at;
}

/**
 * How the stroke travels round the outline: `turns` is how many times it goes round, `back` the share
 * of its travel that goes against its own direction. A shape is drawn round once (or twice, going
 * over it again) in one direction; a scribble along the same edges goes back and forth.
 */
function travel(pts: Point[], outline: Point[]) {
  const cum = [0];
  for (let i = 0; i < outline.length; i++) cum.push(cum[i] + dist(outline[i], outline[(i + 1) % outline.length]));
  const perimeter = cum[outline.length];
  if (!perimeter) return { turns: 0, back: 1 };
  const pos = pts.map((p) => outlinePosition(p, outline, cum, perimeter));
  let net = 0;
  let total = 0;
  const steps: number[] = [];
  for (let i = 1; i < pos.length; i++) {
    let d = pos[i] - pos[i - 1];
    d -= Math.round(d);
    steps.push(d);
    net += d;
    total += Math.abs(d);
  }
  const dir = Math.sign(net) || 1;
  const back = steps.reduce((sum, d) => sum + (Math.sign(d) === -dir ? Math.abs(d) : 0), 0);
  return { turns: Math.abs(net), back: total ? back / total : 1 };
}

/** How well the stroke follows an outline: mean and worst distance, and how much of the outline it passes. */
function fit(pts: Point[], outline: Point[], size: number) {
  let sum = 0;
  let worst = 0;
  for (const p of pts) {
    const d = distToOutline(p, outline);
    sum += d;
    worst = Math.max(worst, d);
  }
  const ring = resample([...outline, outline[0]], 60);
  const near = size * 0.12;
  let covered = 0;
  for (const q of ring) {
    let d = Infinity;
    for (const p of pts) d = Math.min(d, dist(p, q));
    if (d <= near) covered++;
  }
  return { mean: sum / pts.length / size, worst: worst / size, coverage: covered / ring.length };
}

// ---------------------------------------------------------------------------------------------
// open strokes

/** An angle in degrees between two directions. */
function angleBetween(a: Point, b: Point) {
  const la = Math.hypot(a[0], a[1]);
  const lb = Math.hypot(b[0], b[1]);
  if (!la || !lb) return 180;
  return (Math.acos(Math.max(-1, Math.min(1, dot(a, b) / (la * lb)))) * 180) / Math.PI;
}

/** Is `h` a barb at tip `b` of a shaft coming from `a`: short, and swept back from the tip? */
function isBarb(a: Point, b: Point, h: Point) {
  const shaft = dist(a, b);
  const len = dist(b, h);
  const ang = angleBetween(sub(a, b), sub(h, b));
  return len >= shaft * 0.06 && len <= shaft * 0.6 && ang >= 12 && ang <= 75;
}

/** Barbs on opposite sides of the shaft. */
const oppositeSides = (a: Point, b: Point, h1: Point, h2: Point) => Math.sign(cross(sub(b, a), sub(h1, a))) * Math.sign(cross(sub(b, a), sub(h2, a))) < 0;

/** A shaft then a head drawn at its end in the same stroke; returns [tail, tip]. */
function arrowFrom(v: Point[]): [Point, Point] | null {
  const [a, b] = v;
  if (v.length === 5) {
    // tail → tip → barb → back to the tip → other barb
    const [, , h1, back, h2] = v;
    if (dist(back, b) <= Math.max(dist(b, h1), dist(b, h2)) * 0.45 && isBarb(a, b, h1) && isBarb(a, b, h2) && oppositeSides(a, b, h1, h2)) return [a, b];
    // tail → tip → barb → other barb → back to the tip (a closed head)
    const [, , c1, c2, end] = v;
    if (dist(end, b) <= Math.max(dist(b, c1), dist(b, c2)) * 0.45 && isBarb(a, b, c1) && isBarb(a, b, c2) && oppositeSides(a, b, c1, c2)) return [a, b];
  }
  if (v.length === 4) {
    // tail → tip → barb → across to the other barb (an open triangle)
    const [, , h1, h2] = v;
    if (isBarb(a, b, h1) && isBarb(a, b, h2) && oppositeSides(a, b, h1, h2)) return [a, b];
  }
  return null;
}

function recogniseOpen(raw: Point[], pts: Point[], len: number, diag: number): RecognisedShape | null {
  const start = pts[0];
  const end = pts[pts.length - 1];
  const chord = dist(start, end);
  // a line: barely longer than the straight distance, and never far from it
  if (chord / len > 0.95) {
    let worst = 0;
    for (const p of pts) worst = Math.max(worst, distToSegment(p, start, end));
    if (worst <= chord * 0.06) return { kind: 'line', start, end };
  }
  // an arrow: a straight shaft and a head of two barbs, drawn from either end
  const v = simplify(pts, diag * 0.045);
  const found = arrowFrom(v) ?? arrowFrom([...v].reverse());
  return found ? { kind: 'arrow', ...arrowEnds(raw, found) } : null;
}

/** The drawn points furthest back and furthest forward along the shaft: the corners found are only samples. */
function arrowEnds(raw: Point[], [tail, tip]: [Point, Point]) {
  const len = dist(tail, tip);
  const u: Point = [(tip[0] - tail[0]) / len, (tip[1] - tail[1]) / len];
  let start = tail;
  let end = tip;
  for (const p of raw) {
    if (dot(sub(p, start), u) < 0 && dist(p, tail) < len * 0.1) start = p;
    if (dot(sub(p, end), u) > 0 && dist(p, tip) < len * 0.1) end = p;
  }
  return { start, end };
}

// ---------------------------------------------------------------------------------------------

/** The shape a freehand stroke (world points, in drawing order) was meant to be, or null to keep it as ink. */
export function recogniseStroke(raw: Point[], opts: RecogniseOptions = {}): RecognisedShape | null {
  const input = raw.filter((p, i) => i === 0 || p[0] !== raw[i - 1][0] || p[1] !== raw[i - 1][1]);
  if (input.length < 3) return null;
  const b = bounds(input);
  const diag = Math.hypot(b.maxX - b.minX, b.maxY - b.minY);
  if (diag < (opts.minSize ?? 12)) return null;
  // length without the pointer's jitter, which would make a shaky straight line look long
  const len = pathLength(simplify(input, diag * 0.015));
  const pts = resample(input, SAMPLES);
  const gap = dist(pts[0], pts[pts.length - 1]);
  // open: the ends are well apart
  if (gap > len * 0.2 || gap > diag * 0.5) return recogniseOpen(input, pts, len, diag);

  // closed: the best-fitting outline, if it fits well enough
  const w = b.maxX - b.minX;
  const h = b.maxY - b.minY;
  // a thin loop (there and back along a line) is a scribble, not a shape
  if (Math.min(w, h) < Math.max(w, h) * 0.12) return null;
  let best: { c: Candidate; score: number } | null = null;
  for (const c of closedCandidates(pts)) {
    const size = (c.box.w + c.box.h) / 2;
    if (!size || Math.min(c.box.w, c.box.h) < Math.max(c.box.w, c.box.h) * 0.12) continue;
    const f = fit(pts, c.outline, size);
    if (f.mean > MAX_MEAN_ERROR || f.worst > MAX_POINT_ERROR || f.coverage < MIN_COVERAGE) continue;
    const tr = travel(pts, c.outline);
    if (tr.turns < 0.8 || tr.turns > 2.3 || tr.back > 0.12) continue;
    const score = f.mean * c.bias;
    if (!best || score < best.score) best = { c, score };
  }
  if (!best) return null;
  const { kind, box } = best.c;
  let { w: bw, h: bh } = box;
  // nearly equal sides: a circle or a square
  if ((kind === 'ellipse' || kind === 'rectangle') && Math.abs(bw - bh) <= Math.max(bw, bh) * EQUAL_SIDES) bw = bh = (bw + bh) / 2;
  return { kind, x: box.cx - bw / 2, y: box.cy - bh / 2, width: bw, height: bh, angle: box.angle };
}
