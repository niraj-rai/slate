import type { Binding, Point, Routing, XElement } from '../types';
import { absolutePoints, isLinear, isShape, mutate, normalizeLinear } from './element';

export interface Bounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

export const rotate = (p: Point, c: Point, a: number): Point => {
  if (!a) return p;
  const cos = Math.cos(a);
  const sin = Math.sin(a);
  const dx = p[0] - c[0];
  const dy = p[1] - c[1];
  return [c[0] + dx * cos - dy * sin, c[1] + dx * sin + dy * cos];
};

export const dist = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1]);

export function center(el: XElement): Point {
  if (isLinear(el) || el.type === 'freedraw') {
    const b = getElementBounds(el);
    return [(b.minX + b.maxX) / 2, (b.minY + b.maxY) / 2];
  }
  return [el.x + el.width / 2, el.y + el.height / 2];
}

/** Axis-aligned bounds, accounting for rotation. */
export function getElementBounds(el: XElement): Bounds {
  if (el.points && (isLinear(el) || el.type === 'freedraw')) {
    const pts = renderedPoints(el).map(([x, y]) => [el.x + x, el.y + y] as Point);
    const xs = pts.map((p) => p[0]);
    const ys = pts.map((p) => p[1]);
    return { minX: Math.min(...xs), minY: Math.min(...ys), maxX: Math.max(...xs), maxY: Math.max(...ys) };
  }
  const c: Point = [el.x + el.width / 2, el.y + el.height / 2];
  const corners: Point[] = [
    [el.x, el.y],
    [el.x + el.width, el.y],
    [el.x + el.width, el.y + el.height],
    [el.x, el.y + el.height],
  ].map((p) => rotate(p as Point, c, el.angle));
  const xs = corners.map((p) => p[0]);
  const ys = corners.map((p) => p[1]);
  return { minX: Math.min(...xs), minY: Math.min(...ys), maxX: Math.max(...xs), maxY: Math.max(...ys) };
}

export function getCommonBounds(els: XElement[]): Bounds | null {
  if (!els.length) return null;
  const bs = els.map(getElementBounds);
  return {
    minX: Math.min(...bs.map((b) => b.minX)),
    minY: Math.min(...bs.map((b) => b.minY)),
    maxX: Math.max(...bs.map((b) => b.maxX)),
    maxY: Math.max(...bs.map((b) => b.maxY)),
  };
}

export const boundsContain = (outer: Bounds, inner: Bounds) =>
  inner.minX >= outer.minX && inner.minY >= outer.minY && inner.maxX <= outer.maxX && inner.maxY <= outer.maxY;

export const boundsIntersect = (a: Bounds, b: Bounds) =>
  a.minX <= b.maxX && a.maxX >= b.minX && a.minY <= b.maxY && a.maxY >= b.minY;

/** Computes the actual polyline points (relative) used for drawing, applying elbow routing. */
export function renderedPoints(el: XElement): Point[] {
  const pts = el.points ?? [[0, 0]];
  if (el.type !== 'arrow' && el.type !== 'line') return pts;
  if (el.routing !== 'elbow' || pts.length < 2) return pts;
  return elbowRoute(pts);
}

export function elbowRoute(pts: Point[]): Point[] {
  const out: Point[] = [pts[0]];
  for (let i = 1; i < pts.length; i++) {
    const a = out[out.length - 1];
    const b = pts[i];
    if (a[0] !== b[0] && a[1] !== b[1]) {
      const horizontal = Math.abs(b[0] - a[0]) >= Math.abs(b[1] - a[1]);
      if (horizontal) {
        const mx = (a[0] + b[0]) / 2;
        out.push([mx, a[1]], [mx, b[1]]);
      } else {
        const my = (a[1] + b[1]) / 2;
        out.push([a[0], my], [b[0], my]);
      }
    }
    out.push(b);
  }
  return out;
}

function distToSegment(p: Point, a: Point, b: Point) {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const len2 = dx * dx + dy * dy;
  let t = len2 ? ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / len2 : 0;
  t = Math.max(0, Math.min(1, t));
  return dist(p, [a[0] + t * dx, a[1] + t * dy]);
}

export function distToPolyline(p: Point, pts: Point[]) {
  if (pts.length === 1) return dist(p, pts[0]);
  let d = Infinity;
  for (let i = 1; i < pts.length; i++) d = Math.min(d, distToSegment(p, pts[i - 1], pts[i]));
  return d;
}

/** Hit test in world coordinates. */
export function hitTest(el: XElement, p: Point, tolerance: number): boolean {
  if (isLinear(el) || el.type === 'freedraw') {
    const pts = renderedPoints(el).map(([x, y]) => [el.x + x, el.y + y] as Point);
    if (distToPolyline(p, pts) <= tolerance + el.strokeWidth) return true;
    if (isLinear(el) && el.text) {
      const mid = polylineMidpoint(pts);
      if (dist(p, mid) < Math.max(20, el.fontSize)) return true;
    }
    return false;
  }
  const c: Point = [el.x + el.width / 2, el.y + el.height / 2];
  const [lx, ly] = rotate(p, c, -el.angle);
  const x = lx - el.x;
  const y = ly - el.y;
  const w = el.width;
  const h = el.height;
  const t = tolerance;
  if (el.type === 'frame') {
    // name label or border only, so that clicks inside reach the children
    if (x >= 0 && x <= Math.max(120, w * 0.5) && y >= -24 && y <= 0) return true;
    const inOuter = x >= -t && x <= w + t && y >= -t && y <= h + t;
    const inInner = x >= t && x <= w - t && y >= t && y <= h - t;
    return inOuter && !inInner;
  }
  if (el.type === 'ellipse') {
    const rx = w / 2 + t;
    const ry = h / 2 + t;
    const dx = x - w / 2;
    const dy = y - h / 2;
    return (dx * dx) / (rx * rx) + (dy * dy) / (ry * ry) <= 1;
  }
  if (el.type === 'diamond') {
    const dx = Math.abs(x - w / 2);
    const dy = Math.abs(y - h / 2);
    return dx / (w / 2 + t) + dy / (h / 2 + t) <= 1;
  }
  if (el.type === 'triangle') {
    const tri: Point[] = [[w / 2, 0], [w, h], [0, h]];
    return insideTriangle([x, y], tri) || distToPolyline([x, y], [...tri, tri[0]]) <= t;
  }
  return x >= -t && x <= w + t && y >= -t && y <= h + t;
}

function insideTriangle(p: Point, [a, b, c]: Point[]) {
  const side = (u: Point, v: Point) => (v[0] - u[0]) * (p[1] - u[1]) - (v[1] - u[1]) * (p[0] - u[0]);
  const s1 = side(a, b);
  const s2 = side(b, c);
  const s3 = side(c, a);
  return (s1 >= 0 && s2 >= 0 && s3 >= 0) || (s1 <= 0 && s2 <= 0 && s3 <= 0);
}

/** How far along `dir` (times its length) a ray from the origin meets a polygon around the origin. */
function rayToPolygon(dir: Point, poly: Point[]): number {
  let best = Infinity;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    const e: Point = [b[0] - a[0], b[1] - a[1]];
    const den = dir[0] * e[1] - dir[1] * e[0];
    if (!den) continue;
    const t = (a[0] * e[1] - a[1] * e[0]) / den;
    const u = (a[0] * dir[1] - a[1] * dir[0]) / den;
    if (t > 0 && u >= -1e-9 && u <= 1 + 1e-9) best = Math.min(best, t);
  }
  return Number.isFinite(best) ? best : 1;
}

export function polylineLength(pts: Point[]): number {
  let total = 0;
  for (let i = 1; i < pts.length; i++) total += dist(pts[i - 1], pts[i]);
  return total;
}

/** Size of the backdrop drawn behind an arrow's label (an estimate that doesn't need the DOM). */
export function arrowLabelSize(text: string, fontSize: number, lineHeight = 1.25): { width: number; height: number } {
  const lines = text.split('\n');
  const longest = Math.max(...lines.map((l) => l.length));
  return { width: longest * fontSize * 0.55 + 12, height: lines.length * fontSize * lineHeight + 4 };
}

export function polylineMidpoint(pts: Point[]): Point {
  if (pts.length === 1) return pts[0];
  let total = 0;
  const lens: number[] = [];
  for (let i = 1; i < pts.length; i++) {
    const l = dist(pts[i - 1], pts[i]);
    lens.push(l);
    total += l;
  }
  let half = total / 2;
  for (let i = 0; i < lens.length; i++) {
    if (half <= lens[i]) {
      const t = lens[i] ? half / lens[i] : 0;
      const a = pts[i];
      const b = pts[i + 1];
      return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    }
    half -= lens[i];
  }
  return pts[pts.length - 1];
}

const BIND_GAP = 6;

/** Point on the outline of `el` along the ray from its centre towards `toward`. */
export function boundaryPoint(el: XElement, toward: Point, routing: Routing = 'straight'): Point {
  const c: Point = [el.x + el.width / 2, el.y + el.height / 2];
  const local = rotate(toward, c, -el.angle);
  let dx = local[0] - c[0];
  let dy = local[1] - c[1];
  const hw = el.width / 2;
  const hh = el.height / 2;
  if (routing === 'elbow') {
    // attach to the midpoint of the side facing the other point
    const horizontal = Math.abs(dx) / (hw || 1) >= Math.abs(dy) / (hh || 1);
    const p: Point = horizontal
      ? [c[0] + Math.sign(dx || 1) * (hw + BIND_GAP), c[1]]
      : [c[0], c[1] + Math.sign(dy || 1) * (hh + BIND_GAP)];
    return rotate(p, c, el.angle);
  }
  if (dx === 0 && dy === 0) dx = 1;
  let t: number;
  if (el.type === 'ellipse') t = 1 / Math.sqrt((dx / hw) ** 2 + (dy / hh) ** 2);
  else if (el.type === 'diamond') t = 1 / (Math.abs(dx) / hw + Math.abs(dy) / hh);
  else if (el.type === 'triangle') t = rayToPolygon([dx, dy], [[0, -hh], [hw, hh], [-hw, hh]]);
  else t = Math.min(hw / Math.abs(dx || 1e-9), hh / Math.abs(dy || 1e-9));
  const len = Math.hypot(dx, dy);
  const p: Point = [c[0] + dx * t + (dx / len) * BIND_GAP, c[1] + dy * t + (dy / len) * BIND_GAP];
  return rotate(p, c, el.angle);
}

// ---------------------------------------------------------------------------------------------
// connection points

/** The connection points offered on every shape: top, right, bottom and left middles. */
export const ANCHORS: Point[] = [
  [0.5, 0],
  [1, 0.5],
  [0.5, 1],
  [0, 0.5],
];
const SIDE_NORMALS: Point[] = [
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0],
];

/** The point of `el`'s box at the given fractions, in world coordinates (rotation applied). */
export function anchorTarget(el: XElement, a: Point): Point {
  const c: Point = [el.x + el.width / 2, el.y + el.height / 2];
  return rotate([el.x + el.width * a[0], el.y + el.height * a[1]], c, el.angle);
}

/** Where an arrow attached at `a` ends: on the shape's outline, just outside it. */
export function anchorPoint(el: XElement, a: Point): Point {
  return boundaryPoint(el, anchorTarget(el, a), 'straight');
}

/** Outward direction of the side an anchor sits on (world coordinates). */
export function anchorDirection(el: XElement, a: Point): Point {
  const d = [a[1], 1 - a[0], 1 - a[1], a[0]]; // distance to top, right, bottom, left
  const n = SIDE_NORMALS[d.indexOf(Math.min(...d))];
  return rotate(n, [0, 0], el.angle);
}

/** The connection point of `el` within `radius` of `p`, if any. */
export function nearestAnchor(el: XElement, p: Point, radius: number): Point | null {
  let best: Point | null = null;
  let bestD = radius;
  for (const a of ANCHORS) {
    const d = dist(anchorTarget(el, a), p);
    if (d <= bestD) {
      best = a;
      bestD = d;
    }
  }
  return best;
}

/** Binding for an arrow end dropped at `p` on `target`: fixed when near a connection point. */
export function bindingAt(target: XElement, p: Point, zoom: number): Binding {
  const anchor = nearestAnchor(target, p, 16 / zoom);
  return anchor ? { elementId: target.id, anchor } : { elementId: target.id };
}

// ---------------------------------------------------------------------------------------------
// orthogonal (elbow) routing

const STUB = 24; // how far a connector runs straight out of a shape before turning

type End = { p: Point; dir: Point | null; box?: Bounds };

/** Where a bound end attaches and which way it leaves the shape. */
function resolveEnd(shape: XElement, binding: Binding, toward: Point, routing: Routing): End {
  const box = getElementBounds(shape);
  if (binding.anchor) return { p: anchorPoint(shape, binding.anchor), dir: anchorDirection(shape, binding.anchor), box };
  if (routing !== 'elbow') return { p: boundaryPoint(shape, toward, routing), dir: null, box };
  // floating elbow end: the middle of the side facing the other end
  const c = center(shape);
  const local = rotate(toward, c, -shape.angle);
  const dx = (local[0] - c[0]) / (shape.width / 2 || 1);
  const dy = (local[1] - c[1]) / (shape.height / 2 || 1);
  const a: Point = Math.abs(dx) >= Math.abs(dy) ? [dx >= 0 ? 1 : 0, 0.5] : [0.5, dy >= 0 ? 1 : 0];
  return { p: anchorPoint(shape, a), dir: anchorDirection(shape, a), box };
}

const axisDir = (from: Point, to: Point): Point => {
  const dx = to[0] - from[0];
  const dy = to[1] - from[1];
  return Math.abs(dx) >= Math.abs(dy) ? [Math.sign(dx) || 1, 0] : [0, Math.sign(dy) || 1];
};

/** Axis-aligned segment a→b passes through the inside of box b (edges don't count). */
function crosses(a: Point, b: Point, box: Bounds): boolean {
  const e = 0.5;
  const minX = Math.min(a[0], b[0]);
  const maxX = Math.max(a[0], b[0]);
  const minY = Math.min(a[1], b[1]);
  const maxY = Math.max(a[1], b[1]);
  return maxX > box.minX + e && minX < box.maxX - e && maxY > box.minY + e && minY < box.maxY - e;
}

function simplify(pts: Point[]): Point[] {
  const out: Point[] = [];
  for (const p of pts) {
    const last = out[out.length - 1];
    if (last && Math.abs(last[0] - p[0]) < 0.01 && Math.abs(last[1] - p[1]) < 0.01) continue;
    if (out.length >= 2) {
      const a = out[out.length - 2];
      const b = out[out.length - 1];
      if ((Math.abs(a[0] - b[0]) < 0.01 && Math.abs(b[0] - p[0]) < 0.01) || (Math.abs(a[1] - b[1]) < 0.01 && Math.abs(b[1] - p[1]) < 0.01)) {
        out[out.length - 1] = p;
        continue;
      }
    }
    out.push(p);
  }
  return out;
}

/**
 * Orthogonal route from `start` to `end`. Each end leaves along its direction (out of the side it is
 * attached to) for a short stub, then the shortest of a few candidate routes that doesn't cut through
 * either shape and doesn't double back is used.
 */
export function routeElbow(start: End, end: End): Point[] {
  const ds = start.dir ?? axisDir(start.p, end.p);
  const de = end.dir ?? axisDir(end.p, start.p);
  const s1: Point = [start.p[0] + ds[0] * STUB, start.p[1] + ds[1] * STUB];
  const e1: Point = [end.p[0] + de[0] * STUB, end.p[1] + de[1] * STUB];
  const boxes = [start.box, end.box].filter((b): b is Bounds => !!b);
  const all = boxes.length ? boxes : [{ minX: Math.min(s1[0], e1[0]), minY: Math.min(s1[1], e1[1]), maxX: Math.max(s1[0], e1[0]), maxY: Math.max(s1[1], e1[1]) }];
  const outer = {
    minX: Math.min(...all.map((b) => b.minX), s1[0], e1[0]) - STUB,
    maxX: Math.max(...all.map((b) => b.maxX), s1[0], e1[0]) + STUB,
    minY: Math.min(...all.map((b) => b.minY), s1[1], e1[1]) - STUB,
    maxY: Math.max(...all.map((b) => b.maxY), s1[1], e1[1]) + STUB,
  };
  // channel between the two shapes, when there is a gap
  const midX = start.box && end.box && (start.box.maxX < end.box.minX || end.box.maxX < start.box.minX)
    ? (start.box.maxX < end.box.minX ? (start.box.maxX + end.box.minX) / 2 : (end.box.maxX + start.box.minX) / 2)
    : (s1[0] + e1[0]) / 2;
  const midY = start.box && end.box && (start.box.maxY < end.box.minY || end.box.maxY < start.box.minY)
    ? (start.box.maxY < end.box.minY ? (start.box.maxY + end.box.minY) / 2 : (end.box.maxY + start.box.minY) / 2)
    : (s1[1] + e1[1]) / 2;
  const middles: Point[][] = [
    [[e1[0], s1[1]]],
    [[s1[0], e1[1]]],
    ...[midX, outer.minX, outer.maxX].map((x): Point[] => [[x, s1[1]], [x, e1[1]]]),
    ...[midY, outer.minY, outer.maxY].map((y): Point[] => [[s1[0], y], [e1[0], y]]),
  ];
  let best: Point[] = [start.p, s1, e1, end.p];
  let bestScore = Infinity;
  for (const mid of middles) {
    const path = simplify([start.p, s1, ...mid, e1, end.p]);
    let score = 0;
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1];
      const b = path[i];
      score += Math.abs(b[0] - a[0]) + Math.abs(b[1] - a[1]);
      // the first and last segments start/end on the shapes themselves
      for (const box of boxes) if (i > 1 && i < path.length - 1 && crosses(a, b, box)) score += 1e5;
      if (i >= 2) {
        const p = path[i - 2];
        const d1 = axisDir(p, a);
        const d2 = axisDir(a, b);
        if (d1[0] === -d2[0] && d1[1] === -d2[1]) score += 1e4; // doubling back
        score += 30; // each bend
      }
    }
    // leaving / entering against the side's direction
    if (path.length > 1) {
      const first = axisDir(path[0], path[1]);
      const last = axisDir(path[path.length - 1], path[path.length - 2]);
      if (first[0] !== ds[0] || first[1] !== ds[1]) score += 5e3;
      if (last[0] !== de[0] || last[1] !== de[1]) score += 5e3;
    }
    if (score < bestScore) {
      bestScore = score;
      best = path;
    }
  }
  return best;
}

/** Recomputes endpoints (and elbow routes) of arrows bound to any of the elements. Returns updated element list. */
export function updateBoundArrows(elements: XElement[], changedIds?: Set<string>): XElement[] {
  const byId = new Map(elements.map((e) => [e.id, e]));
  let changed = false;
  const next = elements.map((el) => {
    if (!isLinear(el)) return el;
    const routing = el.routing ?? 'straight';
    if (!el.startBinding && !el.endBinding && routing !== 'elbow') return el;
    const s = el.startBinding ? byId.get(el.startBinding.elementId) : undefined;
    const e = el.endBinding ? byId.get(el.endBinding.elementId) : undefined;
    if (changedIds && !(s && changedIds.has(s.id)) && !(e && changedIds.has(e.id)) && !changedIds.has(el.id)) return el;
    const pts = absolutePoints(el);
    if (pts.length < 2) return el;
    // a fixed connection point pins its end; floating ends aim at the other end
    const pinned = (shape: XElement | undefined, b: Binding | null | undefined) => (shape && b?.anchor ? anchorPoint(shape, b.anchor) : null);
    const startPin = pinned(s, el.startBinding);
    const endPin = pinned(e, el.endBinding);
    if (routing === 'elbow') {
      const endRef = endPin ?? (e ? center(e) : pts[pts.length - 1]);
      const startRef = startPin ?? (s ? center(s) : pts[0]);
      const start: End = s ? resolveEnd(s, el.startBinding!, endRef, routing) : { p: pts[0], dir: null };
      const end: End = e ? resolveEnd(e, el.endBinding!, startRef, routing) : { p: pts[pts.length - 1], dir: null };
      changed = true;
      return mutate(el, normalizeLinear(el, routeElbow(start, end)));
    }
    const startRef: Point = pts.length > 2 ? pts[1] : endPin ?? (e ? center(e) : pts[pts.length - 1]);
    const endRef: Point = pts.length > 2 ? pts[pts.length - 2] : startPin ?? (s ? center(s) : pts[0]);
    if (s) pts[0] = startPin ?? boundaryPoint(s, startRef, routing);
    if (e) pts[pts.length - 1] = endPin ?? boundaryPoint(e, endRef, routing);
    changed = true;
    return mutate(el, normalizeLinear(el, pts));
  });
  return changed ? next : elements;
}

/** Topmost bindable shape under point (excluding ids). */
export function findBindTarget(elements: XElement[], p: Point, zoom: number, exclude: Set<string>): XElement | null {
  for (let i = elements.length - 1; i >= 0; i--) {
    const el = elements[i];
    if (exclude.has(el.id) || el.locked) continue;
    if (!(isShape(el) || el.type === 'sticky' || el.type === 'icon' || el.type === 'image' || el.type === 'text')) continue;
    if (hitTest(el, p, 10 / zoom)) return el;
  }
  return null;
}

export function snap(v: number, grid: number) {
  return Math.round(v / grid) * grid;
}
