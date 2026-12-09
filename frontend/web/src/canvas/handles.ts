import type { Point, XElement } from '../types';
import { isLinear } from '../lib/element';
import { getCommonBounds, rotate } from '../lib/geometry';
import { canRotate } from '../lib/rotation';

/** How far above the selection box the rotate handle sits (screen px). */
export const ROTATE_HANDLE_OFFSET = 24;

export type HandleType = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w' | 'rotation';

const CURSORS = ['ns', 'nesw', 'ew', 'nwse'];
const BASE_DIR: Record<string, number> = { n: 0, ne: 1, e: 2, se: 3, s: 0, sw: 1, w: 2, nw: 3 };

export function getTransformHandles(selected: XElement[], zoom: number): { type: HandleType; p: Point; cursor: string }[] {
  if (!selected.length || selected.some((e) => e.locked)) return [];
  const pad = 4 / zoom;
  // two-point lines and auto-routed elbow connectors are edited by their end handles only
  if (selected.length === 1 && isLinear(selected[0]) && ((selected[0].points?.length ?? 0) <= 2 || selected[0].routing === 'elbow')) return [];
  let x: number, y: number, w: number, h: number, angle: number;
  if (selected.length === 1 && !isLinear(selected[0]) && selected[0].type !== 'freedraw') {
    const el = selected[0];
    ({ x, y, width: w, height: h, angle } = el);
  } else {
    const b = getCommonBounds(selected)!;
    x = b.minX;
    y = b.minY;
    w = b.maxX - b.minX;
    h = b.maxY - b.minY;
    angle = 0;
  }
  const c: Point = [x + w / 2, y + h / 2];
  const L = x - pad;
  const T = y - pad;
  const R = x + w + pad;
  const B = y + h + pad;
  const small = w * zoom < 20 || h * zoom < 20;
  const raw: [HandleType, Point][] = [
    ['nw', [L, T]],
    ['ne', [R, T]],
    ['se', [R, B]],
    ['sw', [L, B]],
  ];
  if (!small) raw.push(['n', [c[0], T]], ['e', [R, c[1]]], ['s', [c[0], B]], ['w', [L, c[1]]]);
  if (canRotate(selected)) raw.push(['rotation', [c[0], T - ROTATE_HANDLE_OFFSET / zoom]]);
  const step = Math.round((angle / Math.PI) * 4);
  return raw.map(([type, p]) => ({
    type,
    p: rotate(p, c, angle),
    cursor: type === 'rotation' ? 'grab' : CURSORS[(((BASE_DIR[type] + step) % 4) + 4) % 4],
  }));
}
