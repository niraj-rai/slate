import type { StyleDefaults, XElement } from '../types';
import { grouped, mk, TINT } from '../templates/kit';

/**
 * Mermaid quadrant charts as editable shapes: four tinted quadrants named in their corner, the
 * axes with their labels, and a dot for each point where its x and y (0 to 1) put it.
 */

export interface QuadrantPoint {
  text: string;
  /** 0 (left) to 1 (right) */
  x: number;
  /** 0 (bottom) to 1 (top) */
  y: number;
  color?: string;
  radius?: number;
}

export interface QuadrantChart {
  title?: string;
  /** quadrant-1 (top right), quadrant-2 (top left), quadrant-3 (bottom left), quadrant-4 (bottom right) */
  quadrants: [string, string, string, string];
  xAxis: [string, string];
  yAxis: [string, string];
  points: QuadrantPoint[];
}

interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
  text?: { text: string };
}
interface Label {
  text: string;
  x: number;
  y: number;
  rotation?: number;
}
interface Dot {
  x: number;
  y: number;
  fill?: string;
  radius?: number;
  text?: { text: string };
}

/**
 * Mermaid hands the chart over already drawn at its own size (`db.getQuadrantData()`), so the
 * points' 0–1 places are read back from where they sit in the quadrants.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function quadrantFromDb(db: any, clean: (s: unknown) => string): QuadrantChart {
  const data = db.getQuadrantData?.() as { quadrants?: Box[]; axisLabels?: Label[]; points?: Dot[]; title?: { text: string } } | undefined;
  const quads = data?.quadrants ?? [];
  const left = Math.min(...quads.map((q) => q.x));
  const top = Math.min(...quads.map((q) => q.y));
  const right = Math.max(...quads.map((q) => q.x + q.width));
  const bottom = Math.max(...quads.map((q) => q.y + q.height));
  const labels = data?.axisLabels ?? [];
  // x labels lie flat, left to right; y labels stand on end, bottom to top
  const xs = labels.filter((l) => !l.rotation).sort((a, b) => a.x - b.x).map((l) => clean(l.text));
  const ys = labels.filter((l) => l.rotation).sort((a, b) => b.y - a.y).map((l) => clean(l.text));
  const hex = (c?: string) => (c && /^#[0-9a-f]{3,8}$/i.test(c) ? c : undefined);
  const title = db.getDiagramTitle?.() as string | undefined;
  return {
    title: title ? clean(title) : undefined,
    quadrants: [0, 1, 2, 3].map((i) => clean(quads[i]?.text?.text ?? '')) as QuadrantChart['quadrants'],
    xAxis: [xs[0] ?? '', xs[1] ?? ''],
    yAxis: [ys[0] ?? '', ys[1] ?? ''],
    points: (data?.points ?? []).map((p) => ({
      text: clean(p.text?.text ?? ''),
      x: right > left ? (p.x - left) / (right - left) : 0.5,
      y: bottom > top ? (bottom - p.y) / (bottom - top) : 0.5,
      color: hex(p.fill),
      radius: p.radius && p.radius !== 5 ? p.radius : undefined,
    })),
  };
}

const QUAD = [TINT.green, TINT.blue, TINT.gray, TINT.yellow];
const DOT = '#5f3dc4';

export function quadrantElements(c: QuadrantChart, style: StyleDefaults): XElement[] {
  const h = mk(style);
  const S = 600;
  const half = S / 2;
  const X = 60;
  const Y = c.title ? 70 : 0;
  const out: XElement[] = [];
  if (c.title) out.push(h.text(X, 0, c.title, 28));
  // quadrant-1 is the top right, then round anticlockwise
  const at: [number, number][] = [[half, 0], [0, 0], [0, half], [half, half]];
  c.quadrants.forEach((name, i) => {
    const box = h.shape('rectangle', X + at[i][0], Y + at[i][1], half, half, name, { bg: QUAD[i][1], stroke: '#ced4da', strokeWidth: 1, fontSize: 20, verticalAlign: 'top' });
    out.push({ ...box, textColor: QUAD[i][0] });
  });
  // the axes, along the bottom and up the left, with a label at each end
  out.push(h.line([[X, Y + S], [X + S + 20, Y + S]], '#495057', 'arrow', 2), h.line([[X, Y + S], [X, Y - 20]], '#495057', 'arrow', 2));
  const [xl, xr] = c.xAxis;
  if (xl) out.push(h.textAt(X + (xr ? half / 2 : half), Y + S + 26, xl, 16, '#495057'));
  if (xr) out.push(h.textAt(X + half * 1.5, Y + S + 26, xr, 16, '#495057'));
  const [yb, yt] = c.yAxis;
  const upright = (cy: number, text: string) => {
    const el = h.textAt(X - 26, cy, text, 16, '#495057');
    return { ...el, angle: -Math.PI / 2 };
  };
  if (yb) out.push(upright(Y + (yt ? half * 1.5 : half), yb));
  if (yt) out.push(upright(Y + half / 2, yt));
  for (const p of c.points) {
    const r = Math.max(5, Math.min(30, p.radius ?? 8));
    const cx = X + Math.max(0, Math.min(1, p.x)) * S;
    const cy = Y + (1 - Math.max(0, Math.min(1, p.y))) * S;
    const color = p.color ?? DOT;
    const dot = h.shape('ellipse', cx - r, cy - r, r * 2, r * 2, '', { bg: color, stroke: color, strokeWidth: 1 });
    out.push(...(p.text ? grouped([dot, h.textAt(cx, cy + r + 14, p.text, 15, '#343a40')]) : [dot]));
  }
  return out;
}
