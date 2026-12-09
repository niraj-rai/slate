import type { Point, XElement } from '../types';
import { absolutePoints, isLinear, normalizeLinear } from './element';
import { getCommonBounds, rotate } from './geometry';

/** Shift-rotation snaps to this step (15°). */
export const ROTATION_SNAP = Math.PI / 12;
const TAU = Math.PI * 2;

/** An angle in radians brought into [0, 2π). */
export const normalizeAngle = (a: number) => {
  const n = ((a % TAU) + TAU) % TAU;
  // values a hair under 2π (from floating point) read as 0
  return TAU - n < 1e-9 ? 0 : n;
};

/** Rounds to the nearest multiple of 15°. */
export const snapAngle = (a: number, step = ROTATION_SNAP) => Math.round(a / step) * step;

/** Whole degrees in 0–359, for the readout next to the cursor. */
export const toDegrees = (a: number) => Math.round((normalizeAngle(a) * 180) / Math.PI) % 360;

/** Shapes keep their angle and turn around their own centre; lines and drawings turn their points instead. */
export const turnsByPoints = (el: XElement) => isLinear(el) || el.type === 'freedraw';

/** Whether a selection gets a rotate handle: anything except a lone two-point line or elbow connector (edited by its ends). */
export function canRotate(selected: XElement[]): boolean {
  if (!selected.length || selected.some((e) => e.locked)) return false;
  if (selected.length === 1 && isLinear(selected[0])) {
    const el = selected[0];
    return (el.points?.length ?? 0) > 2 && el.routing !== 'elbow';
  }
  return true;
}

/** Where a rotation turns around: a single shape's own centre, otherwise the centre of the selection's bounds. */
export function rotationCenter(selected: XElement[]): Point {
  if (selected.length === 1 && !turnsByPoints(selected[0])) {
    const el = selected[0];
    return [el.x + el.width / 2, el.y + el.height / 2];
  }
  const b = getCommonBounds(selected)!;
  return [(b.minX + b.maxX) / 2, (b.minY + b.maxY) / 2];
}

/**
 * Turns elements by `delta` radians around `c`. Each shape's centre moves around `c` and its angle
 * grows by `delta`; lines and freehand drawings have their points turned (their angle stays 0, so
 * arrow bindings and hit-testing keep working on plain points).
 */
export function rotateElements(originals: Iterable<XElement>, c: Point, delta: number): Map<string, Partial<XElement>> {
  const updates = new Map<string, Partial<XElement>>();
  for (const o of originals) {
    if (turnsByPoints(o) && o.points) {
      const abs = absolutePoints(o).map((p) => rotate(p, c, delta));
      if (isLinear(o)) {
        updates.set(o.id, normalizeLinear(o, abs));
        continue;
      }
      const xs = abs.map((p) => p[0]);
      const ys = abs.map((p) => p[1]);
      const minX = Math.min(...xs);
      const minY = Math.min(...ys);
      updates.set(o.id, {
        x: minX,
        y: minY,
        points: abs.map(([x, y]) => [x - minX, y - minY] as Point),
        width: Math.max(...xs) - minX,
        height: Math.max(...ys) - minY,
      });
      continue;
    }
    const oc: Point = [o.x + o.width / 2, o.y + o.height / 2];
    const nc = rotate(oc, c, delta);
    updates.set(o.id, { x: nc[0] - o.width / 2, y: nc[1] - o.height / 2, angle: normalizeAngle(o.angle + delta) });
  }
  return updates;
}
