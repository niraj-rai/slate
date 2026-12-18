import type { Point, XElement } from '../types';
import { scaleWeights } from '../lib/richText';
import { rotate } from '../lib/geometry';

/** The cell of a table shape under a point (world coordinates), as [row, col]. */
export function tableCellAt(el: XElement, p: Point): [number, number] | null {
  if (!el.table) return null;
  const [lx, ly] = rotate(p, [el.x + el.width / 2, el.y + el.height / 2], -el.angle);
  const find = (sizes: number[], at: number) => {
    let edge = 0;
    for (let i = 0; i < sizes.length; i++) {
      edge += sizes[i];
      if (at < edge) return i;
    }
    return sizes.length - 1;
  };
  return [find(scaleWeights(el.table.heights, el.height), ly - el.y), find(scaleWeights(el.table.cols, el.width), lx - el.x)];
}

