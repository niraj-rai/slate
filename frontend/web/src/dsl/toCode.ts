import type { Arrowhead, Point, Theme, XElement } from '../types';
import { DEFAULT_THEME } from '../themes/themes';
import { NAMED_COLORS } from '../lib/constants';
import { getIcon } from '../icons/registry';
import type { Direction } from './parser';

/**
 * Shapes drawn on a board, written as diagram code: Canvas's own language (dsl/parser.ts) and a
 * Mermaid flowchart (or erDiagram). The other way round from generate.ts, so a diagram drawn by
 * hand can be edited, redrawn or shared as code.
 *
 *  - shapes, sticky notes and icons are nodes, named from their text (unique, and readable when the
 *    text is empty or repeats); their kind, colour and icon are properties
 *  - arrows and lines joined to two nodes are edges, their arrowheads the operator, their text the label
 *  - frames, and shapes that hold other shapes, are groups
 *  - the direction comes from which way the edges mostly run
 *  - entity tables (table shapes, or the ERD parts: a titled box with rows of fields) make an ERD,
 *    when every node is one
 * Text boxes, freehand drawing, pictures and mockups have no place in the code: they are counted
 * in `skipped` and left as they are.
 */

export type SkipReason = 'text' | 'freehand' | 'image' | 'mockup' | 'loose' | 'other';

export interface Conversion {
  kind: 'flowchart' | 'erd';
  /** Canvas diagram code. */
  code: string;
  /** The same diagram as Mermaid. */
  mermaid: string;
  nodes: number;
  edges: number;
  groups: number;
  /** What was left out, by reason; reasons with none are left out too. */
  skipped: Partial<Record<SkipReason, number>>;
  /** The elements the code stands for: redrawing from the code replaces exactly these. */
  used: string[];
  /** Each node's (or table's, or group's) name in the code and the element it came from. */
  sources: Map<string, string>;
  /** Each edge (`from\u0000to\u0000index`) and the arrow or line it came from. */
  edgeSources: Map<string, string>;
}

export interface ConvertOptions {
  /** Elements to leave out as mockups (wireframe and device parts). */
  isMockup?: (e: XElement) => boolean;
  /** The board's theme: its own diagram colours are the default, so they aren't written. */
  theme?: Theme;
}

interface Box {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

interface Node {
  el: XElement;
  name: string;
  label: string;
  attrs: [string, string][];
  /** Elements it stands for besides its own (an icon or text laid on it, an entity's parts). */
  extra: string[];
  box: Box;
  parent?: Group;
  entity?: Entity;
}

interface Group {
  el: XElement;
  name: string;
  label: string;
  color?: string;
  box: Box;
  parent?: Group;
}

interface Field {
  name: string;
  type: string;
  tags: string[];
}

interface Entity {
  fields: Field[];
}

interface Edge {
  el: XElement;
  from: Node | Group;
  to: Node | Group;
  start: boolean;
  end: boolean;
  dashed: boolean;
  label: string;
  color?: string;
  startHead: Arrowhead;
  endHead: Arrowhead;
}

const boxOf = (e: XElement): Box => ({ minX: e.x, minY: e.y, maxX: e.x + e.width, maxY: e.y + e.height });
const area = (b: Box) => (b.maxX - b.minX) * (b.maxY - b.minY);
const centre = (b: Box): Point => [(b.minX + b.maxX) / 2, (b.minY + b.maxY) / 2];
const inside = (p: Point, b: Box, pad = 0) => p[0] >= b.minX - pad && p[0] <= b.maxX + pad && p[1] >= b.minY - pad && p[1] <= b.maxY + pad;
/** `inner` lies wholly within `outer` (a pixel of slack for shapes drawn edge to edge). */
const contains = (outer: Box, inner: Box) => inner.minX >= outer.minX - 1 && inner.minY >= outer.minY - 1 && inner.maxX <= outer.maxX + 1 && inner.maxY <= outer.maxY + 1 && area(inner) < area(outer);

const SHAPES = new Set<XElement['type']>(['rectangle', 'ellipse', 'diamond', 'cylinder', 'triangle', 'sticky', 'icon', 'table']);
const CONNECTORS = new Set<XElement['type']>(['arrow', 'line']);
/** The node kinds the language has; a rectangle is the default and needs no `shape`. */
const SHAPE_PROP: Partial<Record<XElement['type'], string>> = { ellipse: 'ellipse', diamond: 'diamond', cylinder: 'cylinder', sticky: 'sticky', triangle: 'triangle' };
/** Names for shapes without text. Kept in English, like the language's keywords. */
const UNNAMED: Partial<Record<XElement['type'], string>> = {
  rectangle: 'Box',
  ellipse: 'Ellipse',
  diamond: 'Decision',
  cylinder: 'Database',
  triangle: 'Triangle',
  sticky: 'Note',
  icon: 'Icon',
  table: 'Table',
  frame: 'Group',
};

/** Words that start a line of the language, so a name beginning with one is written in quotes. */
const KEYWORD = /^(title|direction|edges|routing|animate|style|look|phases?|legend|participant|group|lane|pool|flowchart|flow|architecture|sequence|erd|swimlanes?|lanes)\b/i;

/** One line of text, without what would end a name or start a comment. */
const oneLine = (s: string) => s.replace(/\s+/g, ' ').replace(/\/\/+/g, '/').trim();

/** A node's name in the code: its text, less the characters the language reads as syntax. */
function cleanName(text: string): string {
  let s = oneLine(text)
    .replace(/[[\]{}",:<>]/g, '')
    .replace(/(^|\s)-+(?=\s|$)/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (s.length > 40) s = s.slice(0, 40).replace(/\s+\S*$/, '').trim() || s.slice(0, 40);
  return s;
}

/**
 * A label as a quoted property value. The parser reads ` > ` and the other operators as an edge
 * even in quotes, so a zero-width space keeps one in a label from being read so.
 */
const quoted = (s: string) => `"${oneLine(s).replace(/"/g, "'").replace(/(\s)(<-->|<--|-->|<>|--|>|<|-)(?=\s)/g, '$1\u200b$2')}"`;
/** A name as written in the code: in quotes when it would read as a keyword. */
const ref = (name: string) => (KEYWORD.test(name) ? `"${name}"` : name);

/* ---------- colours ---------- */

function hsl(hex: string): [number, number, number] | null {
  let h = hex.trim().toLowerCase();
  if (!/^#[0-9a-f]{3,8}$/.test(h)) return null;
  if (h.length === 4 || h.length === 5) h = `#${[...h.slice(1, 4)].map((c) => c + c).join('')}`;
  const r = parseInt(h.slice(1, 3), 16) / 255;
  const g = parseInt(h.slice(3, 5), 16) / 255;
  const b = parseInt(h.slice(5, 7), 16) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  if (!d) return [0, 0, l];
  const s = d / (1 - Math.abs(2 * l - 1));
  let hue = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  hue *= 60;
  if (hue < 0) hue += 360;
  return [hue, s, l];
}

const HUES = Object.entries(NAMED_COLORS)
  .filter(([name]) => !['gray', 'grey', 'black'].includes(name))
  .map(([name, [stroke]]) => [name, hsl(stroke)![0]] as const);

/** The named colour nearest a colour, by hue; none for greys, black, white and the like. */
export function colorName(hex: string | undefined): string | undefined {
  if (!hex || hex === 'transparent') return undefined;
  const c = hsl(hex);
  if (!c) return undefined;
  const [h, s, l] = c;
  if (s < 0.2 || l > 0.97 || l < 0.08) return undefined;
  let best: string | undefined;
  let dist = Infinity;
  for (const [name, hue] of HUES) {
    const d = Math.min(Math.abs(h - hue), 360 - Math.abs(h - hue));
    if (d < dist) {
      best = name;
      dist = d;
    }
  }
  return best;
}

/** An icon's name as the language writes it: the short one when that finds the same icon. */
function iconName(id: string): string {
  const short = id.split(':')[1];
  if (short && (id.startsWith('lucide:') || id.startsWith('si:'))) {
    try {
      if (getIcon(short)?.id === id) return short;
    } catch {
      /* the icons aren't loaded: the full id works too */
    }
  }
  return id;
}

/* ---------- entities (ERD tables) ---------- */

const KEYS = /^(pk|fk|uk|unique|primary|foreign|key|not|null|nn)$/i;

/** Rows of cells as fields: name, type, then keys. A heading row (name / type) is dropped. */
function fieldsOf(rows: string[][]): Field[] {
  const out: Field[] = [];
  for (const row of rows) {
    const cells = row.map((c) => oneLine(c)).filter(Boolean);
    if (!cells.length) continue;
    if (/^(field|column|name|attribute)s?$/i.test(cells[0]) && (!cells[1] || /^types?$/i.test(cells[1]))) continue;
    const word = (s: string) => s.replace(/[^\w()]+/g, '_').replace(/^_+|_+$/g, '');
    const [name, type = '', ...rest] = cells;
    const keyInType = KEYS.test(type) && !rest.length;
    const tags = (keyInType ? [type] : rest).flatMap((t) => t.split(/[\s,]+/)).map((t) => t.toLowerCase()).filter(Boolean);
    out.push({ name: word(name) || 'field', type: keyInType ? '' : word(type), tags });
  }
  return out;
}

/** A table shape as an entity: its first row the name when that row has one cell filled. */
function tableEntity(e: XElement): { name: string; fields: Field[] } | null {
  const rows = e.table?.rows ?? [];
  const cols = Math.max(0, ...rows.map((r) => r.filter((c) => c.trim()).length));
  if (rows.length < 2 || cols < 2 || cols > 5) return null;
  const filled = rows[0].filter((c) => c.trim());
  const [name, body] = filled.length === 1 ? [filled[0], rows.slice(1)] : [e.text, rows];
  const fields = fieldsOf(body);
  return fields.length ? { name, fields } : null;
}

/** A table shape that isn't an entity is a node named by its first filled cell. */
const tableLabel = (e: XElement) => e.text || (e.table?.rows.flat().find((c) => c.trim()) ?? '');

/**
 * Grouped elements that look like an entity (the ERD part, or an ERD drawn from code): a title box
 * across the top of a box the same width, the fields as rows of text in it or as lines of its text.
 */
function groupEntity(members: XElement[]): { head: XElement; name: string; fields: Field[] } | null {
  if (members.some((e) => e.type !== 'rectangle' && e.type !== 'text')) return null;
  const rects = members.filter((e) => e.type === 'rectangle');
  if (rects.length !== 2) return null;
  const [head, body] = rects[0].y <= rects[1].y ? rects : [rects[1], rects[0]];
  if (!oneLine(head.text) || head.text.includes('\n')) return null;
  if (Math.abs(head.x - body.x) > 4 || Math.abs(head.width - body.width) > 4) return null;
  const others = members.filter((e) => e !== head && e !== body);
  if (others.some((e) => e.y + e.height / 2 < head.y + head.height / 2)) return null;
  let rows: string[][];
  if (body.text.trim()) rows = body.text.split('\n').map((l) => l.trim().split(/\s+/));
  else {
    rows = [];
    let rowY = -Infinity;
    for (const t of others.filter((e) => e.text.trim()).sort((a, b) => a.y - b.y || a.x - b.x)) {
      if (Math.abs(t.y - rowY) > 8) {
        rows.push([]);
        rowY = t.y;
      }
      rows[rows.length - 1].push(t.text);
    }
  }
  const fields = fieldsOf(rows);
  return fields.length ? { head, name: head.text, fields } : null;
}

/* ---------- the conversion ---------- */

export function toCode(elements: XElement[], opts: ConvertOptions = {}): Conversion {
  const theme = opts.theme ?? DEFAULT_THEME;
  const plain = new Set([...theme.diagram.node, ...theme.diagram.group, theme.diagram.edge].map((c) => c.toLowerCase()));
  /** A colour's name, unless it is one the theme draws diagrams in anyway. */
  const named = (hex: string | undefined) => (hex && plain.has(hex.toLowerCase()) ? undefined : colorName(hex));
  const shapeColor = (e: XElement) => named(e.strokeColor) ?? named(e.backgroundColor);
  const skipped: Partial<Record<SkipReason, number>> = {};
  const skip = (r: SkipReason, n = 1) => (skipped[r] = (skipped[r] ?? 0) + n);
  const used = new Set<string>();
  const names = new Set<string>();
  const unnamed = new Map<string, number>();

  /** A unique name for text (or for a shape of `type` without text). */
  const nameFor = (text: string, type: XElement['type'], fixed?: string): string => {
    let base = fixed ? cleanName(fixed) : cleanName(text);
    if (!base) {
      const word = UNNAMED[type] ?? 'Shape';
      let n = (unnamed.get(word) ?? 0) + 1;
      while (names.has(`${word} ${n}`)) n++;
      unnamed.set(word, n);
      base = `${word} ${n}`;
    }
    let name = base;
    for (let i = 2; names.has(name.toLowerCase()); i++) name = `${base} ${i}`;
    names.add(name.toLowerCase());
    return name;
  };

  const mockups = elements.filter((e) => opts.isMockup?.(e));
  if (mockups.length) skip('mockup', new Set(mockups.map((e) => e.groupIds[e.groupIds.length - 1] ?? e.id)).size);
  const mockupIds = new Set(mockups.map((e) => e.id));
  const pool = elements.filter((e) => !mockupIds.has(e.id));

  // entities from grouped parts first: their boxes would otherwise read as a group holding a box
  const entityParts = new Map<string, { head: XElement; name: string; fields: Field[]; members: XElement[] }>();
  const byGroup = new Map<string, XElement[]>();
  for (const e of pool) {
    const g = e.groupIds[e.groupIds.length - 1];
    if (g) byGroup.set(g, [...(byGroup.get(g) ?? []), e]);
  }
  for (const [g, members] of byGroup) {
    const ent = groupEntity(members);
    if (ent) entityParts.set(g, { ...ent, members });
  }
  const inEntity = new Map<string, string>();
  for (const [g, ent] of entityParts) for (const m of ent.members) inEntity.set(m.id, g);

  const nodes: Node[] = [];
  const nodeOf = new Map<string, Node>();
  const frames: XElement[] = [];
  const connectors: XElement[] = [];
  const texts: XElement[] = [];
  const icons: XElement[] = [];
  let legend = false;

  for (const [, ent] of entityParts) {
    const box = ent.members.map(boxOf).reduce((a, b) => ({ minX: Math.min(a.minX, b.minX), minY: Math.min(a.minY, b.minY), maxX: Math.max(a.maxX, b.maxX), maxY: Math.max(a.maxY, b.maxY) }));
    const n: Node = { el: ent.head, name: '', label: oneLine(ent.name), attrs: [], extra: ent.members.filter((m) => m !== ent.head).map((m) => m.id), box, entity: { fields: ent.fields } };
    const c = shapeColor(ent.head);
    if (c) n.attrs.push(['color', c]);
    nodes.push(n);
    for (const m of ent.members) nodeOf.set(m.id, n);
  }

  for (const e of pool) {
    if (inEntity.has(e.id)) continue;
    if (CONNECTORS.has(e.type)) connectors.push(e);
    else if (e.type === 'frame') frames.push(e);
    else if (e.type === 'text') texts.push(e);
    else if (e.type === 'freedraw') skip('freehand');
    else if (e.type === 'image') skip('image');
    else if (e.type === 'legend') legend = true;
    else if (e.type === 'icon') icons.push(e);
    else if (SHAPES.has(e.type)) {
      const ent = e.type === 'table' ? tableEntity(e) : null;
      const n: Node = { el: e, name: '', label: oneLine(ent ? ent.name : e.type === 'table' ? tableLabel(e) : e.text), attrs: [], extra: [], box: boxOf(e), ...(ent ? { entity: { fields: ent.fields } } : {}) };
      nodes.push(n);
      nodeOf.set(e.id, n);
    } else skip('other');
  }

  // shapes that hold other shapes are groups, as frames are; the rest are nodes
  const groups: Group[] = [];
  const groupOf = new Map<string, Group>();
  const holds = (outer: Node) => !outer.entity && outer.el.type !== 'icon' && outer.el.type !== 'sticky' && nodes.some((n) => n !== outer && contains(outer.box, n.box));
  for (const n of [...nodes]) {
    if (!holds(n)) continue;
    const g: Group = { el: n.el, name: '', label: n.label, color: shapeColor(n.el), box: n.box };
    groups.push(g);
    groupOf.set(n.el.id, g);
    nodes.splice(nodes.indexOf(n), 1);
    nodeOf.delete(n.el.id);
  }
  for (const f of frames) {
    const box = boxOf(f);
    const any = nodes.some((n) => contains(box, n.box) || inside(centre(n.box), box)) || groups.some((g) => g.el !== f && contains(box, g.box));
    if (!any) {
      skip('other');
      continue;
    }
    const g: Group = { el: f, name: '', label: oneLine(f.name ?? ''), color: named(f.strokeColor), box };
    groups.push(g);
    groupOf.set(f.id, g);
  }
  // each node and group in the smallest group around it
  const smallest = (b: Box, self?: Group) =>
    groups.filter((g) => g !== self && (contains(g.box, b) || (g.el.type === 'frame' && inside(centre(b), g.box) && area(b) < area(g.box)))).sort((a, b2) => area(a.box) - area(b2.box))[0];
  for (const g of groups) g.parent = smallest(g.box, g);
  for (const n of nodes) n.parent = smallest(n.box);

  // an icon or a text laid on a shape is that shape's icon or text; others stand alone or are left out
  const onto = (e: XElement) => nodes.filter((n) => n.el.type !== 'icon' && !n.entity && inside(centre(boxOf(e)), n.box)).sort((a, b) => area(a.box) - area(b.box))[0];
  for (const ic of icons) {
    const host = onto(ic);
    if (host && !host.el.icon && ic.icon && !host.extra.some((id) => icons.some((i) => i.id === id))) {
      host.extra.push(ic.id);
      host.attrs.push(['icon', iconName(ic.icon.id)]);
      continue;
    }
    const n: Node = { el: ic, name: '', label: oneLine(ic.text), attrs: [], extra: [], box: boxOf(ic) };
    n.parent = smallest(n.box);
    nodes.push(n);
    nodeOf.set(ic.id, n);
  }
  for (const t of texts) {
    const host = t.text.trim() ? onto(t) : undefined;
    if (host && !host.label) {
      host.label = oneLine(t.text);
      host.extra.push(t.id);
    } else skip('text');
  }

  // properties, then names: groups first (outermost first), then nodes, in reading order
  // rows 40px tall, left to right in each, so shapes drawn roughly in line keep their order
  const reading = <T extends { box: Box }>(a: T, b: T) => Math.round(a.box.minY / 40) - Math.round(b.box.minY / 40) || a.box.minX - b.box.minX;
  const depth = (g: Group | undefined): number => (g ? 1 + depth(g.parent) : 0);
  groups.sort((a, b) => depth(a) - depth(b) || reading(a, b));
  nodes.sort(reading);
  for (const g of groups) {
    const fixed = typeof g.el.meta?.group === 'string' ? g.el.meta.group : undefined;
    g.name = nameFor(g.label, 'frame', fixed);
  }
  for (const n of nodes) {
    const e = n.el;
    const fixed = typeof e.meta?.node === 'string' ? e.meta.node : typeof e.meta?.table === 'string' ? e.meta.table : undefined;
    n.name = nameFor(n.label, e.type, fixed);
    if (n.entity) continue;
    const shape = SHAPE_PROP[e.type];
    if (shape) n.attrs.unshift(['shape', shape]);
    if (e.icon && !n.attrs.some(([k]) => k === 'icon')) n.attrs.push(['icon', iconName(e.icon.id)]);
    const c = e.type === 'sticky' ? undefined : e.type === 'icon' ? named(e.strokeColor) : shapeColor(e);
    if (c && !(e.icon && e.useBrandColor)) n.attrs.push(['color', c]);
  }

  // connectors: joined at both ends (by their bindings, or an end lying on a node) are edges
  const ends = new Map<string, Node | Group>();
  nodes.forEach((n) => [n.el.id, ...n.extra].forEach((id) => ends.set(id, n)));
  for (const [id, n] of nodeOf) ends.set(id, n);
  groups.forEach((g) => ends.set(g.el.id, g));
  const endAt = (e: XElement, which: 0 | 1): Node | Group | undefined => {
    const binding = which === 0 ? e.startBinding : e.endBinding;
    if (binding) return ends.get(binding.elementId);
    const pts = e.points ?? [];
    const p = pts[which === 0 ? 0 : pts.length - 1];
    if (!p) return undefined;
    const at: Point = [e.x + p[0], e.y + p[1]];
    const hit = nodes.filter((n) => inside(at, n.box, 16)).sort((a, b) => area(a.box) - area(b.box))[0];
    return hit ?? groups.filter((g) => inside(at, g.box, 4)).sort((a, b) => area(a.box) - area(b.box))[0];
  };
  const edges: Edge[] = [];
  for (const c of connectors) {
    const from = endAt(c, 0);
    const to = endAt(c, 1);
    if (!from || !to) {
      skip('loose');
      continue;
    }
    const startHead = c.startArrowhead ?? 'none';
    const endHead = c.endArrowhead ?? (c.type === 'arrow' ? 'arrow' : 'none');
    edges.push({
      el: c,
      from,
      to,
      start: startHead !== 'none',
      end: endHead !== 'none',
      dashed: c.strokeStyle !== 'solid',
      label: oneLine(c.text).replace(/[[\]]/g, ''),
      color: named(c.strokeColor),
      startHead,
      endHead,
    });
  }

  const allEntities = nodes.length > 0 && nodes.every((n) => n.entity) && !groups.length;
  const kind: Conversion['kind'] = allEntities ? 'erd' : 'flowchart';
  const direction = inferDirection(nodes, edges);

  // what the code stands for
  const sources = new Map<string, string>();
  for (const n of nodes) {
    used.add(n.el.id);
    n.extra.forEach((id) => used.add(id));
    sources.set(n.name, n.el.id);
  }
  for (const g of groups) {
    used.add(g.el.id);
    sources.set(g.name, g.el.id);
  }
  const edgeSources = new Map<string, string>();
  edges.forEach((e, i) => {
    used.add(e.el.id);
    edgeSources.set(`${e.from.name}\u0000${e.to.name}\u0000${i}`, e.el.id);
  });

  const out = kind === 'erd' ? erdCode(nodes, edges, direction) : flowCode(nodes, groups, edges, direction, legend);
  const mermaid = kind === 'erd' ? erdMermaid(nodes, edges) : flowMermaid(nodes, groups, edges, direction);
  return { kind, code: out, mermaid, nodes: nodes.length, edges: edges.length, groups: groups.length, skipped, used: [...used], sources, edgeSources };
}

/** The way the edges mostly run, or the drawing's longer side when there are none. */
export function inferDirection(nodes: { box: Box }[], edges: { from: { box: Box }; to: { box: Box }; start: boolean; end: boolean }[]): Direction {
  let dx = 0;
  let dy = 0;
  let sx = 0;
  let sy = 0;
  for (const e of edges) {
    if (e.from === e.to) continue;
    const [ax, ay] = centre(e.from.box);
    const [bx, by] = centre(e.to.box);
    // an edge with its only arrowhead at the start runs the other way
    const sign = e.start && !e.end ? -1 : 1;
    dx += Math.abs(bx - ax);
    dy += Math.abs(by - ay);
    sx += (bx - ax) * sign;
    sy += (by - ay) * sign;
  }
  if (dx || dy) {
    if (dx >= dy) return sx < 0 ? 'left' : 'right';
    return sy < 0 ? 'up' : 'down';
  }
  if (nodes.length < 2) return 'right';
  const xs = nodes.map((n) => centre(n.box)[0]);
  const ys = nodes.map((n) => centre(n.box)[1]);
  return Math.max(...xs) - Math.min(...xs) >= Math.max(...ys) - Math.min(...ys) ? 'right' : 'down';
}

/* ---------- Canvas code ---------- */

const OPS: Record<string, string> = { '00': '-', '01': '>', '10': '<', '11': '<>' };

function flowCode(nodes: Node[], groups: Group[], edges: Edge[], direction: Direction, legend: boolean): string {
  const lines = ['flowchart', `direction ${direction}`, ''];
  const nodeLine = (n: Node) => {
    const attrs = [...n.attrs];
    if (n.label !== n.name) attrs.unshift(['label', quoted(n.label)]);
    return `${ref(n.name)}${attrs.length ? ` [${attrs.map(([k, v]) => `${k}: ${v}`).join(', ')}]` : ''}`;
  };
  const emit = (parent: Group | undefined, indent: string) => {
    for (const n of nodes) if (n.parent === parent) lines.push(indent + nodeLine(n));
    for (const g of groups) {
      if (g.parent !== parent) continue;
      const attrs: string[] = [];
      if (g.color) attrs.push(`color: ${g.color}`);
      if (g.label !== g.name) attrs.push(`label: ${quoted(g.label)}`);
      lines.push(`${indent}group ${ref(g.name)}${attrs.length ? ` [${attrs.join(', ')}]` : ''} {`);
      emit(g, `${indent}  `);
      lines.push(`${indent}}`);
    }
  };
  emit(undefined, '');
  if (edges.length) lines.push('');
  for (const e of edges) {
    const op = OPS[`${+e.start}${+e.end}`];
    const dashedOp = e.dashed ? (op === '-' ? '--' : op === '>' ? '-->' : op === '<' ? '<--' : '<-->') : op;
    const props = e.color ? ` [color: ${e.color}]` : '';
    const label = e.label || props ? `: ${e.label}${props}` : '';
    lines.push(`${ref(e.from.name)} ${dashedOp} ${ref(e.to.name)}${label}`);
  }
  if (legend) lines.push('', 'legend auto');
  return lines.join('\n').replace(/\n{3,}/g, '\n\n').trim() + '\n';
}

const tableName = (n: Node) => n.name.replace(/[^\w]+/g, '_').replace(/^_+|_+$/g, '') || 'table';

/** Crow's feet mark the "many" end; `from < to` is one to many in the language. */
const many = (h: Arrowhead) => h === 'crowfoot';

function erdCode(nodes: Node[], edges: Edge[], direction: Direction): string {
  const lines = ['erd', `direction ${direction}`, ''];
  const names = new Map<Node, string>();
  const taken = new Set<string>();
  for (const n of nodes) {
    let name = tableName(n);
    for (let i = 2; taken.has(name.toLowerCase()); i++) name = `${tableName(n)}_${i}`;
    taken.add(name.toLowerCase());
    names.set(n, name);
    const attrs = n.attrs.map(([k, v]) => `${k}: ${v}`);
    if (n.label && n.label !== name) attrs.push(`label: ${quoted(n.label)}`);
    lines.push(`${name}${attrs.length ? ` [${attrs.join(', ')}]` : ''} {`);
    for (const f of n.entity!.fields) lines.push(`  ${[f.name, f.type || (f.tags.length ? 'any' : ''), ...f.tags].filter(Boolean).join(' ')}`);
    lines.push('}');
  }
  if (edges.length) lines.push('');
  for (const e of edges) {
    const toMany = many(e.endHead);
    const fromMany = many(e.startHead);
    const op = toMany && fromMany ? '<>' : toMany ? '<' : fromMany ? '>' : '-';
    const dashedOp = e.dashed ? (op === '-' ? '--' : op === '>' ? '-->' : op === '<' ? '<--' : '<-->') : op;
    lines.push(`${names.get(e.from as Node)} ${dashedOp} ${names.get(e.to as Node)}${e.label ? `: ${e.label}` : ''}`);
  }
  return lines.join('\n').trim() + '\n';
}

/* ---------- Mermaid ---------- */

const mq = (s: string) => `"${oneLine(s).replace(/"/g, '#quot;')}"`;
const MERMAID_DIR: Record<Direction, string> = { right: 'LR', left: 'RL', down: 'TD', up: 'BT' };

function flowMermaid(nodes: Node[], groups: Group[], edges: Edge[], direction: Direction): string {
  const lines = [`flowchart ${MERMAID_DIR[direction]}`];
  const ids = new Map<Node | Group, string>();
  nodes.forEach((n, i) => ids.set(n, `n${i + 1}`));
  groups.forEach((g, i) => ids.set(g, `g${i + 1}`));
  const styles: string[] = [];
  const nodeLine = (n: Node) => {
    const label = mq(n.label);
    const type = n.el.type;
    const body = type === 'ellipse' ? `((${label}))` : type === 'diamond' ? `{${label}}` : type === 'cylinder' ? `[(${label})]` : `[${label}]`;
    const color = n.attrs.find(([k]) => k === 'color')?.[1];
    if (color && NAMED_COLORS[color]) styles.push(`  style ${ids.get(n)} stroke:${NAMED_COLORS[color][0]},fill:${NAMED_COLORS[color][1]}`);
    return `${ids.get(n)}${body}`;
  };
  const emit = (parent: Group | undefined, indent: string) => {
    for (const n of nodes) if (n.parent === parent) lines.push(indent + nodeLine(n));
    for (const g of groups) {
      if (g.parent !== parent) continue;
      lines.push(`${indent}subgraph ${ids.get(g)}[${mq(g.label || g.name)}]`);
      emit(g, `${indent}  `);
      lines.push(`${indent}end`);
      if (g.color && NAMED_COLORS[g.color]) styles.push(`  style ${ids.get(g)} stroke:${NAMED_COLORS[g.color][0]},fill:${NAMED_COLORS[g.color][1]}`);
    }
  };
  emit(undefined, '  ');
  for (const e of edges) {
    // Mermaid has no arrowhead at the start alone: the edge is written the other way round
    const flip = e.start && !e.end;
    const [a, b] = flip ? [e.to, e.from] : [e.from, e.to];
    const both = e.start && e.end;
    const head = e.start || e.end;
    const link = e.dashed ? `${both ? '<' : ''}-.-${head ? '>' : ''}` : `${both ? '<' : ''}--${head ? '>' : '-'}`;
    lines.push(`  ${ids.get(a)} ${link}${e.label ? `|${mq(e.label)}|` : ''} ${ids.get(b)}`);
  }
  return [...lines, ...styles].join('\n') + '\n';
}

function erdMermaid(nodes: Node[], edges: Edge[]): string {
  const lines = ['erDiagram'];
  const names = new Map<Node, string>();
  const taken = new Set<string>();
  for (const n of nodes) {
    let name = tableName(n);
    for (let i = 2; taken.has(name.toLowerCase()); i++) name = `${tableName(n)}_${i}`;
    taken.add(name.toLowerCase());
    names.set(n, name);
    const fields = n.entity!.fields;
    if (!fields.length) {
      lines.push(`  ${name} {`, '  }');
      continue;
    }
    lines.push(`  ${name} {`);
    for (const f of fields) {
      const keys = f.tags.map((t) => (t === 'pk' || t === 'primary' ? 'PK' : t === 'fk' || t === 'foreign' ? 'FK' : t === 'uk' || t === 'unique' ? 'UK' : '')).filter(Boolean);
      lines.push(`    ${f.type || 'string'} ${f.name}${keys.length ? ` ${[...new Set(keys)].join(', ')}` : ''}`);
    }
    lines.push('  }');
  }
  for (const e of edges) {
    const left = many(e.startHead) ? '}o' : '||';
    const right = many(e.endHead) ? 'o{' : '||';
    lines.push(`  ${names.get(e.from as Node)} ${left}${e.dashed ? '..' : '--'}${right} ${names.get(e.to as Node)} : ${mq(e.label)}`);
  }
  return lines.join('\n') + '\n';
}

/** The most hand-drawn elements read for Copilot: past that the board is described element by element only. */
const MOST_READ = 600;
let lastRead: { elements: XElement[]; code: string | null } | null = null;

/**
 * The shapes on a board that weren't drawn from code, as Canvas code, for Copilot to read a
 * hand-drawn diagram by; null when they hold no connected diagram (no edge) or there are too many.
 */
export function handDrawnCode(elements: XElement[], theme?: Theme): string | null {
  if (lastRead?.elements === elements) return lastRead.code;
  const drawn = elements.filter((e) => e.meta?.source !== 'code');
  let code: string | null = null;
  if (drawn.length <= MOST_READ && drawn.some((e) => CONNECTORS.has(e.type))) {
    const conv = toCode(drawn, { theme });
    if (conv.edges) code = conv.code;
  }
  lastRead = { elements, code };
  return code;
}
