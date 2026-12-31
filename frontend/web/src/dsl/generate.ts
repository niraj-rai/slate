import dagre from '@dagrejs/dagre';
import type { Arrowhead, FontFamily, Point, XElement } from '../types';
import { createElement, newId, normalizeLinear } from '../lib/element';
import { arrowLabelSize, updateBoundArrows } from '../lib/geometry';
import { DEFAULT_STYLE, NAMED_COLORS } from '../lib/constants';
import { loadFonts } from '../lib/fonts';
import { measureText } from '../lib/text';
import { labelContent, labelPad } from '../render/labelSize';
import { getIcon, loadIcons } from '../icons/registry';
import { parseDiagram, type Attrs, type Diagram, type EdgeDef, type NodeDef, type ParseError, type SeqBlockKind, type SeqStep } from './parser';
import { isMermaid } from './mermaid-detect';
import { DEFAULT_THEME } from '../themes/themes';
import type { Theme } from '../types';
import { t } from '../i18n';
import { animationFromAttrs } from '../lib/animation';
import { planAutoAnimate } from '../lib/autoAnimate';
import type { LegendItem, LegendMarker, StrokeStyle } from '../types';
import { generateLegendItems, legendItem, newLegendData } from '../lib/legend';

/** An edge's animation from its properties (`A > B: [animate: flow]`). */
const edgeAnim = (e: EdgeDef) => animationFromAttrs(e.attrs ?? {}, true);

export interface GenerateResult {
  elements: XElement[];
  errors: ParseError[];
  kind: Diagram['kind'];
  source?: 'xdraw' | 'mermaid';
  note?: string;
}

interface Look {
  roughness: number;
  font: FontFamily;
  head: Arrowhead;
}

/** Board theme used for default diagram colours (set per generation). */
let theme: Theme = DEFAULT_THEME;

function colors(attrs: Attrs, fallback: [string, string] = theme.diagram.node): [string, string] {
  const c = attrs.color?.toLowerCase();
  if (!c) return fallback;
  if (NAMED_COLORS[c]) return NAMED_COLORS[c];
  if (/^#[0-9a-f]{3,8}$/i.test(c)) return [c, theme.diagram.node[1]];
  return fallback;
}

/** Line colour of an edge: its own `color` or the theme's edge colour. */
const edgeColor = (e: EdgeDef) => (e.color ? colors({ color: e.color }, [theme.diagram.edge, ''])[0] : theme.diagram.edge);

const base = (look: Look) => ({
  ...DEFAULT_STYLE,
  roughness: look.roughness,
  fontFamily: look.font,
  fontSize: 16,
  fillStyle: 'solid' as const,
  strokeWidth: look.roughness ? 2 : 1.5,
  strokeColor: theme.diagram.node[0],
});

const tag = (el: XElement): XElement => ({ ...el, meta: { ...(el.meta ?? {}), source: 'code' } });

/** Resolves an edge's arrowheads; explicit heads win, 'triangle' follows the current look. */
function heads(e: EdgeDef, look: Look): { startArrowhead: Arrowhead; endArrowhead: Arrowhead } {
  const fix = (h: Arrowhead) => (h === 'triangle' ? look.head : h);
  return {
    startArrowhead: e.startHead ? fix(e.startHead) : e.startArrow ? look.head : 'none',
    endArrowhead: e.endHead ? fix(e.endHead) : e.endArrow ? look.head : 'none',
  };
}

function arrow(look: Look, from: XElement, to: XElement, opts: Partial<XElement> = {}): XElement {
  const a: Point = [from.x + from.width / 2, from.y + from.height / 2];
  const b: Point = [to.x + to.width / 2, to.y + to.height / 2];
  const el = createElement('arrow', { fontSize: 14, strokeColor: theme.diagram.edge, ...opts }, { ...base(look), endArrowhead: look.head, startArrowhead: 'none' });
  return tag({
    ...el,
    ...normalizeLinear(el, [a, b]),
    startBinding: { elementId: from.id },
    endBinding: { elementId: to.id },
  });
}

function nodeSize(name: string, attrs: Attrs, hasIcon: boolean, font: FontFamily): [number, number] {
  const label = attrs.label ?? name;
  const m = measureText(label, 16, font);
  let w = Math.max(120, Math.min(260, m.width + 40));
  let h = hasIcon ? 92 : 56;
  const wraps = m.width + 40 > 260 ? Math.ceil((m.width + 40) / 260 - 1) : 0;
  // a label of several lines (`\n`, Mermaid's <br>, a C4 element's name, kind and description) is as tall
  // as its lines, plus any it wraps onto
  h += 20 * (label.split('\n').length - 1) + 20 * wraps;
  h = Math.max(h, Math.round(m.height + 20 * wraps + (hasIcon ? 66 : 30)));
  const shape = attrs.shape;
  if (shape === 'start' || shape === 'end') return [28, 28];
  if (shape === 'bar') return [100, 10];
  if (shape === 'diamond') {
    w *= 1.4;
    h = Math.max(h * 1.5, 90);
  } else if (shape === 'circle') {
    // a circle is as wide as it is tall, just big enough for a short label
    const r = Math.max(h, Math.round(m.width + 24));
    return [r, r];
  } else if (shape === 'ellipse' || shape === 'oval') w *= 1.15;
  else if (shape === 'cylinder' || shape === 'database') h += 24;
  return [Math.round(w), Math.round(h)];
}

/** The box for a node: its shape, size, colours and icon (placed at 0,0). */
function nodeElement(n: NodeDef, look: Look): XElement {
  const icon = n.attrs.icon ? getIcon(n.attrs.icon) : null;
  const [w, h] = nodeSize(n.name, n.attrs, !!icon, look.font);
  const shapeMap: Record<string, XElement['type']> = {
    ellipse: 'ellipse', circle: 'ellipse', oval: 'ellipse', diamond: 'diamond', rhombus: 'diamond', cylinder: 'cylinder', database: 'cylinder', sticky: 'sticky', note: 'sticky',
    start: 'ellipse', end: 'ellipse', bar: 'rectangle',
  };
  const shapeName = n.attrs.shape?.toLowerCase() ?? '';
  const type = shapeMap[shapeName] ?? 'rectangle';
  const marker = shapeName === 'start' || shapeName === 'end' || shapeName === 'bar';
  let [stroke, fill] = colors(n.attrs);
  if (marker) fill = stroke;
  const el = tag(
    createElement(
      type,
      {
        width: w,
        height: h,
        text: marker ? '' : n.attrs.label ?? n.name,
        strokeWidth: shapeName === 'end' ? 4 : undefined,
        roundness: shapeName === 'bar' ? false : undefined,
        icon,
        useBrandColor: !!icon?.brandColor && !n.attrs.color,
        strokeColor: stroke,
        backgroundColor: type === 'sticky' ? '#fff3bf' : fill,
        // notes in a diagram use the diagram's text size, and are wide enough to read as a note
        ...(type === 'sticky' ? { fontSize: 16, width: Math.max(w, 220) } : {}),
        animation: animationFromAttrs(n.attrs, false),
        meta: { source: 'code', node: n.name },
      },
      base(look),
    ),
  );
  // a label that wraps to more lines than the estimate allowed makes its box taller
  if (!marker && el.text) {
    const need = Math.ceil(labelContent(el).height + labelPad(el) * 2 + (type === 'diamond' ? 36 : type === 'cylinder' ? 24 : 8));
    if (need > el.height) el.height = need;
    if (shapeName === 'circle') el.width = el.height = Math.max(el.width, el.height);
  }
  return el;
}

const LEGEND_SHAPES: Record<string, LegendMarker> = {
  rectangle: 'rectangle', rect: 'rectangle', box: 'rectangle', process: 'rectangle', ellipse: 'ellipse', circle: 'ellipse', oval: 'ellipse', start: 'ellipse', end: 'ellipse',
  diamond: 'diamond', rhombus: 'diamond', decision: 'diamond', triangle: 'triangle', cylinder: 'cylinder', database: 'cylinder', db: 'cylinder', sticky: 'sticky', note: 'sticky',
  dot: 'dot', swatch: 'swatch', color: 'swatch', colour: 'swatch', line: 'line', icon: 'icon',
};
const yes = (v: string | undefined) => !!v && /^(yes|true|on|1)$/i.test(v);

/** A legend row from code: its indicator from `shape`, `line` or `icon`, its colours from `color`. */
function legendRow(it: { name: string; attrs: Attrs; desc?: string }): LegendItem {
  const a = it.attrs;
  const [stroke, fill] = colors(a);
  const line = a.line?.toLowerCase();
  const dash: StrokeStyle | undefined = line === 'dashed' || line === 'dotted' || line === 'solid' ? line : line ? 'solid' : undefined;
  const icon = a.icon ? getIcon(a.icon) : null;
  const marker: LegendMarker = icon ? 'icon' : line || a.arrow ? 'line' : (LEGEND_SHAPES[a.shape?.toLowerCase() ?? ''] ?? 'swatch');
  const rest: Partial<LegendItem> = { ...(it.desc ? { desc: it.desc } : {}) };
  if (marker === 'line') return legendItem('line', it.name, { ...rest, stroke: a.color ? stroke : theme.diagram.edge, dash: dash ?? 'solid', ...(yes(a.arrow) || line === 'arrow' ? { head: true } : {}) });
  if (marker === 'icon') return legendItem('icon', it.name, { ...rest, stroke, ...(icon ? { icon } : {}) });
  return legendItem(marker, it.name, { ...rest, fill: marker === 'sticky' ? '#fff3bf' : fill, stroke });
}

/** The diagram's legend, beside it: right of it, or below it when its items run side by side. */
function legendElement(d: Diagram, elements: XElement[], look: Look): XElement | null {
  const def = d.legend!;
  const a = def.attrs;
  const items = [...(def.auto ? generateLegendItems(elements) : []), ...def.items.map(legendRow)];
  if (!items.length) return null;
  const layout = /^(horizontal|row|across)$/i.test(a.layout ?? '') ? 'horizontal' : 'vertical';
  const detail = /^(detailed|full|descriptions?)$/i.test(a.detail ?? a.style ?? '') ? 'detailed' : /^compact$/i.test(a.detail ?? a.style ?? '') ? 'compact' : def.items.some((i) => i.desc) ? 'detailed' : 'compact';
  const boxed = !/^(off|no|none|false|plain)$/i.test(a.box ?? a.background ?? '');
  const data = newLegendData(items, { layout, detail, boxed, title: a.title ?? a.label ?? t('legend.defaultTitle') });
  if (/^(none|off|)$/i.test(a.title ?? 'x')) delete data.title;
  const el = createElement('legend', { legend: data, fontFamily: look.font, strokeColor: theme.diagram.node[0], backgroundColor: '#ffffff' });
  const minX = Math.min(...elements.map((e) => e.x));
  const minY = Math.min(...elements.map((e) => e.y));
  const maxX = Math.max(...elements.map((e) => e.x + e.width));
  const maxY = Math.max(...elements.map((e) => e.y + e.height));
  const where = (a.position ?? (layout === 'horizontal' ? 'bottom' : 'right')).toLowerCase();
  const GAP = 48;
  const at: Record<string, [number, number]> = {
    right: [maxX + GAP, minY],
    left: [minX - GAP - el.width, minY],
    bottom: [minX, maxY + GAP],
    top: [minX, minY - GAP - el.height],
  };
  const [x, y] = at[where] ?? at.right;
  return tag({ ...el, x, y });
}

/** Edges with their index, last first: the order to give dagre so siblings come out in written order. */
function inWrittenOrder<T>(edges: T[]): [T, number][] {
  return edges.map((e, i) => [e, i] as [T, number]).reverse();
}

/** Dagre's name for each direction, and the spacing flowcharts use (auto-layout lays shapes out the same way). */
export const RANKDIR = { right: 'LR', left: 'RL', down: 'TB', up: 'BT' } as const;
export const FLOW_SPACING = { nodesep: 50, ranksep: 90 } as const;

function generateFlowchart(d: Diagram, look: Look): XElement[] {
  const g = new dagre.graphlib.Graph({ compound: true, multigraph: true });
  g.setGraph({ rankdir: RANKDIR[d.direction], ...FLOW_SPACING, marginx: 0, marginy: 0 });
  g.setDefaultEdgeLabel(() => ({}));

  const groupIds = new Map<string, string>();
  d.groups.forEach((gr) => {
    const id = `g_${newId()}`;
    groupIds.set(gr.name, id);
    g.setNode(id, { label: gr.name, paddingTop: 30 });
  });
  d.groups.forEach((gr) => {
    if (gr.parent && groupIds.has(gr.parent)) g.setParent(groupIds.get(gr.name)!, groupIds.get(gr.parent)!);
  });

  const nodeEls = new Map<string, XElement>();
  d.nodes.forEach((n) => {
    const el = nodeElement(n, look);
    const { width: w, height: h } = el;
    nodeEls.set(n.name, el);
    g.setNode(el.id, { width: w, height: h });
    if (n.parent && groupIds.has(n.parent)) g.setParent(el.id, groupIds.get(n.parent)!);
  });

  // Edges go in last first: dagre puts the children it meets later before earlier ones, so this keeps
  // siblings in the order they're written (`A > B, C, D` draws B, C, D left to right or top to bottom).
  inWrittenOrder(d.edges).forEach(([e, i]) => {
    const a = nodeEls.get(e.from);
    const b = nodeEls.get(e.to);
    // dagre has no "same rank"; an edge left out of the ranking lets its ends share one
    if (!a || !b || e.sideBySide) return;
    const m = e.label ? measureText(e.label, 14, look.font) : null;
    g.setEdge(a.id, b.id, { width: m ? m.width + 10 : 0, height: m ? Math.max(20, m.height) : 0, labelpos: 'c' }, `e${i}`);
  });

  dagre.layout(g);

  nodeEls.forEach((el) => {
    const n = g.node(el.id);
    el.x = Math.round(n.x - el.width / 2);
    el.y = Math.round(n.y - el.height / 2);
  });

  // group frames: compute bounds bottom-up from members
  const frames: XElement[] = [];
  const frameBounds = new Map<string, { minX: number; minY: number; maxX: number; maxY: number }>();
  const depth = (name: string): number => {
    const p = d.groups.get(name)?.parent;
    return p ? 1 + depth(p) : 0;
  };
  const groupsDeepFirst = [...d.groups.values()].sort((a, b) => depth(b.name) - depth(a.name));
  for (const gr of groupsDeepFirst) {
    const boxes: { minX: number; minY: number; maxX: number; maxY: number }[] = [];
    d.nodes.forEach((n) => {
      if (n.parent === gr.name) {
        const el = nodeEls.get(n.name)!;
        boxes.push({ minX: el.x, minY: el.y, maxX: el.x + el.width, maxY: el.y + el.height + (el.icon ? 0 : 0) });
      }
    });
    d.groups.forEach((child) => {
      if (child.parent === gr.name && frameBounds.has(child.name)) boxes.push(frameBounds.get(child.name)!);
    });
    if (!boxes.length) continue;
    const pad = 28;
    const b = {
      minX: Math.min(...boxes.map((x) => x.minX)) - pad,
      minY: Math.min(...boxes.map((x) => x.minY)) - pad - 8,
      maxX: Math.max(...boxes.map((x) => x.maxX)) + pad,
      maxY: Math.max(...boxes.map((x) => x.maxY)) + pad,
    };
    frameBounds.set(gr.name, b);
    const [stroke, fill] = colors(gr.attrs, theme.diagram.group);
    frames.push(
      tag(
        createElement('frame', {
          x: b.minX,
          y: b.minY,
          width: b.maxX - b.minX,
          height: b.maxY - b.minY,
          name: gr.attrs.label ?? gr.name,
          strokeColor: stroke,
          backgroundColor: fill,
          // C4 boundaries are dashed (dsl/c4.ts)
          ...(gr.attrs.line === 'dashed' ? { strokeStyle: 'dashed' as const } : {}),
          meta: { source: 'code', group: gr.name },
        }),
      ),
    );
  }
  // shallow frames first so nested frames render on top; siblings keep the order of the code (it's the slide order)
  const codeOrder = [...d.groups.keys()];
  const frameRank = (f: XElement) => {
    const name = f.meta?.group as string;
    return depth(name) * 1e6 + codeOrder.indexOf(name);
  };
  frames.sort((a, b) => frameRank(a) - frameRank(b));

  const arrows: XElement[] = [];
  // edges sharing the same two nodes are fanned out as curves so they don't overlap
  const pairKey = (a: string, b: string) => (a < b ? `${a}\u0000${b}` : `${b}\u0000${a}`);
  const pairCount = new Map<string, number>();
  d.edges.forEach((e) => pairCount.set(pairKey(e.from, e.to), (pairCount.get(pairKey(e.from, e.to)) ?? 0) + 1));
  const pairSeen = new Map<string, number>();
  const pairLabelW = new Map<string, number>();
  d.edges.forEach((e) => {
    const w = e.label ? measureText(e.label, 14, look.font).width : 0;
    pairLabelW.set(pairKey(e.from, e.to), Math.max(pairLabelW.get(pairKey(e.from, e.to)) ?? 0, w));
  });
  d.edges.forEach((e, ei) => {
    const a = nodeEls.get(e.from) ?? frames.find((f) => f.meta?.group === e.from);
    const b = nodeEls.get(e.to) ?? frames.find((f) => f.meta?.group === e.to);
    if (!a || !b) return;
    const key = pairKey(e.from, e.to);
    const n = pairCount.get(key)!;
    const i = pairSeen.get(key) ?? 0;
    pairSeen.set(key, i + 1);
    const el = arrow(look, a, b, {
      text: e.label ?? '',
      strokeColor: edgeColor(e),
      strokeStyle: e.dashed ? 'dashed' : 'solid',
      ...heads(e, look),
      routing: d.routing ?? 'straight',
      type: 'arrow',
      animation: edgeAnim(e),
    });
    // a straight line that would run through another shape follows the layout's route around it instead
    const route = n === 1 && a !== b && (d.routing ?? 'straight') === 'straight' ? detour(g, ei, a, b, nodeEls) : null;
    if (route) Object.assign(el, normalizeLinear(el, route), { routing: 'curved' });
    if (n > 1 && a !== b && (d.routing ?? 'straight') !== 'elbow') {
      const ca: Point = [a.x + a.width / 2, a.y + a.height / 2];
      const cb: Point = [b.x + b.width / 2, b.y + b.height / 2];
      const len = Math.hypot(cb[0] - ca[0], cb[1] - ca[1]) || 1;
      // perpendicular offset, measured in a fixed direction (a→b sorted) so opposite edges separate
      const sign = e.from < e.to ? 1 : -1;
      const step = 56 + (pairLabelW.get(key) ?? 0) * 0.75;
      const off = (i - (n - 1) / 2) * step * sign || (step / 2) * sign;
      const mid: Point = [(ca[0] + cb[0]) / 2 + ((-(cb[1] - ca[1]) / len) * off), (ca[1] + cb[1]) / 2 + (((cb[0] - ca[0]) / len) * off)];
      Object.assign(el, normalizeLinear(el, [ca, mid, cb]), { routing: 'curved' });
    }
    arrows.push(el);
  });

  return [...frames, ...nodeEls.values(), ...arrows];
}

/** True when the segment p→q passes through the box (shrunk a little, so grazing a corner doesn't count). */
function crosses(p: Point, q: Point, box: XElement): boolean {
  const m = 6;
  const [x0, y0, x1, y1] = [box.x + m, box.y + m, box.x + box.width - m, box.y + box.height - m];
  const steps = Math.max(2, Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / 6));
  for (let k = 1; k < steps; k++) {
    const x = p[0] + ((q[0] - p[0]) * k) / steps;
    const y = p[1] + ((q[1] - p[1]) * k) / steps;
    if (x > x0 && x < x1 && y > y0 && y < y1) return true;
  }
  return false;
}

/**
 * The layout's route for edge `e{i}` from a to b, when a straight line between them would cross
 * another node (a long edge, or one that loops back): the points dagre placed around the nodes.
 */
function detour(g: InstanceType<typeof dagre.graphlib.Graph>, i: number, a: XElement, b: XElement, nodeEls: Map<string, XElement>): Point[] | null {
  const ca: Point = [a.x + a.width / 2, a.y + a.height / 2];
  const cb: Point = [b.x + b.width / 2, b.y + b.height / 2];
  const others = [...nodeEls.values()].filter((n) => n !== a && n !== b);
  if (!others.some((n) => crosses(ca, cb, n))) return null;
  const pts = (g.edge({ v: a.id, w: b.id, name: `e${i}` }) as { points?: { x: number; y: number }[] } | undefined)?.points;
  if (!pts || pts.length < 3) return null;
  const mid = pts.slice(1, -1).map((p) => [p.x, p.y] as Point);
  return [ca, ...mid, cb];
}

/**
 * Swimlanes (cross-functional flowcharts): every top-level group is a lane, steps run along the
 * lanes in the order of the arrows, and optional phases split the run into columns.
 * `direction right` gives horizontal lanes; `direction down` gives vertical ones.
 */
function generateSwimlane(d: Diagram, look: Look): XElement[] {
  const horizontal = d.direction === 'right' || d.direction === 'left';
  const mirrored = d.direction === 'left' || d.direction === 'up';
  const laneOf = (n: NodeDef) => {
    let g = n.parent;
    while (g && d.groups.get(g)?.parent) g = d.groups.get(g)!.parent;
    return g ?? '';
  };
  const nodes = [...d.nodes.values()];
  const lanes = [...d.groups.values()].filter((g) => !g.parent).map((g) => g.name);
  if (!lanes.length || nodes.some((n) => !laneOf(n))) lanes.push('');
  const phases = d.phases ?? [];
  const phaseOf = new Map(nodes.map((n) => [n.name, n.attrs.phase ? phases.findIndex((p) => p.toLowerCase() === n.attrs.phase.toLowerCase()) : -1]));

  // ranks (columns): longest path along the arrows, ignoring arrows that loop back
  const adj = new Map<string, string[]>(nodes.map((n) => [n.name, []]));
  d.edges.forEach((e) => e.from !== e.to && adj.has(e.from) && adj.has(e.to) && adj.get(e.from)!.push(e.to));
  const back = new Set<string>();
  const state = new Map<string, 1 | 2>();
  const visit = (v: string) => {
    state.set(v, 1);
    for (const w of adj.get(v)!) {
      if (state.get(w) === 1) back.add(`${v}\u0000${w}`);
      else if (!state.has(w)) visit(w);
    }
    state.set(v, 2);
  };
  nodes.forEach((n) => !state.has(n.name) && visit(n.name));
  // an arrow into an earlier phase goes back too
  const backwards = (e: EdgeDef) => phaseOf.get(e.to)! >= 0 && phaseOf.get(e.to)! < phaseOf.get(e.from)!;
  const forward = d.edges.filter((e) => e.from !== e.to && adj.has(e.from) && adj.has(e.to) && !back.has(`${e.from}\u0000${e.to}`) && !backwards(e));
  const rank = new Map(nodes.map((n) => [n.name, 0]));
  let phaseStart: number[] = phases.map(() => 0);
  for (let pass = 0; pass <= nodes.length + phases.length + 1; pass++) {
    let changed = false;
    // each phase starts after the last column of the one before (an empty phase keeps one column)
    phaseStart = [];
    let next = 0;
    phases.forEach((_, p) => {
      phaseStart.push(next);
      const used = nodes.filter((n) => phaseOf.get(n.name) === p).map((n) => rank.get(n.name)!);
      next = Math.max(next, ...used) + 1;
    });
    nodes.forEach((n) => {
      const p = phaseOf.get(n.name)!;
      if (p >= 0 && rank.get(n.name)! < phaseStart[p]) {
        rank.set(n.name, phaseStart[p]);
        changed = true;
      }
    });
    forward.forEach((e) => {
      if (rank.get(e.to)! < rank.get(e.from)! + 1) {
        rank.set(e.to, rank.get(e.from)! + 1);
        changed = true;
      }
    });
    if (!changed) break;
  }
  const columns = Math.max(0, ...rank.values(), ...phaseStart) + 1;

  // sizes along the run (main) and across the lanes (cross)
  const els = new Map(nodes.map((n) => [n.name, nodeElement(n, look)]));
  const main = (el: XElement) => (horizontal ? el.width : el.height);
  const cross = (el: XElement) => (horizontal ? el.height : el.width);
  const cells = new Map<string, XElement[]>();
  nodes.forEach((n) => {
    const key = `${laneOf(n)}\u0000${rank.get(n.name)}`;
    cells.set(key, [...(cells.get(key) ?? []), els.get(n.name)!]);
  });
  const STACK_GAP = 30;
  const MAIN_GAP = horizontal ? 70 : 60;
  const PAD = 30;
  const colSize = Array.from({ length: columns }, (_, c) => Math.max(horizontal ? 120 : 56, ...nodes.filter((n) => rank.get(n.name) === c).map((n) => main(els.get(n.name)!))));
  const stackSize = (list: XElement[]) => list.reduce((s, el) => s + cross(el), 0) + STACK_GAP * (list.length - 1);
  const laneSize = lanes.map((l) => Math.max(horizontal ? 130 : 200, ...[...cells.entries()].filter(([k]) => k.split('\u0000')[0] === l).map(([, list]) => stackSize(list) + PAD * 2)));
  const HEAD = horizontal ? 150 : 56;
  const PHASE = phases.length ? (horizontal ? 48 : 140) : 0;
  const runStart = HEAD + 40;
  const colPos: number[] = [];
  colSize.forEach((_, c) => colPos.push(c ? colPos[c - 1] + colSize[c - 1] + MAIN_GAP : runStart));
  const runEnd = colPos[columns - 1] + colSize[columns - 1] + 40;
  const flip = (m: number) => (mirrored ? runStart - 40 + runEnd - m : m);
  const laneStart: number[] = [];
  laneSize.forEach((_, i) => laneStart.push(i ? laneStart[i - 1] + laneSize[i - 1] : PHASE));
  const crossEnd = laneStart[lanes.length - 1] + laneSize[lanes.length - 1];

  // (main, cross) → board coordinates
  const at = (m: number, c: number, ms: number, cs: number) => (horizontal ? { x: m, y: c, width: ms, height: cs } : { x: c, y: m, width: cs, height: ms });
  const rect = (m: number, c: number, ms: number, cs: number, props: Partial<XElement>) =>
    tag(createElement('rectangle', { ...at(m, c, ms, cs), roundness: false, fontSize: 16, ...props }, base(look)));
  const [laneStroke, laneFill] = theme.diagram.group;
  const out: XElement[] = [];

  lanes.forEach((name, i) => {
    const attrs = d.groups.get(name)?.attrs ?? {};
    const [stroke, fill] = colors(attrs, [laneStroke, laneFill]);
    const tinted = !!attrs.color || i % 2 === 0;
    out.push(rect(HEAD, laneStart[i], runEnd - HEAD, laneSize[i], { strokeColor: stroke, backgroundColor: tinted ? fill : 'transparent', opacity: attrs.color ? 70 : 100, meta: { source: 'code', lane: name } }));
    out.push(rect(0, laneStart[i], HEAD, laneSize[i], { text: attrs.label ?? name, strokeColor: stroke, backgroundColor: fill, meta: { source: 'code', lane: name } }));
  });
  phases.forEach((p, i) => {
    const first = phaseStart[i];
    const last = i + 1 < phases.length ? phaseStart[i + 1] - 1 : columns - 1;
    const from = i === 0 ? HEAD : colPos[first] - MAIN_GAP / 2;
    const to = i + 1 < phases.length ? colPos[last] + colSize[last] + MAIN_GAP / 2 : runEnd;
    const [m0, m1] = mirrored ? [flip(to), flip(from)] : [from, to];
    out.push(rect(m0, 0, m1 - m0, PHASE, { text: p, strokeColor: laneStroke, backgroundColor: laneFill, meta: { source: 'code', phase: p } }));
    if (i > 0) {
      const line = createElement('line', {}, { ...base(look), strokeStyle: 'dashed', strokeColor: '#868e96', strokeWidth: 1.5, startArrowhead: 'none', endArrowhead: 'none' });
      const m = mirrored ? flip(from) : from;
      const pts: Point[] = horizontal ? [[m, 0], [m, crossEnd]] : [[0, m], [crossEnd, m]];
      out.push(tag({ ...line, ...normalizeLinear(line, pts), meta: { source: 'code', phase: p } }));
    }
  });

  cells.forEach((list, key) => {
    const [lane, r] = key.split('\u0000');
    const li = lanes.indexOf(lane);
    const c = Number(r);
    let pos = laneStart[li] + (laneSize[li] - stackSize(list)) / 2;
    list.forEach((el) => {
      const mid = flip(colPos[c] + colSize[c] / 2);
      const p = at(Math.round(mid - main(el) / 2), Math.round(pos), main(el), cross(el));
      el.x = p.x;
      el.y = p.y;
      pos += cross(el) + STACK_GAP;
      out.push(el);
    });
  });

  d.edges.forEach((e) => {
    const a = els.get(e.from);
    const b = els.get(e.to);
    if (!a || !b) return;
    const el = arrow(look, a, b, {
      type: 'arrow',
      text: e.label ?? '',
      strokeColor: edgeColor(e),
      strokeStyle: e.dashed ? 'dashed' : 'solid',
      ...heads(e, look),
      routing: d.routing ?? 'elbow',
      animation: edgeAnim(e),
    });
    // an arrow that loops back curves past the steps in between instead of crossing them
    if (a !== b && rank.get(e.to)! <= rank.get(e.from)!) {
      const ca: Point = [a.x + a.width / 2, a.y + a.height / 2];
      const cb: Point = [b.x + b.width / 2, b.y + b.height / 2];
      const mid: Point = horizontal
        ? [(ca[0] + cb[0]) / 2, Math.max(a.y + a.height, b.y + b.height) + 40]
        : [Math.max(a.x + a.width, b.x + b.width) + 40, (ca[1] + cb[1]) / 2];
      Object.assign(el, normalizeLinear(el, [ca, mid, cb]), { routing: 'curved' });
    }
    out.push(el);
  });
  return out;
}

/** Colour of a Mermaid `rect` block: a CSS colour, else a light grey. */
const rectFill = (c: string) => (/^(#[0-9a-f]{3,8}|rgba?\([\d.,\s%]+\)|hsla?\([\d.,\s%deg]+\))$/i.test(c.trim()) ? c.trim() : '#f1f3f5');

function generateSequence(d: Diagram, look: Look): XElement[] {
  const parts = [...d.nodes.values()];
  const steps: SeqStep[] = d.steps ?? d.edges.map((_, edge) => ({ type: 'message' as const, edge }));
  const gap = 60;
  const boxH = parts.some((p) => p.attrs.icon) ? 84 : 52;
  const msgStep = 56;
  const noteFont = 14;
  const blockFont = 13;

  const labelOf = (p: (typeof parts)[number]) => p.attrs.label ?? p.name;
  const widths = parts.map((p) => Math.max(140, measureText(labelOf(p), 16, look.font).width + 40));
  const noteSize = (text: string) => {
    const m = measureText(text || ' ', noteFont, look.font);
    return { w: Math.max(100, Math.min(260, m.width + 28)), h: Math.max(40, m.height + 20) };
  };
  // distance between neighbouring lifelines: wide enough for the boxes and for every message label
  // between them (with room left for a visible line and arrowhead), widest spans settled last
  const index = new Map(parts.map((p, i) => [p.name, i]));
  const spacing = widths.slice(1).map((w, i) => widths[i] / 2 + gap + w / 2);
  d.edges
    .map((e) => ({ a: index.get(e.from), b: index.get(e.to), label: e.label ?? '' }))
    .filter((e): e is { a: number; b: number; label: string } => e.a !== undefined && e.b !== undefined && e.a !== e.b && !!e.label)
    .sort((p, q) => Math.abs(p.b - p.a) - Math.abs(q.b - q.a))
    .forEach(({ a, b, label }) => {
      const lo = Math.min(a, b);
      const hi = Math.max(a, b);
      const need = arrowLabelSize(label, 14).width + 72;
      const have = spacing.slice(lo, hi).reduce((s, v) => s + v, 0);
      if (have < need) for (let i = lo; i < hi; i++) spacing[i] += (need - have) / (hi - lo);
    });
  // a note beside a lifeline needs room before the neighbouring one
  steps.forEach((st) => {
    if (st.type !== 'note' || st.placement === 'over') return;
    const i = index.get(st.from);
    if (i === undefined) return;
    const j = st.placement === 'right' ? i : i - 1;
    if (j >= 0 && j < spacing.length) spacing[j] = Math.max(spacing[j], noteSize(st.text).w + 40);
  });

  const xs: number[] = [];
  let x = 0;
  parts.forEach((_, i) => {
    if (i > 0) x += widths[i - 1] / 2 + spacing[i - 1] - widths[i] / 2;
    xs.push(x);
  });
  const cxOf = new Map(parts.map((p, i) => [p.name, xs[i] + widths[i] / 2]));

  const blockEls: XElement[] = [];
  const notes: XElement[] = [];
  const arrows: XElement[] = [];
  const text = (s: string, tx: number, ty: number, size: number) => {
    const el = createElement('text', { text: s, fontSize: size, fontFamily: look.font, strokeColor: theme.diagram.node[0], textAlign: 'left', x: tx, y: ty });
    const m = measureText(s, size, look.font);
    return tag({ ...el, width: m.width, height: m.height });
  };
  const hline = (x0: number, x1: number, ly: number, dashed: boolean) => {
    const el = createElement('line', {}, { ...base(look), strokeStyle: dashed ? 'dashed' : 'solid', strokeColor: '#868e96', strokeWidth: 1.5, startArrowhead: 'none', endArrowhead: 'none' });
    return tag({ ...el, ...normalizeLinear(el, [[x0, ly], [x1, ly]]) });
  };

  interface Open { block: SeqBlockKind; label: string; top: number; minX: number; maxX: number; dividers: { y: number; label: string }[] }
  const stack: Open[] = [];
  const extend = (x0: number, x1: number) => stack.forEach((o) => ((o.minX = Math.min(o.minX, x0)), (o.maxX = Math.max(o.maxX, x1))));
  const allMin = cxOf.size ? Math.min(...cxOf.values()) : 0;
  const allMax = cxOf.size ? Math.max(...cxOf.values()) : 0;
  const pad = 24;
  const tagH = 24;

  let y = boxH + 50;
  const close = () => {
    const o = stack.pop()!;
    const bottom = y - 22;
    y = bottom + 44;
    if (o.minX > o.maxX) [o.minX, o.maxX] = [allMin, allMax];
    const tagW = measureText(o.block, blockFont, look.font).width + 16;
    const labelW = (s: string) => (s ? measureText(`[${s}]`, blockFont, look.font).width + 16 : 0);
    const needW = Math.max(tagW + labelW(o.label), ...o.dividers.map((v) => labelW(v.label))) + 16;
    const bx = o.minX - pad;
    const bw = Math.max(o.maxX - o.minX + pad * 2, needW);
    const shade = o.block === 'rect';
    blockEls.push(
      tag(
        createElement(
          'rectangle',
          { x: bx, y: o.top, width: bw, height: bottom - o.top, roundness: false, strokeColor: shade ? 'transparent' : '#868e96', backgroundColor: shade ? rectFill(o.label) : 'transparent', strokeWidth: 1.5, meta: { source: 'code', block: o.block } },
          base(look),
        ),
      ),
    );
    if (!shade) {
      blockEls.push(tag(createElement('rectangle', { x: bx, y: o.top, width: tagW, height: tagH, text: o.block, fontSize: blockFont, roundness: false, strokeColor: '#495057', backgroundColor: '#e9ecef', strokeWidth: 1.5 }, base(look))));
      if (o.label) blockEls.push(text(`[${o.label}]`, bx + tagW + 8, o.top + 4, blockFont));
      o.dividers.forEach((v) => {
        blockEls.push(hline(bx, bx + bw, v.y, true));
        if (v.label) blockEls.push(text(`[${v.label}]`, bx + 8, v.y + 4, blockFont));
      });
    }
    extend(bx, bx + bw);
  };

  steps.forEach((st) => {
    if (st.type === 'start') {
      const top = y - 22;
      stack.push({ block: st.block, label: st.label, top, minX: Infinity, maxX: -Infinity, dividers: [] });
      y = top + (st.block === 'rect' ? 30 : tagH + 40);
    } else if (st.type === 'divider') {
      if (!stack.length) return;
      const ly = y - 22;
      stack[stack.length - 1].dividers.push({ y: ly, label: st.label });
      y = ly + 46;
    } else if (st.type === 'end') {
      if (stack.length) close();
    } else if (st.type === 'note') {
      const a = cxOf.get(st.from);
      const b = cxOf.get(st.to) ?? a;
      if (a === undefined || b === undefined) return;
      const { w: nw, h } = noteSize(st.text);
      const lo = Math.min(a, b);
      const hi = Math.max(a, b);
      const w = st.placement === 'over' && lo !== hi ? Math.max(nw, hi - lo + 60) : nw;
      const nx = st.placement === 'left' ? lo - 12 - w : st.placement === 'right' ? hi + 12 : (lo + hi) / 2 - w / 2;
      const top = y - 16;
      notes.push(
        tag(
          createElement(
            'rectangle',
            { x: nx, y: top, width: w, height: h, text: st.text, fontSize: noteFont, roundness: false, strokeColor: '#7a5c00', backgroundColor: '#fff3bf', strokeWidth: 1.5, meta: { source: 'code', note: true } },
            base(look),
          ),
        ),
      );
      extend(nx, nx + w);
      y = top + h + 40;
    } else {
      const e = d.edges[st.edge];
      const a = e && cxOf.get(e.from);
      const b = e && cxOf.get(e.to);
      if (a === undefined || b === undefined) return;
      const el = createElement('arrow', { text: e.label ?? '', fontSize: 14, animation: edgeAnim(e) }, {
        ...base(look),
        ...(e.color ? { strokeColor: edgeColor(e) } : {}),
        strokeStyle: e.dashed ? 'dashed' : 'solid',
        ...heads(e, look),
      });
      let pts: Point[];
      if (e.from === e.to) {
        pts = [[a, y], [a + 50, y], [a + 50, y + 24], [a + 4, y + 24]];
        extend(a, a + 60 + (e.label ? arrowLabelSize(e.label, 14).width / 2 : 0));
        y += 24;
      } else {
        pts = [[a, y], [b + (b > a ? -2 : 2), y]];
        extend(Math.min(a, b), Math.max(a, b));
      }
      arrows.push(tag({ ...el, ...normalizeLinear(el, pts) }));
      y += msgStep;
    }
  });
  while (stack.length) close();

  const endY = y;
  const lanes: XElement[] = [];
  parts.forEach((p, i) => {
    const icon = p.attrs.icon ? getIcon(p.attrs.icon) : null;
    const w = widths[i];
    const [stroke, fill] = colors(p.attrs);
    const mk = (by: number) =>
      tag(createElement('rectangle', { x: xs[i], y: by, width: w, height: boxH, text: labelOf(p), icon, useBrandColor: !!icon?.brandColor && !p.attrs.color, strokeColor: stroke, backgroundColor: fill, animation: animationFromAttrs(p.attrs, false) }, base(look)));
    const cx = xs[i] + w / 2;
    const life = createElement('line', {}, { ...base(look), strokeStyle: 'dashed', strokeColor: '#868e96', strokeWidth: 1.5, startArrowhead: 'none', endArrowhead: 'none' });
    lanes.push(mk(0), mk(endY + 20), tag({ ...life, ...normalizeLinear(life, [[cx, boxH], [cx, endY + 20]]) }));
  });
  return [...blockEls, ...lanes, ...notes, ...arrows];
}

function generateErd(d: Diagram, look: Look): XElement[] {
  const classDiagram = [...d.tables.values()].some((t) => t.attrs.kind === 'class');
  const g = new dagre.graphlib.Graph({ multigraph: true });
  g.setGraph({ rankdir: RANKDIR[d.direction], nodesep: 60, ranksep: 120 });
  g.setDefaultEdgeLabel(() => ({}));
  const tables = new Map<string, { header: XElement; body: XElement }>();
  const out: XElement[] = [];

  d.tables.forEach((t) => {
    const nameW = Math.max(4, ...t.fields.map((f) => f.name.length));
    const typeW = Math.max(4, ...t.fields.map((f) => f.type.length));
    const lines = t.fields.map((f) => `${f.name.padEnd(nameW)}  ${f.type.padEnd(typeW)}  ${f.tags.join(' ').toUpperCase()}`.trimEnd());
    const bodyText = lines.join('\n') || ' ';
    const m = measureText(bodyText, 14, 'mono');
    const w = Math.max(200, m.width + 28, measureText(t.name, 18, look.font).width + 40);
    const headerH = 40;
    const bodyH = Math.max(36, m.height + 20);
    const [stroke, fill] = colors(t.attrs, theme.id === 'default' ? ['#1971c2', '#e7f5ff'] : theme.diagram.group);
    const gid = newId();
    const header = tag(
      createElement('rectangle', { width: w, height: headerH, text: t.attrs.label ?? t.name, fontSize: 18, strokeColor: stroke, backgroundColor: fill, roundness: false, groupIds: [gid] }, base(look)),
    );
    const body = tag(
      createElement(
        'rectangle',
        { width: w, height: bodyH, text: bodyText, fontSize: 14, fontFamily: 'mono', textAlign: 'left', verticalAlign: 'top', strokeColor: stroke, backgroundColor: '#ffffff', roundness: false, groupIds: [gid], meta: { source: 'code', table: t.name } },
        base(look),
      ),
    );
    tables.set(t.name, { header, body });
    g.setNode(t.name, { width: w, height: headerH + bodyH });
  });
  inWrittenOrder(d.edges).forEach(([e, i]) => {
    const [ft] = e.from.split('.');
    const [tt] = e.to.split('.');
    if (tables.has(ft) && tables.has(tt)) g.setEdge(ft, tt, {}, `r${i}`);
  });
  dagre.layout(g);
  tables.forEach(({ header, body }, name) => {
    const n = g.node(name);
    header.x = Math.round(n.x - header.width / 2);
    header.y = Math.round(n.y - n.height / 2);
    body.x = header.x;
    body.y = header.y + header.height;
    out.push(header, body);
  });
  d.edges.forEach((e) => {
    const [ft, ff] = e.from.split('.');
    const [tt, tf] = e.to.split('.');
    const a = tables.get(ft);
    const b = tables.get(tt);
    if (!a || !b) return;
    const toMany = e.startArrow;
    const fromMany = e.endArrow;
    // attach to the header when the other table sits above, so lines don't cross the title bar
    const end = (t: typeof a, other: typeof a) => {
      const dy = other.header.y - t.header.y;
      const dx = other.header.x + other.header.width / 2 - (t.header.x + t.header.width / 2);
      return dy < 0 && Math.abs(dy) > Math.abs(dx) * 0.5 ? t.header : t.body;
    };
    out.push(
      arrow(look, end(a, b), end(b, a), {
        type: 'arrow',
        routing: classDiagram ? 'straight' : 'elbow',
        startArrowhead: e.startHead ?? (fromMany ? 'crowfoot' : 'bar'),
        endArrowhead: e.endHead ?? (toMany ? 'crowfoot' : 'bar'),
        strokeStyle: e.dashed ? 'dashed' : 'solid',
        strokeColor: edgeColor(e),
        text: e.label ?? (ff && tf ? '' : ''),
        animation: edgeAnim(e),
      }),
    );
  });
  return out;
}

/**
 * Draws diagram code (our language or Mermaid) as board elements. `boardTheme` gives the default
 * colours and font; the app passes the board's theme. Nothing here reads the app's state, so the
 * diagram engine service runs the same code in Node.
 */
export async function generateFromCode(code: string, sketchDefault = false, boardTheme: Theme = DEFAULT_THEME): Promise<GenerateResult> {
  await Promise.all([loadIcons(), loadFonts()]);
  let d: Diagram;
  if (isMermaid(code)) {
    const { convertMermaid } = await import('./mermaid');
    const res = await convertMermaid(code);
    if (res.kind === 'error') return { elements: [], errors: res.errors, kind: 'flowchart', source: 'mermaid' };
    if (res.kind === 'image') {
      const img = createElement('image', {
        width: res.width,
        height: res.height,
        strokeColor: 'transparent',
        imageData: `data:image/svg+xml;base64,${btoa(unescape(encodeURIComponent(res.svg)))}`,
      });
      return { elements: [tag(img)], errors: [], kind: 'flowchart', source: 'mermaid', note: t('lint.mermaidAsImage', { type: res.type }) };
    }
    if (res.kind === 'elements') {
      const sketch = sketchDefault;
      const font = sketch ? 'hand' : boardTheme.font === 'hand' ? 'sans' : boardTheme.font;
      const elements = res.build({ ...DEFAULT_STYLE, roughness: sketch ? boardTheme.roughness || 0.5 : 0, fontFamily: font });
      return { elements: updateBoundArrows(elements.map(tag)), errors: [], kind: 'flowchart', source: 'mermaid' };
    }
    d = res.diagram;
  } else d = parseDiagram(code);
  return { ...(await generateFromDiagram(d, sketchDefault, boardTheme)), source: isMermaid(code) ? 'mermaid' : 'xdraw' };
}

export async function generateFromDiagram(d: Diagram, sketchDefault = false, boardTheme: Theme = DEFAULT_THEME): Promise<GenerateResult> {
  await Promise.all([loadIcons(), loadFonts()]);
  const sketch = d.look ? d.look === 'sketch' : sketchDefault;
  theme = boardTheme;
  const cleanFont = theme.font === 'hand' ? 'sans' : theme.font;
  const look: Look = { roughness: sketch ? theme.roughness || 0.5 : 0, font: sketch ? 'hand' : cleanFont, head: sketch ? 'arrow' : 'triangle' };
  let elements: XElement[] = [];
  try {
    elements = d.kind === 'sequence' ? generateSequence(d, look) : d.kind === 'erd' ? generateErd(d, look) : d.kind === 'swimlane' ? generateSwimlane(d, look) : generateFlowchart(d, look);
  } catch (err) {
    d.errors.push({ line: 0, message: t('lint.layoutFailed', { message: (err as Error).message }) });
  }
  if ((d.title || d.subtitle) && elements.length) {
    const minX = Math.min(...elements.map((e) => e.x));
    const minY = Math.min(...elements.map((e) => e.y));
    // the subtitle sits under the title, a muted line in the gap above the diagram
    const sub = d.subtitle ? measureText(d.subtitle, 16, look.font) : null;
    const heading: XElement[] = [];
    if (d.title) {
      const m = measureText(d.title, 28, look.font);
      const t = createElement('text', { text: d.title, fontSize: 28, fontFamily: look.font, strokeColor: theme.diagram.node[0], textAlign: 'left', x: minX, y: minY - 70 - (sub ? sub.height + 8 : 0) });
      heading.push(tag({ ...t, width: m.width, height: m.height }));
    }
    if (d.subtitle && sub) {
      const t = createElement('text', { text: d.subtitle, fontSize: 16, fontFamily: look.font, strokeColor: '#868e96', textAlign: 'left', x: minX, y: minY - 30 - sub.height });
      heading.push(tag({ ...t, width: sub.width, height: sub.height }));
    }
    elements.unshift(...heading);
  }
  elements = updateBoundArrows(elements);
  if (d.legend && elements.length) {
    const legend = legendElement(d, elements, look);
    if (legend) elements.push(legend);
  }
  if (d.autoAnimate) {
    const plan = planAutoAnimate(elements, []);
    if (plan.mode === 'on') elements = elements.map((e) => (plan.patches.has(e.id) ? { ...e, animation: plan.patches.get(e.id) } : e));
  }
  return { elements, errors: d.errors, kind: d.kind };
}
