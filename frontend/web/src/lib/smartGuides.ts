/**
 * Smart guides: the alignment and spacing hints shown while moving, resizing or drawing shapes, as
 * in presentation and design apps. The dragged box snaps when one of its edges or its centre comes
 * within a few screen pixels of another shape's, when its gaps to its neighbours would equal a gap
 * already on the board, or (resizing and drawing) when its width or height would match another
 * shape's. Everything works on axis-aligned bounds, so a rotated shape counts as its bounding box.
 *
 * All distances are in board units: callers turn the screen-pixel reach into board units by
 * dividing by the zoom, so the pull feels the same at any zoom.
 */
import type { XElement } from '../types';
import { isLinear } from './element';
import { boundsIntersect, getElementBounds, type Bounds } from './geometry';

export type Axis = 'x' | 'y';

/** A shape (or a whole group) other shapes can line up with. */
export interface GuideTarget {
  id: string;
  b: Bounds;
}

/** Edges or centres lining up: axis 'x' is a vertical line at x = `at`, running from `from` to `to` in y. */
export interface AlignGuide {
  kind: 'align';
  axis: Axis;
  at: number;
  from: number;
  to: number;
  /** where along the line the shapes touch it, for the small crosses */
  marks: number[];
}

/**
 * Gaps between shapes in a row (axis 'x') or a column (axis 'y'). Each span runs from `from` to
 * `to` along the axis, drawn at `at` across it. `equal` marks equal spacing; otherwise it is the
 * plain distance to the nearest neighbour.
 */
export interface GapGuide {
  kind: 'gap';
  axis: Axis;
  gap: number;
  equal: boolean;
  spans: { from: number; to: number; at: number }[];
}

/** The dragged box's width or height matching other shapes': the first box is the dragged one. */
export interface SizeGuide {
  kind: 'size';
  dim: 'width' | 'height';
  size: number;
  boxes: Bounds[];
}

export type Guide = AlignGuide | GapGuide | SizeGuide;

/** How far (screen px) a guide reaches out to pull the box: a finger is less precise than a mouse. */
export const SNAP_REACH: Record<string, number> = { mouse: 6, pen: 8, touch: 10 };
/** Plain distance labels are shown up to this far (screen px). */
export const DISTANCE_REACH = 480;

const lo = (b: Bounds, axis: Axis) => (axis === 'x' ? b.minX : b.minY);
const hi = (b: Bounds, axis: Axis) => (axis === 'x' ? b.maxX : b.maxY);
const mid = (b: Bounds, axis: Axis) => (lo(b, axis) + hi(b, axis)) / 2;
const size = (b: Bounds, axis: Axis) => hi(b, axis) - lo(b, axis);
const other = (axis: Axis): Axis => (axis === 'x' ? 'y' : 'x');
/** The box's lines across `axis`: start edge, centre, end edge. */
export const linesOf = (b: Bounds, axis: Axis) => [lo(b, axis), mid(b, axis), hi(b, axis)];

/** Whether two boxes share some of their extent across `axis` (sit in the same row for 'x'). */
export function overlapsAcross(a: Bounds, b: Bounds, axis: Axis): boolean {
  const o = other(axis);
  return lo(a, o) <= hi(b, o) && lo(b, o) <= hi(a, o);
}

export function shiftBounds(b: Bounds, dx: number, dy: number): Bounds {
  return { minX: b.minX + dx, minY: b.minY + dy, maxX: b.maxX + dx, maxY: b.maxY + dy };
}

/**
 * What the dragged shapes can line up with: every other shape, a group as one box (as presentation
 * apps do), frames included. Connectors are left out: they follow the shapes they join. A group
 * with some of its members being dragged offers its other members one by one instead.
 */
export function guideTargets(elements: XElement[], moving: Set<string>): GuideTarget[] {
  const outer = (e: XElement) => (e.groupIds.length ? e.groupIds[e.groupIds.length - 1] : null);
  const split = new Set(elements.filter((e) => moving.has(e.id)).map(outer).filter((g): g is string => !!g));
  const out: GuideTarget[] = [];
  const groups = new Map<string, Bounds>();
  for (const e of elements) {
    if (moving.has(e.id) || isLinear(e)) continue;
    const b = getElementBounds(e);
    if (!Number.isFinite(b.minX) || !Number.isFinite(b.minY)) continue;
    const g = outer(e);
    if (!g || split.has(g)) {
      out.push({ id: e.id, b });
      continue;
    }
    const u = groups.get(g);
    groups.set(g, u ? { minX: Math.min(u.minX, b.minX), minY: Math.min(u.minY, b.minY), maxX: Math.max(u.maxX, b.maxX), maxY: Math.max(u.maxY, b.maxY) } : b);
  }
  groups.forEach((b, id) => out.push({ id: `group:${id}`, b }));
  return out;
}

/** Only the targets near the view: off-screen shapes can't be seen lining up, and big boards stay fast. */
export function nearView(targets: GuideTarget[], view: Bounds): GuideTarget[] {
  const mx = (view.maxX - view.minX) / 2;
  const my = (view.maxY - view.minY) / 2;
  const area: Bounds = { minX: view.minX - mx, minY: view.minY - my, maxX: view.maxX + mx, maxY: view.maxY + my };
  return targets.filter((t) => boundsIntersect(area, t.b));
}

/** The best (smallest) correction, given the old best: alignment wins ties as it comes first. */
const better = (d: number, best: number | null, reach: number) => Math.abs(d) <= reach && (best === null || Math.abs(d) < Math.abs(best));

/**
 * Pairs of neighbours in a row (or column): each box with the nearest box after it that shares its
 * extent across the axis, and the gap between them.
 */
export function neighbourGaps(boxes: Bounds[], axis: Axis, eps = 0): { a: Bounds; b: Bounds; gap: number }[] {
  const sorted = [...boxes].sort((p, q) => lo(p, axis) - lo(q, axis));
  const out: { a: Bounds; b: Bounds; gap: number }[] = [];
  for (const a of sorted) {
    // sorted by start, so the first box past `a` in its row is the nearest
    const next = sorted.find((b) => b !== a && lo(b, axis) >= hi(a, axis) - eps && overlapsAcross(a, b, axis));
    if (next) out.push({ a, b: next, gap: Math.max(0, lo(next, axis) - hi(a, axis)) });
  }
  return out;
}

/** The nearest box before (side -1) or after (side 1) `box` along the axis, in the same row or column. */
function neighbour(box: Bounds, boxes: Bounds[], axis: Axis, side: -1 | 1, eps: number): Bounds | null {
  let best: Bounds | null = null;
  for (const t of boxes) {
    if (!overlapsAcross(box, t, axis)) continue;
    if (side < 0 ? hi(t, axis) > lo(box, axis) + eps : lo(t, axis) < hi(box, axis) - eps) continue;
    if (!best || (side < 0 ? hi(t, axis) > hi(best, axis) : lo(t, axis) < lo(best, axis))) best = t;
  }
  return best;
}

/**
 * Where equal spacing would put the box along the axis, as corrections to its position: centred
 * between its two neighbours, or one of the row's existing gaps away from a neighbour.
 */
export function spacingCandidates(box: Bounds, targets: Bounds[], axis: Axis, reach: number): number[] {
  const row = targets.filter((t) => overlapsAcross(box, t, axis));
  if (!row.length) return [];
  const before = neighbour(box, row, axis, -1, reach);
  const after = neighbour(box, row, axis, 1, reach);
  const out: number[] = [];
  if (before && after) {
    const room = lo(after, axis) - hi(before, axis) - size(box, axis);
    if (room >= 0) out.push(hi(before, axis) + room / 2 - lo(box, axis));
  }
  // the gaps already in the row, other than the one the box sits in
  const gaps = neighbourGaps(row, axis).filter((p) => p.gap > 0 && !(p.a === before && p.b === after));
  for (const { gap } of gaps) {
    if (before) out.push(hi(before, axis) + gap - lo(box, axis));
    if (after) out.push(lo(after, axis) - gap - hi(box, axis));
  }
  return out;
}

export interface SnapResult {
  dx: number;
  dy: number;
  snappedX: boolean;
  snappedY: boolean;
}

/**
 * Snaps a box being moved: the smallest correction on each axis that lines one of its edges or its
 * centre up with another box's, or evens out its spacing, within `reach`. A locked axis (Shift
 * keeping the drag straight) isn't moved.
 */
export function snapMove(box: Bounds, targets: Bounds[], reach: number, opts: { lockX?: boolean; lockY?: boolean; spacing?: boolean } = {}): SnapResult {
  const pick = (axis: Axis): number | null => {
    let best: number | null = null;
    const mine = linesOf(box, axis);
    for (const t of targets) {
      for (const l of linesOf(t, axis)) {
        for (const m of mine) if (better(l - m, best, reach)) best = l - m;
      }
    }
    if (opts.spacing !== false) for (const d of spacingCandidates(box, targets, axis, reach)) if (better(d, best, reach)) best = d;
    return best;
  };
  const x = opts.lockX ? null : pick('x');
  const y = opts.lockY ? null : pick('y');
  return { dx: x ?? 0, dy: y ?? 0, snappedX: x !== null, snappedY: y !== null };
}

/** Which edges of a box a resize or a drawing drags: -1 the start edge (left, top), 1 the end edge, 0 neither. */
export type ActiveEdges = { x: -1 | 0 | 1; y: -1 | 0 | 1 };

/**
 * Snaps the dragged edges of a box being resized or drawn: to other boxes' edges and centres, or so
 * that its width or height matches another box's. The corrections are for the dragged edges.
 */
export function snapResize(box: Bounds, active: ActiveEdges, targets: Bounds[], reach: number): SnapResult {
  const pick = (axis: Axis, side: -1 | 0 | 1): number | null => {
    if (!side) return null;
    const edge = side < 0 ? lo(box, axis) : hi(box, axis);
    let best: number | null = null;
    for (const t of targets) for (const l of linesOf(t, axis)) if (better(l - edge, best, reach)) best = l - edge;
    const s = size(box, axis);
    for (const t of targets) {
      const d = (size(t, axis) - s) * side;
      if (size(t, axis) > 0 && better(d, best, reach)) best = d;
    }
    return best;
  };
  const x = pick('x', active.x);
  const y = pick('y', active.y);
  return { dx: x ?? 0, dy: y ?? 0, snappedX: x !== null, snappedY: y !== null };
}

const near = (a: number, b: number, eps: number) => Math.abs(a - b) <= eps;

/**
 * The guides to draw for a box where it now is: lines where its edges or centre line up with
 * other boxes', equal spacing in its row and column, and optionally size matches and the plain
 * distance to its nearest neighbours. `eps` is how close counts as lined up (half a screen pixel).
 */
export function guidesFor(box: Bounds, targets: Bounds[], eps: number, opts: { sizes?: boolean; distances?: number } = {}): Guide[] {
  const out: Guide[] = [];
  for (const axis of ['x', 'y'] as Axis[]) {
    const o = other(axis);
    // alignment: one line per position, spanning every box that touches it
    const lines = new Map<number, AlignGuide>();
    for (const m of linesOf(box, axis)) {
      for (const t of targets) {
        if (!linesOf(t, axis).some((l) => near(l, m, eps))) continue;
        let g = [...lines.values()].find((x) => near(x.at, m, eps));
        if (!g) {
          g = { kind: 'align', axis, at: m, from: lo(box, o), to: hi(box, o), marks: [lo(box, o), hi(box, o)] };
          lines.set(m, g);
        }
        g.from = Math.min(g.from, lo(t, o));
        g.to = Math.max(g.to, hi(t, o));
        g.marks.push(lo(t, o), hi(t, o));
      }
    }
    out.push(...lines.values());

    // spacing: the box's gaps to its neighbours, and the row's gaps that match them
    const row = targets.filter((t) => overlapsAcross(box, t, axis));
    const before = neighbour(box, row, axis, -1, eps);
    const after = neighbour(box, row, axis, 1, eps);
    const span = (a: Bounds, b: Bounds) => ({
      from: hi(a, axis),
      to: lo(b, axis),
      at: (Math.max(lo(a, o), lo(b, o)) + Math.min(hi(a, o), hi(b, o))) / 2,
    });
    const mine = [before && { a: before, b: box, gap: lo(box, axis) - hi(before, axis) }, after && { a: box, b: after, gap: lo(after, axis) - hi(box, axis) }].filter(
      (p): p is { a: Bounds; b: Bounds; gap: number } => !!p && p.gap > eps,
    );
    const pairs = neighbourGaps([...row, box], axis, eps).filter((p) => p.a !== box && p.b !== box && p.gap > eps);
    const shown = new Set<number>();
    for (const g of mine) {
      if (shown.has(g.gap)) continue;
      const same = mine.filter((x) => near(x.gap, g.gap, eps));
      const others = pairs.filter((p) => near(p.gap, g.gap, eps));
      if (same.length + others.length < 2) continue;
      same.forEach((x) => shown.add(x.gap));
      out.push({ kind: 'gap', axis, gap: g.gap, equal: true, spans: [...same, ...others].map((p) => span(p.a, p.b)) });
    }
    // plain distances to the nearest neighbours not already measured by equal spacing
    if (opts.distances) {
      for (const g of mine) {
        if (shown.has(g.gap) || g.gap > opts.distances) continue;
        out.push({ kind: 'gap', axis, gap: g.gap, equal: false, spans: [span(g.a, g.b)] });
      }
    }

    // size: other boxes as wide (or tall) as this one
    if (opts.sizes) {
      const s = size(box, axis);
      const same = targets.filter((t) => near(size(t, axis), s, eps));
      if (s > eps && same.length) out.push({ kind: 'size', dim: axis === 'x' ? 'width' : 'height', size: s, boxes: [box, ...same.slice(0, 4)] });
    }
  }
  return out;
}

/** The view's area on the board, from the canvas size in screen px and the viewport. */
export function viewBounds(width: number, height: number, vp: { x: number; y: number; zoom: number }): Bounds {
  return { minX: -vp.x / vp.zoom, minY: -vp.y / vp.zoom, maxX: (width - vp.x) / vp.zoom, maxY: (height - vp.y) / vp.zoom };
}

/** A gap or size as a label: whole units, or one decimal under ten. */
export function formatGap(v: number): string {
  const r = Math.round(v * 10) / 10;
  return Math.abs(r) >= 10 || Number.isInteger(r) ? String(Math.round(r)) : r.toFixed(1);
}
