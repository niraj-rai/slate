import type { Binding, Point, XElement } from '../types';
import { useStore, screenToWorld } from '../store/store';
import { createElement, isBindable, isLinear, normalizeLinear } from '../lib/element';
import { getCommonBounds, getElementBounds, updateBoundArrows, type Bounds } from '../lib/geometry';
import { placeNext } from '../lib/quick';
import { loadIcons } from '../icons/registry';
import { announce } from '../a11y/announce';
import { t } from '../i18n';
import { isLifeline } from './detect';
import { buildPart, partName, type PartItem, type PartSet } from './sets';

/*
 * Placing a part (sets.ts) on the board. Where it goes depends on what's already there:
 *  - a node with one shape selected goes next to it, joined by the set's kind of line;
 *  - a connector with two shapes selected joins them;
 *  - a kanban card lands in the column under it (or, tapped, the nearest), below its cards;
 *    a column goes at the end of the row of columns;
 *  - a lane goes under the last lane, as wide; a phase after the last phase;
 *  - a participant goes after the last lifeline; a message between the two lifelines around
 *    it (tapped: below the last message), a self-message or activation bar on the nearest one;
 *  - a slide goes after the last slide;
 *  - anything else is centred where it was dropped, or in the middle of the view.
 * `plan` works it out without touching the store, so it can be tested on its own.
 */

/** Dropped at a point, or tapped / chosen from the keyboard (placed in the middle of the view). */
export type How = 'drop' | 'tap';

export interface Plan {
  /** New elements, already in place. */
  add: XElement[];
  /** Changes to existing elements (a column grown to fit, lifelines made longer). */
  patch: Map<string, Partial<XElement>>;
  /** What the part was fitted to, for the announcement. */
  into?: { kind: 'column'; name: string } | { kind: 'connected' } | { kind: 'between' } | { kind: 'after' };
}

const GAP = 20;
const top = (e: XElement) => e.groupIds[e.groupIds.length - 1] ?? e.id;
const boundsOf = (els: XElement[]) => getCommonBounds(els)!;
const contains = (b: Bounds, p: Point) => p[0] >= b.minX && p[0] <= b.maxX && p[1] >= b.minY && p[1] <= b.maxY;
const distTo = (b: Bounds, p: Point) => Math.hypot(Math.max(b.minX - p[0], 0, p[0] - b.maxX), Math.max(b.minY - p[1], 0, p[1] - b.maxY));

/** Moves elements so their bounds' top-left corner is at x, y. */
function moveTo(els: XElement[], x: number, y: number): XElement[] {
  const b = boundsOf(els);
  return els.map((e) => ({ ...e, x: e.x + x - b.minX, y: e.y + y - b.minY }));
}
const centreAt = (els: XElement[], p: Point) => {
  const b = boundsOf(els);
  return moveTo(els, p[0] - (b.maxX - b.minX) / 2, p[1] - (b.maxY - b.minY) / 2);
};
const size = (els: XElement[]) => {
  const b = boundsOf(els);
  return [b.maxX - b.minX, b.maxY - b.minY] as const;
};

/** The element connectors attach to: the biggest box of the part or group. */
function mainOf(els: XElement[]): XElement | undefined {
  return els.filter((e) => isBindable(e) && e.type !== 'frame').sort((a, b) => b.width * b.height - a.width * a.height)[0];
}

/** The selected things (whole groups count as one), in the order they were selected. */
function selectedUnits(elements: XElement[], selectedIds: string[]): XElement[][] {
  const units = new Map<string, XElement[]>();
  const byId = new Map(elements.map((e) => [e.id, e]));
  for (const id of selectedIds) {
    const e = byId.get(id);
    if (!e) continue;
    const key = top(e);
    if (!units.has(key)) units.set(key, e.groupIds.length ? elements.filter((x) => top(x) === key) : [e]);
  }
  return [...units.values()];
}

/** A selected thing a new part can join: not a line or a frame. */
const joinable = (unit: XElement[]) => {
  const main = mainOf(unit);
  return main && !isLinear(main) ? main : undefined;
};

/** The line from `a` to `b`, in the look of `like` (a connector part) or the set's joint. */
function joinLine(a: XElement, b: XElement, set: PartSet, like?: XElement, dir?: 'right' | 'down'): XElement {
  const s = useStore.getState().style;
  const j = set.joint;
  const SIDE = { right: [[1, 0.5], [0, 0.5]], down: [[0.5, 1], [0.5, 0]] } as const;
  const start: Binding = dir ? { elementId: a.id, anchor: [...SIDE[dir][0]] as Point } : { elementId: a.id };
  const end: Binding = dir ? { elementId: b.id, anchor: [...SIDE[dir][1]] as Point } : { elementId: b.id };
  const base = like ?? createElement('arrow', { strokeColor: '#495057', startArrowhead: j.start, endArrowhead: j.end, routing: j.routing, strokeStyle: j.dashed ? 'dashed' : 'solid' }, s);
  const el: XElement = { ...base, type: 'arrow', startBinding: start, endBinding: end, roughness: a.roughness };
  return { ...el, ...normalizeLinear(el, [[a.x + a.width / 2, a.y + a.height / 2], [b.x + b.width / 2, b.y + b.height / 2]]) };
}

/* ---------- kanban ---------- */

/** Kanban columns: frames made as columns, or taller than wide. */
const columnsOf = (elements: XElement[]) => elements.filter((e) => e.type === 'frame' && (e.meta?.part === 'kb-column' || e.height >= e.width * 1.5));

/** Elements sitting in a frame (not the frame itself). */
const within = (elements: XElement[], f: XElement) =>
  elements.filter((e) => e.id !== f.id && e.type !== 'frame' && e.x >= f.x - 1 && e.x + e.width <= f.x + f.width + 1 && e.y >= f.y - 1 && e.y <= f.y + f.height);

function placeCard(built: XElement[], elements: XElement[], selected: XElement[][], at: Point, how: How): Plan | undefined {
  const cols = columnsOf(elements);
  if (!cols.length) return undefined;
  const pickedCol = selected.length === 1 && selected[0].length === 1 && cols.includes(selected[0][0]) ? selected[0][0] : undefined;
  const col =
    cols.find((c) => contains(getElementBounds(c), at)) ??
    (how === 'tap' ? pickedCol ?? [...cols].sort((a, b) => distTo(getElementBounds(a), at) - distTo(getElementBounds(b), at))[0] : undefined);
  if (!col) return undefined;
  const [w, h] = size(built);
  const held = within(elements, col);
  const y = held.length ? Math.max(...held.map((e) => getElementBounds(e).maxY)) + 16 : col.y + 30;
  const add = moveTo(built, col.x + (col.width - w) / 2, y);
  const patch = new Map<string, Partial<XElement>>();
  if (y + h + 20 > col.y + col.height) {
    // grow every column of the row, so they stay the same height
    for (const c of cols) if (Math.abs(c.y - col.y) < 40) patch.set(c.id, { height: y + h + 20 - col.y });
  }
  return { add, patch, into: { kind: 'column', name: col.name ?? '' } };
}

function placeColumn(built: XElement[], elements: XElement[], at: Point, how: How): Plan | undefined {
  const cols = columnsOf(elements);
  if (!cols.length) return undefined;
  // the row of columns: the one under the point when dropped, else the nearest row
  const anchor = how === 'drop' ? cols.find((c) => at[1] >= c.y && at[1] <= c.y + c.height) : [...cols].sort((a, b) => distTo(getElementBounds(a), at) - distTo(getElementBounds(b), at))[0];
  if (!anchor) return undefined;
  const row = cols.filter((c) => Math.abs(c.y - anchor.y) < 40);
  const last = row.reduce((a, b) => (b.x + b.width > a.x + a.width ? b : a));
  const add = built.map((e) => (e.type === 'frame' ? { ...e, x: last.x + last.width + GAP, y: last.y, width: last.width, height: last.height } : e));
  return { add, patch: new Map(), into: { kind: 'after' } };
}

/* ---------- swimlanes ---------- */

const LANE_PARTS = new Set(['sl-lane', 'lanes-h', 'cross-functional']);

/** Lanes on the board: a placed lane part, as one block. */
function laneBlocks(elements: XElement[]): Bounds[] {
  const groups = new Map<string, XElement[]>();
  for (const e of elements) if (typeof e.meta?.part === 'string' && LANE_PARTS.has(e.meta.part)) groups.set(top(e), [...(groups.get(top(e)) ?? []), e]);
  return [...groups.values()].map((g) => boundsOf(g.filter((e) => !isLinear(e))));
}

/** Lane rows (wide rectangles of lane parts) that a point is in. */
const laneRowAt = (elements: XElement[], p: Point) =>
  elements.find((e) => e.type === 'rectangle' && typeof e.meta?.part === 'string' && LANE_PARTS.has(e.meta.part) && e.width > 300 && contains(getElementBounds(e), p));

function placeLane(built: XElement[], elements: XElement[]): Plan | undefined {
  const blocks = laneBlocks(elements);
  if (!blocks.length) return undefined;
  const last = blocks.reduce((a, b) => (b.maxY > a.maxY ? b : a));
  const width = last.maxX - last.minX;
  const [header, body] = built;
  const add = moveTo([header, { ...body, width: Math.max(200, width - header.width) }], last.minX, last.maxY);
  return { add, patch: new Map(), into: { kind: 'after' } };
}

function placePhase(built: XElement[], elements: XElement[]): Plan | undefined {
  const phases = elements.filter((e) => e.meta?.part === 'sl-phase');
  if (phases.length) {
    const last = phases.reduce((a, b) => (b.x + b.width > a.x + a.width ? b : a));
    return { add: moveTo(built, last.x + last.width, last.y), patch: new Map(), into: { kind: 'after' } };
  }
  const blocks = laneBlocks(elements);
  if (!blocks.length) return undefined;
  const first = blocks.reduce((a, b) => (b.minY < a.minY ? b : a));
  const [, h] = size(built);
  return { add: moveTo(built, first.minX + 140, first.minY - h), patch: new Map(), into: { kind: 'after' } };
}

/* ---------- sequence ---------- */

interface Life {
  el: XElement;
  x: number;
  top: number;
  bottom: number;
}
function lifelines(elements: XElement[]): Life[] {
  return elements
    .filter(isLifeline)
    .map((el) => {
      const b = getElementBounds(el);
      return { el, x: b.minX, top: b.minY, bottom: b.maxY };
    })
    .sort((a, b) => a.x - b.x);
}

/** Horizontal arrows between lifelines: the messages so far. */
function messagesBetween(elements: XElement[], lives: Life[]): number[] {
  const xs = lives.map((l) => l.x);
  const onLife = (x: number) => xs.some((lx) => Math.abs(lx - x) < 6);
  return elements
    .filter((e) => e.type === 'arrow' && (e.points?.length ?? 0) >= 2 && !isLifeline(e))
    .filter((e) => {
      const b = getElementBounds(e);
      return onLife(b.minX) || onLife(b.maxX);
    })
    .map((e) => getElementBounds(e).maxY);
}

/** The y of the next row of a sequence: below the lowest message, or under the participants. */
function nextRow(elements: XElement[], lives: Life[], at: Point, how: How): number {
  const topY = Math.min(...lives.map((l) => l.top));
  if (how === 'drop') return Math.max(at[1], topY + 20);
  const rows = messagesBetween(elements, lives);
  return rows.length ? Math.max(...rows) + 40 : topY + 40;
}

/** Lifelines made long enough to reach y. */
function stretch(lives: Life[], y: number): Map<string, Partial<XElement>> {
  const patch = new Map<string, Partial<XElement>>();
  for (const l of lives)
    if (l.bottom < y + 40) {
      const len = y + 40 + 60 - l.top;
      patch.set(l.el.id, { ...normalizeLinear(l.el, [[l.x, l.top], [l.x, l.top + len]]), version: l.el.version + 1 });
    }
  return patch;
}

function placeLifeline(built: XElement[], elements: XElement[]): Plan | undefined {
  const lives = lifelines(elements);
  if (!lives.length) return undefined;
  const last = lives[lives.length - 1];
  const line = built.find(isLifeline)!;
  const lb = getElementBounds(line);
  // the new head lines up with the others, and its lifeline is as long as theirs
  const dx = last.x + 200 - lb.minX;
  const dy = last.top - lb.minY;
  const len = Math.max(...lives.map((l) => l.bottom - l.top));
  const add = built.map((e) => {
    const moved = { ...e, x: e.x + dx, y: e.y + dy };
    return e === line ? { ...moved, ...normalizeLinear(moved, [[lb.minX + dx, lb.minY + dy], [lb.minX + dx, lb.minY + dy + len]]) } : moved;
  });
  return { add, patch: new Map(), into: { kind: 'after' } };
}

function placeMessage(built: XElement[], elements: XElement[], selected: XElement[][], at: Point, how: How): Plan | undefined {
  const lives = lifelines(elements);
  if (lives.length < 2) return undefined;
  // two selected participants: between them, in the order they were selected
  const picked = selected.map((u) => lives.find((l) => u.includes(l.el) || u.some((e) => Math.abs(e.x + e.width / 2 - l.x) < 2 && e.y + e.height <= l.top + 2))).filter(Boolean) as Life[];
  let from: Life;
  let to: Life;
  if (picked.length === 2 && picked[0] !== picked[1]) [from, to] = picked;
  else {
    const i = lives.findIndex((l) => l.x > at[0]);
    const right = i <= 0 ? (i === 0 ? 1 : lives.length - 1) : i;
    [from, to] = [lives[right - 1], lives[right]];
  }
  const arrow = built[0];
  const pts = arrow.points!;
  // a reply is drawn right to left: keep its direction
  if (pts[0][0] > pts[pts.length - 1][0] && from.x < to.x) [from, to] = [to, from];
  const y = nextRow(elements, lives, at, how);
  const placed = { ...arrow, ...normalizeLinear(arrow, [[from.x, y], [to.x, y]]) };
  return { add: [placed], patch: stretch(lives, y), into: { kind: 'between' } };
}

function placeOnLifeline(built: XElement[], elements: XElement[], at: Point, how: How, self: boolean): Plan | undefined {
  const lives = lifelines(elements);
  if (!lives.length) return undefined;
  const life = [...lives].sort((a, b) => Math.abs(a.x - at[0]) - Math.abs(b.x - at[0]))[0];
  const y = nextRow(elements, lives, at, how);
  const [w, h] = size(built);
  if (self) {
    const arrow = built[0];
    const placed = { ...arrow, ...normalizeLinear(arrow, [[life.x, y], [life.x + w, y], [life.x + w, y + h], [life.x, y + h]]) };
    return { add: [placed], patch: stretch(lives, y + h), into: { kind: 'between' } };
  }
  return { add: moveTo(built, life.x - w / 2, how === 'drop' ? y - h / 2 : y - 10), patch: stretch(lives, y + h), into: { kind: 'between' } };
}

/* ---------- slides ---------- */

function placeSlide(built: XElement[], elements: XElement[]): Plan | undefined {
  const slides = elements.filter((e) => e.type === 'frame' && !columnsOf([e]).length);
  if (!slides.length) return undefined;
  const last = slides.reduce((a, b) => (b.x + b.width > a.x + a.width ? b : a));
  return { add: moveTo(built, last.x + last.width + 100, last.y), patch: new Map(), into: { kind: 'after' } };
}

/* ---------- plan ---------- */

export interface PlanInput {
  item: PartItem;
  set: PartSet;
  /** The part's elements (buildPart), at 0,0. */
  built: XElement[];
  elements: XElement[];
  selectedIds: string[];
  at: Point;
  how: How;
}

/** Works out where a part goes and what it joins. */
export function plan({ item, set, built, elements, selectedIds, at, how }: PlanInput): Plan {
  const selected = selectedUnits(elements, selectedIds);
  const free = (): Plan => ({ add: centreAt(built, at), patch: new Map() });
  switch (item.role) {
    case 'card':
      return placeCard(built, elements, selected, at, how) ?? free();
    case 'column':
      return placeColumn(built, elements, at, how) ?? free();
    case 'lane':
      return placeLane(built, elements) ?? free();
    case 'phase':
      return placePhase(built, elements) ?? free();
    case 'lifeline':
      return placeLifeline(built, elements) ?? free();
    case 'message':
      return placeMessage(built, elements, selected, at, how) ?? free();
    case 'self':
      return placeOnLifeline(built, elements, at, how, true) ?? free();
    case 'activation':
      return placeOnLifeline(built, elements, at, how, false) ?? free();
    case 'slide':
      return placeSlide(built, elements) ?? free();
    case 'connector': {
      const ends = selected.map(joinable).filter(Boolean) as XElement[];
      if (ends.length === 2) return { add: [joinLine(ends[0], ends[1], set, built[0])], patch: new Map(), into: { kind: 'connected' } };
      return free();
    }
    case 'node': {
      const source = selected.length === 1 ? joinable(selected[0]) : undefined;
      if (source && source.type !== 'frame') {
        const [w, h] = size(built);
        const unit = boundsOf(selected[0].filter((e) => !isLinear(e)));
        const dir = set.joint.dir;
        const [x, y] = placeNext(unit, dir, w, h, elements);
        const add = moveTo(built, x, y);
        const main = mainOf(add);
        if (main) return { add: [...add, joinLine(source, main, set, undefined, dir)], patch: new Map(), into: { kind: 'connected' } };
        return { add, patch: new Map() };
      }
      const placed = centreAt(built, at);
      // a step dropped in a swimlane sits in the middle of the lane
      const lane = laneRowAt(elements, at);
      if (lane) {
        const [, h] = size(placed);
        return { add: moveTo(placed, boundsOf(placed).minX, lane.y + (lane.height - h) / 2), patch: new Map() };
      }
      return { add: placed, patch: new Map() };
    }
    default:
      return free();
  }
}

/* ---------- in the app ---------- */

/** The middle of the part of the board that's in view: not under a side panel or a sheet. */
export function visibleCenterWorld(): Point {
  const { viewport } = useStore.getState();
  let [l, r, b] = [0, window.innerWidth, window.innerHeight];
  const tp = 0;
  const panel = document.querySelector('.side-panel');
  if (panel) {
    const p = panel.getBoundingClientRect();
    if (p.width > window.innerWidth * 0.7) b = Math.min(b, p.top);
    else if (p.left > window.innerWidth / 2) r = Math.min(r, p.left);
    else l = Math.max(l, p.right);
  }
  return screenToWorld((l + r) / 2, (tp + b) / 2, viewport) as Point;
}

/** Applies a plan as one undo step and selects what was added. */
function commit(p: Plan) {
  const s = useStore.getState();
  s.record();
  const existing = s.elements.map((e) => (p.patch.has(e.id) ? { ...e, ...p.patch.get(e.id), version: e.version + 1 } : e));
  const frames = p.add.filter((e) => e.type === 'frame');
  const rest = p.add.filter((e) => e.type !== 'frame');
  // frames come first, in the order they were made (as addElements keeps them)
  const elements = [...existing.filter((e) => e.type === 'frame'), ...frames, ...existing.filter((e) => e.type !== 'frame'), ...rest];
  s.set({ elements: updateBoundArrows(elements), selectedIds: p.add.map((e) => e.id), tool: 'selection' });
}

/**
 * Places a part on the board: at a point it was dropped on, or (tapped, or chosen from the
 * keyboard) in the middle of the view. Reads out where it went.
 */
export async function placePart(item: PartItem, set: PartSet, at?: Point, how: How = at ? 'drop' : 'tap') {
  await loadIcons();
  const s = useStore.getState();
  if (s.viewOnly) return;
  const built = buildPart(item, s.style);
  const p = plan({ item, set, built, elements: s.elements, selectedIds: s.selectedIds, at: at ?? visibleCenterWorld(), how });
  commit(p);
  const name = partName(item);
  announce(
    p.into?.kind === 'column'
      ? t('parts.placedInColumn', { name, column: p.into.name || t('parts.column') })
      : p.into?.kind === 'connected'
        ? t('parts.placedConnected', { name })
        : p.into?.kind === 'between'
          ? t('parts.placedOnLifelines', { name })
          : t('parts.placed', { name }),
  );
}
