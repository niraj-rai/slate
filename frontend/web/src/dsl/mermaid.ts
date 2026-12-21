/**
 * Mermaid import: parses Mermaid source with Mermaid's own parser and converts the
 * result into our Diagram model, so it is laid out and drawn as editable elements.
 * Mind maps, timelines and kanban boards are placed as shapes (mermaid-boards.ts); Gantt charts,
 * journeys, quadrant charts, requirement, block and architecture diagrams too (mermaid-more.ts). Diagram types
 * without a converter are rendered by Mermaid and inserted as an image.
 */
import mermaid from 'mermaid';
import type { Arrowhead } from '../types';
import { t } from '../i18n';
import type { Diagram, Direction, EdgeDef, FieldDef, NodeDef, ParseError, SeqBlockKind, SeqStep } from './parser';
import { animationFromMermaid } from '../lib/animation';
import type { ElementAnimation, StyleDefaults, XElement } from '../types';
import { kanbanElements, mindmapElements, timelineElements, type KanbanNode, type MindmapNode, type TimelinePeriod } from './mermaid-boards';
import { convertMore } from './mermaid-more';

import { isC4 } from './mermaid-detect';
import { parseC4 } from './c4';

export { isMermaid } from './mermaid-detect';

/** A mind map tree with its labels cleaned. */
const clean = (n: MindmapNode): MindmapNode => ({ descr: cleanLabel(n.descr), type: n.type, children: (n.children ?? []).map(clean) });

let initialized = false;
function init() {
  if (initialized) return;
  mermaid.initialize({
    startOnLoad: false,
    securityLevel: 'strict',
    htmlLabels: false,
    flowchart: { htmlLabels: false },
    theme: 'default',
  } as Parameters<typeof mermaid.initialize>[0]);
  initialized = true;
}

const emptyDiagram = (kind: Diagram['kind'], direction: Direction = 'down'): Diagram => ({
  kind,
  direction,
  nodes: new Map(),
  groups: new Map(),
  edges: [],
  tables: new Map(),
  errors: [],
});

const DIRS: Record<string, Direction> = { LR: 'right', RL: 'left', TB: 'down', TD: 'down', BT: 'up' };

/** Mermaid labels may contain markdown, HTML line breaks and entity codes. */
function cleanLabel(s: unknown): string {
  return String(s ?? '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/^"(.*)"$/s, '$1')
    .replace(/`/g, '')
    .replace(/\*\*(.*?)\*\*/g, '$1')
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/^\\/gm, '')
    .trim();
}

function node(name: string, label: string, attrs: Record<string, string> = {}, parent?: string): NodeDef {
  return { name, attrs: { label, ...attrs }, parent, line: 0 };
}

function edge(from: string, to: string, opts: Partial<EdgeDef> = {}): EdgeDef {
  return { from, to, startArrow: false, endArrow: true, dashed: false, line: 0, ...opts };
}

/* ---------- flowchart ---------- */
interface FlowVertex {
  id: string;
  text?: string;
  type?: string;
  classes?: string[];
  styles?: string[];
}
interface FlowEdge {
  start: string;
  end: string;
  type?: string;
  stroke?: string;
  text?: string;
  /** `e1@{ animate: true }` / `e1@{ animation: fast }` */
  animate?: boolean | string;
  animation?: string;
  /** `class e1 animate` */
  classes?: string[];
  /** `linkStyle 0 …` */
  style?: string[];
}

/** Diagram-code properties (`animate`, `speed`) for an animation found in Mermaid. */
function animAttrs(a: ElementAnimation | undefined): Record<string, string> {
  if (!a?.effect) return {};
  return { animate: a.effect, ...(a.speed ? { speed: a.speed } : {}) };
}
interface FlowSubGraph {
  id: string;
  title: string;
  nodes: string[];
}

const FLOW_SHAPES: Record<string, string> = {
  diamond: 'diamond',
  question: 'diamond',
  decision: 'diamond',
  hexagon: 'rectangle',
  circle: 'ellipse',
  doublecircle: 'ellipse',
  ellipse: 'ellipse',
  'sm-circ': 'start',
  'small-circle': 'start',
  'f-circ': 'start',
  stop: 'end',
  'fr-circ': 'end',
  cylinder: 'cylinder',
  cyl: 'cylinder',
  db: 'cylinder',
  database: 'cylinder',
  das: 'cylinder',
  'lin-cyl': 'cylinder',
};

function convertFlowchart(db: {
  getDirection(): string | undefined;
  getVertices(): Map<string, FlowVertex>;
  getEdges(): FlowEdge[];
  getSubGraphs(): FlowSubGraph[];
  getClasses?(): Map<string, { styles?: string[] }>;
}): Diagram {
  const classDefs = db.getClasses?.() ?? new Map<string, { styles?: string[] }>();
  const classCss = (classes: string[] | undefined) => (classes ?? []).flatMap((c) => classDefs.get(c)?.styles ?? []);
  const d = emptyDiagram('flowchart', DIRS[db.getDirection() ?? 'TB'] ?? 'down');
  const subgraphs = db.getSubGraphs();
  const subIds = new Set(subgraphs.map((s) => s.id));
  const parentOf = new Map<string, string>();
  // Mermaid lists inner subgraphs first, so the first match is the innermost parent.
  subgraphs.forEach((sg) => sg.nodes.forEach((n) => !parentOf.has(n) && n !== sg.id && parentOf.set(n, sg.id)));
  subgraphs.forEach((sg) => d.groups.set(sg.id, { name: sg.id, attrs: { label: cleanLabel(sg.title) || sg.id }, parent: parentOf.get(sg.id) }));
  db.getVertices().forEach((v) => {
    if (subIds.has(v.id)) return;
    const shape = FLOW_SHAPES[v.type ?? ''] ?? 'rectangle';
    const anim = animationFromMermaid({ css: [...classCss(v.classes), ...(v.styles ?? [])], linear: false });
    d.nodes.set(v.id, node(v.id, cleanLabel(v.text ?? v.id), { shape, ...animAttrs(anim) }, parentOf.get(v.id)));
  });
  db.getEdges().forEach((e) => {
    if (e.stroke === 'invisible') return;
    const t = e.type ?? 'arrow_point';
    const both = t.startsWith('double_');
    const head = (kind: string): Arrowhead => (kind.includes('circle') ? 'dot' : kind.includes('cross') ? 'bar' : kind.includes('open') ? 'none' : 'triangle');
    const h = head(t);
    d.edges.push(
      edge(e.start, e.end, {
        label: cleanLabel(e.text) || undefined,
        dashed: e.stroke === 'dotted',
        endArrow: h !== 'none',
        startArrow: both && h !== 'none',
        endHead: h,
        startHead: both ? h : 'none',
        attrs: animAttrs(animationFromMermaid({ animate: e.animate, animation: e.animation, css: [...classCss(e.classes), ...(e.style ?? [])], linear: true })),
      }),
    );
  });
  return d;
}

/* ---------- sequence ---------- */
interface SeqActor {
  name: string;
  description: string;
  type: string;
}
interface SeqMessage {
  from?: string;
  to?: string;
  message: unknown;
  type?: number;
  /** notes: 0 left of, 1 right of, 2 over */
  placement?: number;
}

/** Mermaid's LINETYPE codes that open, divide and close blocks. */
const BLOCK_START: Record<number, SeqBlockKind> = { 10: 'loop', 12: 'alt', 15: 'opt', 19: 'par', 32: 'par', 22: 'rect', 27: 'critical', 30: 'break' };
const BLOCK_DIVIDER = new Set([13 /* else */, 20 /* and */, 28 /* option */]);
const BLOCK_END = new Set([11, 14, 16, 21, 23, 29, 31]);
const PLACEMENTS = ['left', 'right', 'over'] as const;

export function convertSequence(db: { getActors(): Map<string, SeqActor>; getMessages(): SeqMessage[] }): Diagram {
  const d = emptyDiagram('sequence', 'right');
  db.getActors().forEach((a) => {
    const attrs: Record<string, string> = {};
    if (a.type === 'actor') attrs.icon = 'user';
    if (a.type === 'database') attrs.icon = 'database';
    if (a.type === 'queue') attrs.icon = 'list-ordered';
    d.nodes.set(a.name, node(a.name, cleanLabel(a.description) || a.name, attrs));
  });
  const DOTTED = new Set([1, 4, 6, 25, 34]);
  const OPEN = new Set([5, 6]);
  const CROSS = new Set([3, 4]);
  const ASYNC = new Set([24, 25]);
  const BIDI = new Set([33, 34]);
  const steps: SeqStep[] = [];
  let open = 0;
  db.getMessages().forEach((m) => {
    const type = m.type ?? 0;
    const text = cleanLabel(typeof m.message === 'string' ? m.message : '');
    if (BLOCK_START[type]) {
      steps.push({ type: 'start', block: BLOCK_START[type], label: text });
      open++;
      return;
    }
    if (open && BLOCK_DIVIDER.has(type)) return void steps.push({ type: 'divider', label: text });
    if (open && BLOCK_END.has(type)) {
      open--;
      return void steps.push({ type: 'end' });
    }
    if (type === 2 /* note */) {
      if (m.from) steps.push({ type: 'note', from: m.from, to: m.to ?? m.from, placement: PLACEMENTS[m.placement ?? 2] ?? 'over', text });
      return;
    }
    // 10–32 are blocks, notes and settings, apart from the asynchronous arrows (-) and --))
    if (!m.from || !m.to || (type >= 10 && type <= 32 && !ASYNC.has(type))) return;
    steps.push({ type: 'message', edge: d.edges.length });
    const end: Arrowhead = OPEN.has(type) ? 'none' : CROSS.has(type) ? 'bar' : ASYNC.has(type) ? 'arrow' : 'triangle';
    d.edges.push(
      edge(m.from, m.to, {
        label: text,
        dashed: DOTTED.has(type),
        endArrow: end !== 'none',
        startArrow: BIDI.has(type),
        endHead: end,
        startHead: BIDI.has(type) ? end : 'none',
      }),
    );
  });
  while (open--) steps.push({ type: 'end' });
  if (steps.some((st) => st.type !== 'message')) d.steps = steps;
  return d;
}

/* ---------- ER ---------- */
interface ErEntity {
  id: string;
  label: string;
  alias?: string;
  attributes: { type: string; name: string; keys: string[]; comment: string }[];
}
interface ErRelationship {
  entityA: string;
  entityB: string;
  roleA: string;
  relSpec: { cardA: string; cardB: string; relType: string };
}

const CARD: Record<string, Arrowhead> = {
  ONLY_ONE: 'bar',
  ZERO_OR_ONE: 'bar',
  ONE_OR_MORE: 'crowfoot',
  ZERO_OR_MORE: 'crowfoot',
  MD_PARENT: 'bar',
};

function convertEr(db: { getEntities(): Map<string, ErEntity>; getRelationships(): ErRelationship[]; getDirection?(): string }): Diagram {
  const d = emptyDiagram('erd', DIRS[db.getDirection?.() ?? 'LR'] ?? 'right');
  const byId = new Map<string, string>();
  db.getEntities().forEach((e, key) => {
    const name = cleanLabel(e.alias || e.label || key);
    byId.set(e.id, name);
    byId.set(key, name);
    const fields: FieldDef[] = e.attributes.map((a) => ({ name: a.name, type: a.type, tags: a.keys.map((k) => k.toLowerCase()) }));
    d.tables.set(name, { name, attrs: {}, fields });
  });
  db.getRelationships().forEach((r) => {
    const a = byId.get(r.entityA) ?? r.entityA;
    const b = byId.get(r.entityB) ?? r.entityB;
    d.edges.push(
      edge(a, b, {
        label: cleanLabel(r.roleA) || undefined,
        dashed: r.relSpec.relType === 'NON_IDENTIFYING',
        // cardB is drawn at entity A's end, cardA at entity B's end
        startHead: CARD[r.relSpec.cardB] ?? 'bar',
        endHead: CARD[r.relSpec.cardA] ?? 'bar',
      }),
    );
  });
  return d;
}

/* ---------- class ---------- */
interface ClassMember {
  text?: string;
  id?: string;
}
interface ClassNode {
  id: string;
  label?: string;
  members: ClassMember[];
  methods: ClassMember[];
  annotations: string[];
}
interface ClassRelation {
  id1: string;
  id2: string;
  title?: string;
  relation: { type1: number | string; type2: number | string; lineType: number };
}

// Mermaid relation types: 0 aggregation, 1 extension, 2 composition, 3 dependency, 4 lollipop
const CLASS_HEADS: Record<string, Arrowhead> = { '0': 'diamond-outline', '1': 'triangle-outline', '2': 'diamond', '3': 'arrow', '4': 'dot' };

function convertClass(db: { getClasses(): Map<string, ClassNode>; getRelations(): ClassRelation[]; getDirection?(): string }): Diagram {
  const d = emptyDiagram('erd', DIRS[db.getDirection?.() ?? 'TB'] ?? 'down');
  const memberLine = (m: ClassMember) => cleanLabel(m.text ?? m.id ?? '');
  db.getClasses().forEach((c) => {
    const fields: FieldDef[] = [];
    c.annotations?.forEach((a) => fields.push({ name: `«${a}»`, type: '', tags: [] }));
    c.members.forEach((m) => fields.push({ name: memberLine(m), type: '', tags: [] }));
    if (c.members.length && c.methods.length) fields.push({ name: '—', type: '', tags: [] });
    c.methods.forEach((m) => fields.push({ name: memberLine(m), type: '', tags: [] }));
    d.tables.set(c.id, { name: c.id, attrs: { label: cleanLabel(c.label || c.id), kind: 'class' }, fields });
  });
  db.getRelations().forEach((r) => {
    d.edges.push(
      edge(r.id1, r.id2, {
        label: r.title ? cleanLabel(r.title) : undefined,
        dashed: r.relation.lineType === 1,
        startHead: CLASS_HEADS[String(r.relation.type1)] ?? 'none',
        endHead: CLASS_HEADS[String(r.relation.type2)] ?? 'none',
      }),
    );
  });
  return d;
}

/* ---------- state (and other layout-data diagrams) ---------- */
interface LayoutNode {
  id: string;
  label?: string;
  shape?: string;
  parentId?: string;
  isGroup?: boolean;
}
interface LayoutEdge {
  start?: string;
  end?: string;
  label?: string;
  arrowTypeEnd?: string;
  arrowTypeStart?: string;
  pattern?: string;
}

function convertLayoutData(data: { nodes: LayoutNode[]; edges: LayoutEdge[] }, direction?: string): Diagram {
  const d = emptyDiagram('flowchart', DIRS[direction ?? 'TB'] ?? 'down');
  data.nodes.forEach((n) => {
    if (n.isGroup) d.groups.set(n.id, { name: n.id, attrs: { label: cleanLabel(n.label) || n.id }, parent: n.parentId });
  });
  data.nodes.forEach((n) => {
    if (n.isGroup) return;
    const s = n.shape ?? '';
    const shape =
      s === 'stateStart' ? 'start' : s === 'stateEnd' ? 'end' : s === 'choice' ? 'diamond' : s === 'fork' || s === 'join' ? 'bar' : s === 'note' ? 'sticky' : 'rectangle';
    const label = shape === 'start' || shape === 'end' || shape === 'bar' ? '' : cleanLabel(n.label) || n.id;
    d.nodes.set(n.id, node(n.id, label, { shape }, n.parentId && d.groups.has(n.parentId) ? n.parentId : undefined));
  });
  data.edges.forEach((e) => {
    if (!e.start || !e.end) return;
    d.edges.push(
      edge(e.start, e.end, {
        label: cleanLabel(e.label) || undefined,
        dashed: e.pattern === 'dotted' || e.pattern === 'dashed',
        endHead: e.arrowTypeEnd && e.arrowTypeEnd !== 'none' ? 'triangle' : 'none',
        endArrow: !!e.arrowTypeEnd && e.arrowTypeEnd !== 'none',
      }),
    );
  });
  return d;
}

export type MermaidResult =
  | { kind: 'diagram'; diagram: Diagram; type: string }
  /** Drawn by position rather than laid out (mind maps, timelines, kanban: dsl/mermaid-boards.ts). */
  | { kind: 'elements'; type: string; build: (style: StyleDefaults) => XElement[] }
  | { kind: 'image'; svg: string; width: number; height: number; type: string }
  | { kind: 'error'; errors: ParseError[] };

let renderCount = 0;

export async function convertMermaid(code: string): Promise<MermaidResult> {
  // C4 (Mermaid's C4 diagrams and C4-PlantUML share their macros) has its own converter: dsl/c4.ts
  if (isC4(code)) return { kind: 'diagram', type: 'c4', diagram: parseC4(code).diagram };
  init();
  let diagram;
  try {
    diagram = await mermaid.mermaidAPI.getDiagramFromText(code);
  } catch (err) {
    const msg = (err as Error)?.message ?? String(err);
    const line = Number(msg.match(/line (\d+)/i)?.[1] ?? 0);
    return { kind: 'error', errors: [{ line, message: t('lint.mermaidError', { message: msg.split('\n')[0] }) }] };
  }
  const type = diagram.type;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const db = diagram.db as any;
  try {
    if (type.startsWith('flowchart') || type === 'graph') return { kind: 'diagram', type, diagram: convertFlowchart(db) };
    if (type === 'sequence') return { kind: 'diagram', type, diagram: convertSequence(db) };
    if (type === 'er') return { kind: 'diagram', type, diagram: convertEr(db) };
    if (type.startsWith('class')) return { kind: 'diagram', type, diagram: convertClass(db) };
    if (type.startsWith('state')) return { kind: 'diagram', type, diagram: convertLayoutData(db.getData(), db.getDirection?.()) };
    if (type === 'mindmap') {
      const root = db.getMindmap?.() as MindmapNode | null;
      if (root) return { kind: 'elements', type, build: (style) => mindmapElements(clean(root), style) };
    }
    if (type === 'timeline') {
      const title = db.getCommonDb?.().getDiagramTitle?.() as string | undefined;
      const sections = (db.getSections?.() ?? []) as string[];
      const periods = ((db.getTasks?.() ?? []) as TimelinePeriod[]).map((p) => ({ section: p.section, task: cleanLabel(p.task), events: p.events.map(cleanLabel) }));
      return { kind: 'elements', type, build: (style) => timelineElements(title ? cleanLabel(title) : undefined, sections.map(cleanLabel), periods, style) };
    }
    if (type === 'kanban') {
      const nodes = ((db.getData?.().nodes ?? []) as KanbanNode[]).map((n) => ({ ...n, label: cleanLabel(n.label) }));
      return { kind: 'elements', type, build: (style) => kanbanElements(nodes, style) };
    }
    const more = convertMore(type, db, cleanLabel);
    if (more) return more;
  } catch {
    /* fall through to image rendering */
  }
  // Anything else: let Mermaid render it and insert the SVG as an image.
  try {
    const { svg } = await mermaid.render(`xd-mermaid-${++renderCount}`, code);
    const vb = svg.match(/viewBox="([\d.\-\s]+)"/)?.[1]?.split(/\s+/).map(Number);
    const width = vb?.[2] || 600;
    const height = vb?.[3] || 400;
    // give the image an explicit size so it renders consistently everywhere
    const sized = svg.replace(/<svg([^>]*?)\swidth="[^"]*"/, '<svg$1').replace(/<svg/, `<svg width="${width}" height="${height}"`).replace(/max-width:[^;"]*;?/, '');
    return { kind: 'image', type, svg: sized, width, height };
  } catch (err) {
    return { kind: 'error', errors: [{ line: 0, message: t('lint.mermaidRenderFailed', { message: (err as Error).message }) }] };
  }
}

/** Mermaid's parse error for the code, in plain words, or null when it parses. */
export async function mermaidError(code: string): Promise<{ line: number; message: string } | null> {
  if (isC4(code)) return parseC4(code).diagram.errors[0] ?? null;
  init();
  try {
    await mermaid.parse(code);
    return null;
  } catch (err) {
    const msg = (err as Error)?.message ?? String(err);
    const line = Number(msg.match(/on line (\d+)/i)?.[1] ?? 0);
    const got = msg.match(/got '([^']+)'/)?.[1];
    const SYMBOLS: Record<string, string> = { MINUS: '-', AMP: '&', PIPE: '|', COLON: ':', SEMI: ';', TAGEND: '>', TAGSTART: '<', COMMA: ',', MULT: '*', PS: '(', PE: ')', SQS: '[', SQE: ']', DIAMOND_START: '{', DIAMOND_STOP: '}' };
    const message =
      got === 'EOF'
        ? t('lint.mermaidEndsEarly')
        : got === 'NEWLINE'
          ? t('lint.mermaidLineEndsEarly')
          : got && SYMBOLS[got]
            ? t('lint.mermaidUnexpected', { symbol: SYMBOLS[got] })
            : /lexical/i.test(msg)
              ? t('lint.mermaidUnknownText')
              : t('lint.mermaidCheckSyntax');
    return { line, message };
  }
}
