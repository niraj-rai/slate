/**
 * The shared board as a Yjs document, and the translation between it and the store's element array.
 *
 *   Y.Doc
 *   ├─ elements: Y.Map<id, Y.Map<field, value>>   one nested map per element, so edits merge per field
 *   └─ meta:     Y.Map { name, code, themeId, canvas }
 *
 * The store keeps an ordered `XElement[]` (order is z-order). In the document each element carries
 * a fractional `index` instead, so moving one element forward changes one field and concurrent
 * reorders merge. Ties (two people inserting at the same spot) sort by id, the same on every peer.
 */
import * as Y from 'yjs';
import { generateNKeysBetween } from 'fractional-indexing';
import type { CanvasStyle, XElement } from '../types';
import { LIMITS, sanitizeElement, sanitizeMeta } from './validate';
import { BATCH_BYTES } from './protocol';

/** Transaction origin for edits made here; everything else came from someone else (or undo). */
export const LOCAL = 'local';
/** Transaction origin for updates received from the relay. */
export const REMOTE = 'remote';
/** Transaction origin for putting an existing board into a room: sent like local edits, but not undoable. */
export const SEED = 'seed';

/** Fields that are not shared: the id is the map key, and version is a local render-cache counter. */
const LOCAL_ONLY = new Set(['id', 'version']);
const INDEX = 'index';

export const elementsOf = (doc: Y.Doc) => doc.getMap<Y.Map<unknown>>('elements');
export const metaOf = (doc: Y.Doc) => doc.getMap<unknown>('meta');

function equal(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false;
  return JSON.stringify(a) === JSON.stringify(b);
}

const indexOf = (map: Y.Map<Y.Map<unknown>>, id: string) => {
  const v = map.get(id)?.get(INDEX);
  return typeof v === 'string' ? v : undefined;
};

/** (index, id) order; elements without an index go last. */
const before = (ka: string | undefined, ida: string, kb: string | undefined, idb: string) => {
  const a = ka ?? '￿';
  const b = kb ?? '￿';
  return a < b || (a === b && ida < idb);
};

/** An image larger than others accept (they drop it), so it isn't shared at all. */
const tooBigImage = (k: string, v: unknown) => k === 'imageData' && typeof v === 'string' && v.length > LIMITS.imageData;

/**
 * Writes the fields of `el` that differ from `prev` (all of them when prev is undefined).
 * Returns true when its image was too large to share and was left out.
 */
function writeFields(target: Y.Map<unknown>, el: XElement, prev: XElement | undefined): boolean {
  let oversized = false;
  for (const [k, v] of Object.entries(el)) {
    if (LOCAL_ONLY.has(k) || v === undefined) continue;
    if (prev && equal((prev as unknown as Record<string, unknown>)[k], v)) continue;
    if (tooBigImage(k, v)) {
      oversized = true;
      if (target.has(k)) target.delete(k);
      continue;
    }
    target.set(k, v);
  }
  if (prev)
    for (const k of Object.keys(prev)) {
      if (LOCAL_ONLY.has(k)) continue;
      if ((el as unknown as Record<string, unknown>)[k] === undefined && (prev as unknown as Record<string, unknown>)[k] !== undefined) target.delete(k);
    }
  return oversized;
}

/** Writes one element; returns true when its image was left out (too large). */
function writeOne(map: Y.Map<Y.Map<unknown>>, el: XElement, prev: XElement | undefined): boolean {
  let target = map.get(el.id);
  if (target) return writeFields(target, el, prev);
  target = new Y.Map<unknown>();
  const oversized = writeFields(target, el, undefined);
  map.set(el.id, target);
  return oversized;
}

function removeMissing(map: Y.Map<Y.Map<unknown>>, prev: XElement[], next: XElement[]) {
  const nextIds = new Set(next.map((e) => e.id));
  for (const p of prev) if (!nextIds.has(p.id)) map.delete(p.id);
}

/** Rough size of an element once written: what makes an update big (images, icons, long strokes). */
const weight = (el: XElement) => 500 + (el.imageData?.length ?? 0) + (el.icon?.svg?.length ?? 0) + (el.points?.length ?? 0) * 24 + el.text.length;

/**
 * Like writeElements, but in its own transactions (with `origin`), and split so that no single
 * update is much bigger than BATCH_BYTES: pasting several large images, or putting a whole board
 * into a room, becomes several updates the relay accepts. Undo still sees one step (it groups
 * everything until the next record()). Returns the ids of elements whose image was left out.
 */
export function writeElementsBatched(doc: Y.Doc, prev: XElement[], next: XElement[], origin: unknown): string[] {
  const map = elementsOf(doc);
  const prevById = new Map(prev.map((e) => [e.id, e]));
  const changed = next.filter((el) => prevById.get(el.id) !== el || !map.has(el.id));
  const oversized: string[] = [];
  const total = changed.reduce((n, el) => n + weight(el), 0);
  if (total <= BATCH_BYTES) {
    doc.transact(() => oversized.push(...writeElements(doc, prev, next)), origin);
    return oversized;
  }
  let batch: XElement[] = [];
  let size = 0;
  const flush = () => {
    if (!batch.length) return;
    const items = batch;
    batch = [];
    size = 0;
    doc.transact(() => {
      for (const el of items) if (writeOne(map, el, prevById.get(el.id))) oversized.push(el.id);
    }, origin);
  };
  for (const el of changed) {
    const w = weight(el);
    if (batch.length && size + w > BATCH_BYTES) flush();
    batch.push(el);
    size += w;
  }
  flush();
  doc.transact(() => {
    removeMissing(map, prev, next);
    orderIndexes(map, next.map((e) => e.id));
  }, origin);
  return oversized;
}

/**
 * Applies a local change of the store's elements (prev → next) to the document. Call inside
 * `doc.transact(…, LOCAL)`. Only changed fields are written, and indexes only where order changed.
 */
export function writeElements(doc: Y.Doc, prev: XElement[], next: XElement[]): string[] {
  const map = elementsOf(doc);
  const prevById = new Map(prev.map((e) => [e.id, e]));
  const oversized: string[] = [];
  for (const el of next) {
    const p = prevById.get(el.id);
    if (p === el && map.has(el.id)) continue;
    if (writeOne(map, el, p)) oversized.push(el.id);
  }
  removeMissing(map, prev, next);
  orderIndexes(map, next.map((e) => e.id));
  return oversized;
}

/** Gives elements new indexes where the store's order no longer matches the document's. */
function orderIndexes(map: Y.Map<Y.Map<unknown>>, ids: string[]) {
  const keys = ids.map((id) => indexOf(map, id));
  let ordered = true;
  for (let i = 0; i < ids.length && ordered; i++) {
    if (keys[i] === undefined) ordered = false;
    else if (i > 0 && !before(keys[i - 1], ids[i - 1], keys[i], ids[i])) ordered = false;
  }
  if (ordered) return;

  // keep the longest run of elements that are already in order; re-index only the others
  const keep = longestOrdered(ids, keys);
  try {
    let i = 0;
    while (i < ids.length) {
      if (keep.has(i)) {
        i++;
        continue;
      }
      let j = i;
      while (j < ids.length && !keep.has(j)) j++;
      const lo = i > 0 ? keys[i - 1]! : null;
      const hi = j < ids.length ? keys[j]! : null;
      const fresh = generateNKeysBetween(lo, hi, j - i);
      for (let k = i; k < j; k++) {
        keys[k] = fresh[k - i];
        map.get(ids[k])!.set(INDEX, keys[k]);
      }
      i = j;
    }
  } catch {
    // tied or malformed keys from someone else: number everything afresh, in the store's order
    const fresh = generateNKeysBetween(null, null, ids.length);
    ids.forEach((id, k) => {
      if (indexOf(map, id) !== fresh[k]) map.get(id)!.set(INDEX, fresh[k]);
    });
  }
}

/** Positions forming the longest strictly increasing run of (key, id) pairs (patience sorting). */
function longestOrdered(ids: string[], keys: (string | undefined)[]): Set<number> {
  const tails: number[] = [];
  const parent = new Array<number>(ids.length).fill(-1);
  for (let i = 0; i < ids.length; i++) {
    if (keys[i] === undefined || !/^[0-9A-Za-z]{1,64}$/.test(keys[i]!)) continue;
    let lo = 0;
    let hi = tails.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (before(keys[tails[mid]], ids[tails[mid]], keys[i], ids[i])) lo = mid + 1;
      else hi = mid;
    }
    parent[i] = lo > 0 ? tails[lo - 1] : -1;
    tails[lo] = i;
  }
  const keep = new Set<number>();
  for (let k = tails.length ? tails[tails.length - 1] : -1; k >= 0; k = parent[k]) keep.add(k);
  return keep;
}

/**
 * Builds the store's element array after the document changed elsewhere. `changed` lists the
 * element ids touched (or 'all'); everything else keeps its current object, so React skips it.
 */
export function readElements(doc: Y.Doc, current: XElement[], changed: Set<string> | 'all'): XElement[] {
  const map = elementsOf(doc);
  const byId = new Map(current.map((e) => [e.id, e]));
  const ids = changed === 'all' ? new Set([...map.keys(), ...byId.keys()]) : changed;
  for (const id of ids) {
    const m = map.get(id);
    const el = m instanceof Y.Map ? sanitizeElement(id, m.toJSON()) : null;
    if (el) {
      // a new version makes the renderer redraw it
      el.version = (byId.get(id)?.version ?? 0) + 1;
      byId.set(id, el);
    } else byId.delete(id);
  }
  const keyed = [...byId.values()].slice(0, LIMITS.elements).map((el) => ({ el, key: indexOf(map, el.id) }));
  keyed.sort((a, b) => (before(a.key, a.el.id, b.key, b.el.id) ? -1 : before(b.key, b.el.id, a.key, a.el.id) ? 1 : 0));
  return keyed.map((k) => k.el);
}

export interface BoardMetaState {
  boardName: string;
  code: string;
  themeId: string;
  canvas: CanvasStyle;
}

/** Writes board settings that changed. Call inside `doc.transact(…, LOCAL)`. */
export function writeMeta(doc: Y.Doc, prev: Partial<BoardMetaState> | null, next: BoardMetaState) {
  const meta = metaOf(doc);
  if (!prev || prev.boardName !== next.boardName) meta.set('name', next.boardName);
  if (!prev || prev.code !== next.code) meta.set('code', next.code);
  if (!prev || prev.themeId !== next.themeId) meta.set('themeId', next.themeId);
  if (!prev || !equal(prev.canvas, next.canvas)) meta.set('canvas', next.canvas);
}

export const readMeta = (doc: Y.Doc) => sanitizeMeta(metaOf(doc).toJSON());

/** True when the document holds a board (it isn't a brand-new, empty room). */
export const hasContent = (doc: Y.Doc) => elementsOf(doc).size > 0 || metaOf(doc).size > 0;
