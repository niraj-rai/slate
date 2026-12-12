import dagre from '@dagrejs/dagre';
import type { Point, XElement } from '../types';
import { isLinear, mutate, normalizeLinear } from './element';
import { arrowLabelSize, center, getCommonBounds, updateBoundArrows } from './geometry';
import { diagramOf } from '../dsl/diagrams';
import { FLOW_SPACING, RANKDIR } from '../dsl/generate';
import type { LayoutDirection } from '../dsl/direction';

/**
 * Auto-layout for shapes drawn by hand and joined by arrows: the same Dagre layout diagrams from
 * code get (dsl/generate.ts), applied to what is on the board. Diagrams from code are laid out by
 * redrawing them from their code instead (lib/autoLayoutRun.ts).
 *
 * A unit of layout is a shape, or a whole group (its outermost group), which moves as one.
 * Frames, freehand strokes, locked elements and diagrams from code stay where they are.
 */

interface Unit {
  key: string;
  members: XElement[];
  w: number;
  h: number;
  minX: number;
  minY: number;
}

/** The unit an element belongs to: its outermost group, or itself. */
const unitKey = (e: XElement) => (e.groupIds.length ? `g:${e.groupIds[e.groupIds.length - 1]}` : e.id);

const canBeNode = (e: XElement) => !isLinear(e) && e.type !== 'frame' && e.type !== 'freedraw' && !diagramOf(e);

/** The ids auto-layout works on for a selection: the selected elements and the rest of their groups. */
export function expandSelection(elements: XElement[], selectedIds: string[]): Set<string> {
  const sel = new Set(selectedIds);
  const groups = new Set<string>();
  for (const e of elements) if (sel.has(e.id) && e.groupIds.length) groups.add(e.groupIds[e.groupIds.length - 1]);
  if (!groups.size) return sel;
  for (const e of elements) if (e.groupIds.length && groups.has(e.groupIds[e.groupIds.length - 1])) sel.add(e.id);
  return sel;
}

/** Every unit on the board, keyed; a group with a locked member or a diagram element can't move. */
function buildUnits(elements: XElement[]): Map<string, Unit> {
  const byKey = new Map<string, XElement[]>();
  for (const e of elements) {
    const k = unitKey(e);
    if (!byKey.has(k)) byKey.set(k, []);
    byKey.get(k)!.push(e);
  }
  const units = new Map<string, Unit>();
  for (const [key, members] of byKey) {
    if (members.some((e) => e.locked || diagramOf(e) || e.type === 'frame')) continue;
    if (!members.some(canBeNode)) continue;
    const b = getCommonBounds(members)!;
    units.set(key, { key, members, w: b.maxX - b.minX, h: b.maxY - b.minY, minX: b.minX, minY: b.minY });
  }
  return units;
}

interface Edge {
  arrow: XElement;
  from: string;
  to: string;
}

/** Connectors bound at both ends to two different units (a connector inside a group moves with it). */
function buildEdges(elements: XElement[], units: Map<string, Unit>): Edge[] {
  const unitOf = new Map<string, string>();
  for (const u of units.values()) for (const m of u.members) unitOf.set(m.id, u.key);
  const edges: Edge[] = [];
  for (const e of elements) {
    if (!isLinear(e) || e.locked || !e.startBinding || !e.endBinding) continue;
    const from = unitOf.get(e.startBinding.elementId);
    const to = unitOf.get(e.endBinding.elementId);
    if (!from || !to || from === to || unitOf.get(e.id) !== undefined) continue;
    edges.push({ arrow: e, from, to });
  }
  return edges;
}

/** The units in scope: those with a selected member, or (with nothing selected) every connected one. */
function unitsInScope(units: Map<string, Unit>, edges: Edge[], scope: Set<string> | null): Set<string> {
  const linked = new Set<string>();
  for (const e of edges) linked.add(e.from).add(e.to);
  if (!scope) return linked;
  const picked = new Set<string>();
  for (const u of units.values()) if (u.members.some((m) => scope.has(m.id))) picked.add(u.key);
  // one shape picked: lay out everything joined to it
  if (picked.size === 1) {
    const queue = [...picked];
    while (queue.length) {
      const k = queue.pop()!;
      for (const e of edges) {
        const other = e.from === k ? e.to : e.to === k ? e.from : null;
        if (other && !picked.has(other)) {
          picked.add(other);
          queue.push(other);
        }
      }
    }
  }
  return picked;
}

export interface ShapeLayout {
  elements: XElement[];
  /** Ids of the elements that moved or were redrawn. */
  moved: string[];
}

/**
 * Lays out the hand-drawn shapes in scope (selected ids, or the whole board when null) with Dagre,
 * top to bottom or left to right. The layout starts at the top-left corner of where the shapes were.
 * Connectors between them are redrawn straight (parallel ones fan out as curves) and stay bound.
 * Null when there is nothing to lay out (fewer than two shapes).
 */
export function layoutShapes(elements: XElement[], scope: Set<string> | null, dir: LayoutDirection): ShapeLayout | null {
  const all = buildUnits(elements);
  const allEdges = buildEdges(elements, all);
  const keys = unitsInScope(all, allEdges, scope);
  if (keys.size < 2) return null;
  const units = [...keys].map((k) => all.get(k)!);
  const edges = allEdges.filter((e) => keys.has(e.from) && keys.has(e.to));

  const g = new dagre.graphlib.Graph({ multigraph: true });
  g.setGraph({ rankdir: RANKDIR[dir], ...FLOW_SPACING, marginx: 0, marginy: 0 });
  g.setDefaultEdgeLabel(() => ({}));
  // in the order they read now, so shapes keep their order across a rank where they can
  const across = dir === 'down' ? (u: Unit) => [u.minY, u.minX] : (u: Unit) => [u.minX, u.minY];
  units.sort((a, b) => across(a)[0] - across(b)[0] || across(a)[1] - across(b)[1]);
  for (const u of units) g.setNode(u.key, { width: u.w, height: u.h });
  edges.forEach((e, i) => {
    const label = e.arrow.text ? arrowLabelSize(e.arrow.text, e.arrow.fontSize) : { width: 0, height: 0 };
    g.setEdge(e.from, e.to, { width: label.width, height: label.height, labelpos: 'c' }, `e${i}`);
  });
  dagre.layout(g);

  const before = { x: Math.min(...units.map((u) => u.minX)), y: Math.min(...units.map((u) => u.minY)) };
  const placed = units.map((u) => {
    const n = g.node(u.key);
    return { u, x: n.x - u.w / 2, y: n.y - u.h / 2 };
  });
  const after = { x: Math.min(...placed.map((p) => p.x)), y: Math.min(...placed.map((p) => p.y)) };
  const shift = new Map<string, Point>();
  for (const p of placed) {
    const dx = Math.round(p.x - after.x + before.x - p.u.minX);
    const dy = Math.round(p.y - after.y + before.y - p.u.minY);
    for (const m of p.u.members) shift.set(m.id, [dx, dy]);
  }

  const moved = new Set<string>();
  let next = elements.map((e) => {
    const d = shift.get(e.id);
    if (!d || (!d[0] && !d[1])) return e;
    moved.add(e.id);
    return mutate(e, { x: e.x + d[0], y: e.y + d[1] });
  });

  // connectors between units: straight from centre to centre (bindings then trim them to the
  // outlines); several between the same two shapes fan out so they don't lie on top of each other
  const byId = new Map(next.map((e) => [e.id, e]));
  const pair = (e: Edge) => (e.from < e.to ? `${e.from}\u0000${e.to}` : `${e.to}\u0000${e.from}`);
  const count = new Map<string, number>();
  for (const e of edges) count.set(pair(e), (count.get(pair(e)) ?? 0) + 1);
  const seen = new Map<string, number>();
  const rerouted = new Map<string, XElement>();
  for (const e of edges) {
    const arrow = byId.get(e.arrow.id)!;
    const a = byId.get(arrow.startBinding!.elementId)!;
    const b = byId.get(arrow.endBinding!.elementId)!;
    const ca = center(a);
    const cb = center(b);
    const n = count.get(pair(e))!;
    const i = seen.get(pair(e)) ?? 0;
    seen.set(pair(e), i + 1);
    let pts: Point[] = [ca, cb];
    let routing = arrow.routing;
    if (n > 1 && routing !== 'elbow') {
      const len = Math.hypot(cb[0] - ca[0], cb[1] - ca[1]) || 1;
      const sign = e.from < e.to ? 1 : -1;
      const off = (i - (n - 1) / 2) * 56 * sign || 28 * sign;
      pts = [ca, [(ca[0] + cb[0]) / 2 - ((cb[1] - ca[1]) / len) * off, (ca[1] + cb[1]) / 2 + ((cb[0] - ca[0]) / len) * off], cb];
      routing = 'curved';
    }
    rerouted.set(arrow.id, mutate(arrow, { ...normalizeLinear(arrow, pts), routing }));
    moved.add(arrow.id);
  }
  if (rerouted.size) next = next.map((e) => rerouted.get(e.id) ?? e);
  if (!moved.size) return { elements, moved: [] };
  next = updateBoundArrows(next, moved);
  // connectors from the moved shapes to ones that stayed were redrawn too
  const changed = next.filter((e, i) => e !== elements[i]).map((e) => e.id);
  return { elements: next, moved: changed };
}

/**
 * The way the hand-drawn shapes in scope already flow, read from their connectors: left to right
 * when the connectors run more across than down, top to bottom otherwise (and when there are none).
 */
export function shapesFlow(elements: XElement[], scope: Set<string> | null): LayoutDirection {
  const all = buildUnits(elements);
  const allEdges = buildEdges(elements, all);
  const keys = unitsInScope(all, allEdges, scope);
  let across = 0;
  let down = 0;
  for (const e of allEdges) {
    if (!keys.has(e.from) || !keys.has(e.to)) continue;
    const [a, b] = [all.get(e.from)!, all.get(e.to)!];
    across += Math.abs(b.minX + b.w / 2 - (a.minX + a.w / 2));
    down += Math.abs(b.minY + b.h / 2 - (a.minY + a.h / 2));
  }
  return across > down ? 'right' : 'down';
}
