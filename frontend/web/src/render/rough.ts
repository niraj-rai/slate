import rough from 'roughjs';
import type { Options } from 'roughjs/bin/core';
import type { Point, XElement } from '../types';
import { renderedPoints } from '../lib/geometry';

/**
 * Shape geometry is drawn in one of two looks:
 *  - sketch (roughness > 0): hand-drawn strokes from rough.js
 *  - clean  (roughness = 0): exact, smooth SVG paths (true curves, rounded elbows)
 */
const gen = rough.generator();
let CANVAS_BG = '#ffffff';

export interface PathInfo {
  d: string;
  stroke: string;
  strokeWidth: number;
  fill?: string;
  /** Arrowheads etc. are always drawn solid, even on dashed lines. */
  noDash?: boolean;
}

const cache = new Map<string, { key: string; paths: PathInfo[] }>();

const fmt = (n: number) => Math.round(n * 100) / 100;
const P = (p: Point) => `${fmt(p[0])} ${fmt(p[1])}`;

function hasFill(el: XElement) {
  return el.fillStyle !== 'none' && el.backgroundColor !== 'transparent';
}

function options(el: XElement, filled = true): Options {
  return {
    seed: el.seed || 1,
    // 0.5 = "architect": straight lines with the double-stroke hand-drawn feel
    roughness: el.roughness <= 0.5 ? 0 : el.roughness,
    bowing: el.roughness <= 0.5 ? 0 : 1,
    stroke: el.strokeColor,
    strokeWidth: el.strokeWidth,
    fill: filled && hasFill(el) ? el.backgroundColor : undefined,
    fillStyle: el.fillStyle === 'solid' ? 'solid' : el.fillStyle === 'cross-hatch' ? 'cross-hatch' : 'hachure',
    hachureGap: 4 + el.strokeWidth * 2,
    fillWeight: el.strokeWidth / 2,
    disableMultiStroke: el.strokeStyle !== 'solid',
    preserveVertices: el.roughness < 1,
    curveFitting: 0.98,
  };
}

/* ---------- exact geometry ---------- */

function roundedRectPath(w: number, h: number, r: number) {
  if (r <= 0) return `M 0 0 H ${fmt(w)} V ${fmt(h)} H 0 Z`;
  return `M ${fmt(r)} 0 H ${fmt(w - r)} A ${fmt(r)} ${fmt(r)} 0 0 1 ${fmt(w)} ${fmt(r)} V ${fmt(h - r)} A ${fmt(r)} ${fmt(r)} 0 0 1 ${fmt(w - r)} ${fmt(h)} H ${fmt(r)} A ${fmt(r)} ${fmt(r)} 0 0 1 0 ${fmt(h - r)} V ${fmt(r)} A ${fmt(r)} ${fmt(r)} 0 0 1 ${fmt(r)} 0 Z`;
}
const ellipsePath = (w: number, h: number) =>
  `M 0 ${fmt(h / 2)} A ${fmt(w / 2)} ${fmt(h / 2)} 0 1 0 ${fmt(w)} ${fmt(h / 2)} A ${fmt(w / 2)} ${fmt(h / 2)} 0 1 0 0 ${fmt(h / 2)} Z`;
const polygonPath = (pts: Point[]) => `M ${pts.map(P).join(' L ')} Z`;
const polylinePath = (pts: Point[]) => `M ${pts.map(P).join(' L ')}`;

/** Polyline with rounded corners (used for clean elbow connectors). */
function roundedPolylinePath(pts: Point[], radius: number) {
  if (pts.length < 3) return polylinePath(pts);
  let d = `M ${P(pts[0])}`;
  for (let i = 1; i < pts.length - 1; i++) {
    const [a, b, c] = [pts[i - 1], pts[i], pts[i + 1]];
    const l1 = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const l2 = Math.hypot(c[0] - b[0], c[1] - b[1]);
    const r = Math.min(radius, l1 / 2, l2 / 2);
    if (r < 0.5) {
      d += ` L ${P(b)}`;
      continue;
    }
    const p1: Point = [b[0] + ((a[0] - b[0]) / l1) * r, b[1] + ((a[1] - b[1]) / l1) * r];
    const p2: Point = [b[0] + ((c[0] - b[0]) / l2) * r, b[1] + ((c[1] - b[1]) / l2) * r];
    d += ` L ${P(p1)} Q ${P(b)} ${P(p2)}`;
  }
  return `${d} L ${P(pts[pts.length - 1])}`;
}

/** Smooth curve through all points (Catmull-Rom converted to cubic Béziers). */
function smoothCurvePath(pts: Point[]) {
  if (pts.length < 3) return polylinePath(pts);
  let d = `M ${P(pts[0])}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] ?? pts[i];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[i + 2] ?? p2;
    const c1: Point = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2: Point = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += ` C ${P(c1)} ${P(c2)} ${P(p2)}`;
  }
  return d;
}

/* ---------- arrowheads (shared geometry) ---------- */

type HeadPrim = { pts: Point[]; closed: boolean; fill: 'stroke' | 'canvas' | 'none' } | { circle: Point; r: number };

function headGeometry(kind: string, tip: Point, from: Point, size: number): HeadPrim[] {
  const ang = Math.atan2(tip[1] - from[1], tip[0] - from[0]);
  const at = (a: number, len: number): Point => [tip[0] - len * Math.cos(ang + a), tip[1] - len * Math.sin(ang + a)];
  const back = (len: number): Point => [tip[0] - len * Math.cos(ang), tip[1] - len * Math.sin(ang)];
  switch (kind) {
    case 'arrow':
      return [{ pts: [at(0.45, size), tip, at(-0.45, size)], closed: false, fill: 'none' }];
    case 'triangle':
      return [{ pts: [at(0.42, size), tip, at(-0.42, size)], closed: true, fill: 'stroke' }];
    case 'triangle-outline':
      return [{ pts: [at(0.45, size * 1.2), tip, at(-0.45, size * 1.2)], closed: true, fill: 'canvas' }];
    case 'diamond':
    case 'diamond-outline': {
      const s = size * 1.1;
      return [{ pts: [tip, at(0.5, s * 0.75), back(s * 1.4), at(-0.5, s * 0.75)], closed: true, fill: kind === 'diamond' ? 'stroke' : 'canvas' }];
    }
    case 'dot':
      return [{ circle: back(size / 3), r: size / 3 }];
    case 'bar':
      return [{ pts: [at(Math.PI / 2, size / 2), at(-Math.PI / 2, size / 2)], closed: false, fill: 'none' }];
    case 'crowfoot': {
      const base = back(size);
      const perp = ang + Math.PI / 2;
      const spread = size / 1.6;
      const l: Point = [tip[0] + spread * Math.cos(perp), tip[1] + spread * Math.sin(perp)];
      const r: Point = [tip[0] - spread * Math.cos(perp), tip[1] - spread * Math.sin(perp)];
      return [
        { pts: [l, base, r], closed: false, fill: 'none' },
        { pts: [base, tip], closed: false, fill: 'none' },
      ];
    }
    default:
      return [];
  }
}

// With clamped Catmull-Rom ends the curve leaves/arrives along the end chords, so neighbours give the direction.
function headsFor(el: XElement, pts: Point[]): HeadPrim[] {
  const size = Math.max(10, el.strokeWidth * 5);
  const out: HeadPrim[] = [];
  const n = pts.length;
  if (el.endArrowhead && el.endArrowhead !== 'none') out.push(...headGeometry(el.endArrowhead, pts[n - 1], pts[n - 2], size));
  if (el.startArrowhead && el.startArrowhead !== 'none') out.push(...headGeometry(el.startArrowhead, pts[0], pts[1], size));
  return out;
}

/* ---------- clean renderer ---------- */

function cleanOutline(el: XElement): string[] {
  const w = el.width;
  const h = el.height;
  switch (el.type) {
    case 'rectangle':
      return [roundedRectPath(w, h, el.roundness ? Math.min(16, Math.min(w, h) * 0.12) : 0)];
    case 'frame':
      return [roundedRectPath(w, h, 0)];
    case 'ellipse':
      return [ellipsePath(w, h)];
    case 'diamond':
      return [polygonPath([[w / 2, 0], [w, h / 2], [w / 2, h], [0, h / 2]])];
    case 'triangle':
      return [polygonPath([[w / 2, 0], [w, h], [0, h]])];
    case 'cylinder': {
      const ry = Math.min(h * 0.15, 18);
      return [
        `M 0 ${fmt(ry)} V ${fmt(h - ry)} A ${fmt(w / 2)} ${fmt(ry)} 0 0 0 ${fmt(w)} ${fmt(h - ry)} V ${fmt(ry)} A ${fmt(w / 2)} ${fmt(ry)} 0 0 0 0 ${fmt(ry)} Z`,
        `M 0 ${fmt(ry)} A ${fmt(w / 2)} ${fmt(ry)} 0 0 0 ${fmt(w)} ${fmt(ry)}`,
      ];
    }
    default:
      return [];
  }
}

function cleanPaths(el: XElement): PathInfo[] {
  const stroke = el.strokeColor;
  const sw = el.strokeWidth;
  if (el.type === 'arrow' || el.type === 'line') {
    const pts = renderedPoints(el);
    if (pts.length < 2) return [];
    const curved = el.routing === 'curved' && pts.length > 2;
    const d = curved ? smoothCurvePath(pts) : el.routing === 'elbow' ? roundedPolylinePath(pts, 10) : polylinePath(pts);
    const out: PathInfo[] = [{ d, stroke, strokeWidth: sw }];
    headsFor(el, pts).forEach((h) => {
      if ('circle' in h) {
        const [cx, cy] = h.circle;
        out.push({ d: `M ${fmt(cx - h.r)} ${fmt(cy)} a ${fmt(h.r)} ${fmt(h.r)} 0 1 0 ${fmt(h.r * 2)} 0 a ${fmt(h.r)} ${fmt(h.r)} 0 1 0 ${fmt(-h.r * 2)} 0`, stroke, strokeWidth: sw, fill: stroke, noDash: true });
      } else {
        out.push({ d: h.closed ? polygonPath(h.pts) : polylinePath(h.pts), stroke, strokeWidth: sw, fill: h.fill === 'stroke' ? stroke : h.fill === 'canvas' ? CANVAS_BG : undefined, noDash: true });
      }
    });
    return out;
  }
  const outlines = cleanOutline(el);
  if (!outlines.length) return [];
  const out: PathInfo[] = [];
  const filled = hasFill(el);
  if (filled && el.fillStyle !== 'solid') {
    // hachure / cross-hatch: rough.js fill lines with zero roughness, outline drawn exactly below
    const o = { ...options(el), roughness: 0, bowing: 0, stroke: 'none' };
    gen
      .toPaths(gen.path(outlines[0], o))
      .filter((p) => p.stroke !== 'none')
      .forEach((p) => out.push({ d: p.d, stroke: p.stroke, strokeWidth: p.strokeWidth, fill: p.fill, noDash: true }));
  }
  outlines.forEach((d, i) =>
    out.push({ d, stroke, strokeWidth: sw, fill: i === 0 && filled && el.fillStyle === 'solid' ? el.backgroundColor : undefined }),
  );
  return out;
}

/* ---------- sketch renderer ---------- */

function sketchPaths(el: XElement): PathInfo[] {
  const w = el.width;
  const h = el.height;
  const o = options(el);
  let drawables: ReturnType<typeof gen.rectangle>[] = [];
  const headDrawables: ReturnType<typeof gen.rectangle>[] = [];
  switch (el.type) {
    case 'rectangle':
    case 'frame':
      if (el.roundness && el.type === 'rectangle') drawables = [gen.path(roundedRectPath(w, h, Math.min(16, Math.min(w, h) * 0.12)), o)];
      else drawables = [gen.rectangle(0, 0, w, h, o)];
      break;
    case 'ellipse':
      drawables = [gen.ellipse(w / 2, h / 2, w, h, o)];
      break;
    case 'diamond':
      drawables = [gen.polygon([[w / 2, 0], [w, h / 2], [w / 2, h], [0, h / 2]], o)];
      break;
    case 'triangle':
      drawables = [gen.polygon([[w / 2, 0], [w, h], [0, h]], o)];
      break;
    case 'cylinder': {
      const ry = Math.min(h * 0.15, 18);
      drawables = [
        gen.path(`M 0 ${ry} L 0 ${h - ry} A ${w / 2} ${ry} 0 0 0 ${w} ${h - ry} L ${w} ${ry} A ${w / 2} ${ry} 0 0 0 0 ${ry} Z`, o),
        gen.ellipse(w / 2, ry, w, ry * 2, o),
      ];
      break;
    }
    case 'arrow':
    case 'line': {
      const pts = renderedPoints(el);
      if (pts.length < 2) break;
      const lo = options(el, false);
      const curved = el.routing === 'curved' && pts.length > 2;
      drawables = [curved ? gen.curve(pts, lo) : gen.linearPath(pts, lo)];
      const ho: Options = { ...lo, disableMultiStroke: false };
      headsFor(el, pts).forEach((hp) => {
        if ('circle' in hp) headDrawables.push(gen.circle(hp.circle[0], hp.circle[1], hp.r * 2, { ...ho, fill: el.strokeColor, fillStyle: 'solid' }));
        else if (hp.closed)
          headDrawables.push(gen.polygon(hp.pts, { ...ho, fill: hp.fill === 'stroke' ? el.strokeColor : CANVAS_BG, fillStyle: 'solid' }));
        else headDrawables.push(gen.linearPath(hp.pts, ho));
      });
      break;
    }
  }
  const toInfo = (noDash: boolean) => (p: { d: string; stroke: string; strokeWidth: number; fill?: string }) => ({ d: p.d, stroke: p.stroke, strokeWidth: p.strokeWidth, fill: p.fill, noDash });
  return [...drawables.flatMap((d) => gen.toPaths(d)).map(toInfo(false)), ...headDrawables.flatMap((d) => gen.toPaths(d)).map(toInfo(true))];
}

/**
 * A stroke of "transparent" draws no outline: its strokes are dropped and filled paths keep only their
 * fill, so no hairline, sketch line or draw-in animation is left over (hachure lines are drawn in the fill colour).
 */
function noStroke(paths: PathInfo[]): PathInfo[] {
  if (!paths.some((p) => p.stroke === 'transparent')) return paths;
  return paths.flatMap((p) => (p.stroke !== 'transparent' ? [p] : p.fill && p.fill !== 'none' ? [{ ...p, stroke: 'none', strokeWidth: 0 }] : []));
}

/** `canvasBg` fills hollow arrowheads so the line doesn't show through them. */
export function getPaths(el: XElement, canvasBg = '#ffffff'): PathInfo[] {
  CANVAS_BG = canvasBg;
  const key = `${el.version}:${el.width}:${el.height}:${el.seed}:${el.roughness}:${canvasBg}`;
  const hit = cache.get(el.id);
  if (hit && hit.key === key) return hit.paths;
  const paths = noStroke(el.roughness === 0 ? cleanPaths(el) : sketchPaths(el));
  cache.set(el.id, { key, paths });
  return paths;
}
