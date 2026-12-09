import type { XElement } from '../types';
import { boundsContain, boundsIntersect, getElementBounds, type Bounds } from './geometry';

/** Find on board: which text each element carries, and the order matches are visited in. */

export interface FindMatch {
  id: string;
  /** The text that matched (a label, a frame name, or the name a code box was generated from). */
  text: string;
  /** Where the query starts in `text`. */
  start: number;
}

/**
 * Searchable text of an element: text elements, shape, sticky and arrow labels, frame and group
 * names, and the node / group / table names that generated code boxes came from.
 */
export function searchableText(el: XElement): string[] {
  const out: string[] = [];
  const add = (v: unknown) => {
    if (typeof v === 'string' && v.trim() && !out.includes(v)) out.push(v);
  };
  add(el.text);
  add(el.name);
  add(el.meta?.node);
  add(el.meta?.group);
  add(el.meta?.table);
  return out;
}

export interface FindContext {
  /** The visible part of the board, in board coordinates. */
  view?: Bounds | null;
}

/**
 * Elements whose text contains `query` (case-insensitive). Matches in the frame at the centre of
 * the view come first, then the rest of what is on screen, then everything else; each band reads
 * top to bottom, left to right.
 */
export function findMatches(elements: XElement[], query: string, ctx: FindContext = {}): FindMatch[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const view = ctx.view ?? null;
  const frame = view ? currentFrame(elements, view) : null;
  const frameBounds = frame ? getElementBounds(frame) : null;

  const found: { m: FindMatch; band: number; b: Bounds; order: number }[] = [];
  elements.forEach((el, order) => {
    for (const text of searchableText(el)) {
      const start = text.toLowerCase().indexOf(q);
      if (start < 0) continue;
      const b = getElementBounds(el);
      const inFrame = frameBounds && (el.id === frame!.id || boundsContain(frameBounds, b));
      const band = inFrame ? 0 : view && boundsIntersect(view, b) ? 1 : 2;
      found.push({ m: { id: el.id, text, start }, band, b, order });
      break;
    }
  });
  // rows are bucketed so shapes on roughly the same line read left to right
  const row = (b: Bounds) => Math.round(b.minY / 20);
  found.sort((a, b) => a.band - b.band || row(a.b) - row(b.b) || a.b.minX - b.b.minX || a.order - b.order);
  return found.map((f) => f.m);
}

/** The smallest frame containing the centre of the view, if any. */
export function currentFrame(elements: XElement[], view: Bounds): XElement | null {
  const cx = (view.minX + view.maxX) / 2;
  const cy = (view.minY + view.maxY) / 2;
  let best: XElement | null = null;
  let area = Infinity;
  for (const el of elements) {
    if (el.type !== 'frame') continue;
    const b = getElementBounds(el);
    if (cx < b.minX || cx > b.maxX || cy < b.minY || cy > b.maxY) continue;
    const a = (b.maxX - b.minX) * (b.maxY - b.minY);
    if (a < area) {
      area = a;
      best = el;
    }
  }
  return best;
}
