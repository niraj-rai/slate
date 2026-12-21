import type { Arrowhead } from '../types';
import { t } from '../i18n';

/**
 * Diagram-as-code language.
 *
 *   flowchart | sequence | erd | swimlane   (first line, optional — defaults to flowchart)
 *   title My diagram
 *   subtitle One line under the title     (`\n` in a title, label or edge label starts a new line)
 *   direction right|left|down|up
 *   animate auto                 every arrow and line moves (as the "Animate board" button)
 *   Name [icon: server, color: blue, shape: cylinder, label: "Text"]
 *   group Name [color: green] { ...nodes... }
 *   A > B, C > D: label      arrows: >  <  <>  -  --  -->  <--  <-->
 *   A > B: label [color: red]   edge properties go after the ':'
 *   A > B: [animate: flow]      Node [animate: pulse, enter: fade]   animations
 *   erd:  table [icon: x] { field type pk }   and   a.id < b.a_id
 *   swimlane:  lane Name [color: blue] { ...steps... }   phases A, B, C   Step [phase: B]
 */

export type DiagramKind = 'flowchart' | 'sequence' | 'erd' | 'swimlane';
export type Direction = 'right' | 'left' | 'down' | 'up';
export type Attrs = Record<string, string>;

export interface NodeDef {
  name: string;
  attrs: Attrs;
  parent?: string;
  line: number;
}
export interface GroupDef {
  name: string;
  attrs: Attrs;
  parent?: string;
}
export interface EdgeDef {
  from: string;
  to: string;
  startArrow: boolean;
  endArrow: boolean;
  dashed: boolean;
  label?: string;
  /** Line colour (`A > B: label [color: red]`). */
  color?: string;
  /** All edge properties, e.g. `[color: red, animate: flow]`. */
  attrs?: Attrs;
  line: number;
  /** Explicit arrowheads (used by imports such as Mermaid); override startArrow/endArrow. */
  startHead?: Arrowhead;
  endHead?: Arrowhead;
  /** Left out of the layout's ranking, so the two ends can sit side by side (C4's `Rel_L`/`Rel_R`). */
  sideBySide?: boolean;
}
export interface FieldDef {
  name: string;
  type: string;
  tags: string[];
}
export interface TableDef {
  name: string;
  attrs: Attrs;
  fields: FieldDef[];
}
export interface ParseError {
  line: number;
  /** shown to people, in their language */
  message: string;
  /** what went wrong, for code that reacts to particular errors (the message is translated) */
  code?: 'unexpectedBrace' | 'missingBrace' | 'unknownTable';
  /** the group or table the error is about */
  name?: string;
}
/** Blocks around messages in a sequence diagram (`loop`, `alt`/`else`, `opt`, …). `rect` only shades its messages. */
export type SeqBlockKind = 'loop' | 'alt' | 'opt' | 'par' | 'critical' | 'break' | 'rect';
/** One row of a sequence diagram, top to bottom. */
export type SeqStep =
  /** `edge` is an index into `Diagram.edges` */
  | { type: 'message'; edge: number }
  /** `from` and `to` are the same participant unless the note spans two (`note over A,B`) */
  | { type: 'note'; from: string; to: string; placement: 'left' | 'right' | 'over'; text: string }
  /** `label` is the condition; for `rect` it is the shading colour */
  | { type: 'start'; block: SeqBlockKind; label: string }
  /** `else`, `and` or `option` inside the open block */
  | { type: 'divider'; label: string }
  | { type: 'end' };

/** One row of a `legend { }` block: `Name [shape: diamond, color: orange]: what it means`. */
export interface LegendItemDef {
  name: string;
  attrs: Attrs;
  desc?: string;
  line: number;
}

/** A legend for the diagram: `legend [title: Key, layout: horizontal] { … }`, or `legend auto` to make it from the diagram. */
export interface LegendDef {
  attrs: Attrs;
  /** Items made from the diagram's colours, shapes and lines (before any listed ones). */
  auto: boolean;
  items: LegendItemDef[];
  line: number;
}

/** `legend`, `legend auto`, either with [properties], and with `{` when items follow. */
export const LEGEND_LINE = /^legend(?:\s+(auto))?\s*(?:\[(.*)\])?\s*(\{)?$/i;

export interface Diagram {
  kind: DiagramKind;
  title?: string;
  /** `subtitle …`: a line of smaller text under the title. */
  subtitle?: string;
  direction: Direction;
  routing?: 'straight' | 'elbow' | 'curved';
  look?: 'sketch' | 'clean';
  /** `animate auto`: arrows and lines without their own animation move, as with "Animate board". */
  autoAnimate?: boolean;
  nodes: Map<string, NodeDef>;
  groups: Map<string, GroupDef>;
  edges: EdgeDef[];
  tables: Map<string, TableDef>;
  /** swimlane: the phases (columns of a cross-functional flowchart), in order. */
  phases?: string[];
  /** Sequence diagrams: messages, notes and blocks in order. Omitted, the edges are the messages in order. */
  steps?: SeqStep[];
  legend?: LegendDef;
  errors: ParseError[];
}

const OPS: Record<string, { s: boolean; e: boolean; d: boolean }> = {
  '<-->': { s: true, e: true, d: true },
  '<--': { s: true, e: false, d: true },
  '-->': { s: false, e: true, d: true },
  '<>': { s: true, e: true, d: false },
  '--': { s: false, e: false, d: true },
  '>': { s: false, e: true, d: false },
  '<': { s: true, e: false, d: false },
  '-': { s: false, e: false, d: false },
};
/** First lines that start a swimlane (cross-functional) diagram. */
export const SWIMLANE_KINDS = ['swimlane', 'swimlanes', 'lanes', 'cross-functional'];

const OP_RE = /\s+(<-->|<--|-->|<>|--|>|<|-)\s+/;

/** `\n` in a label, title or edge label starts a new line. */
export const unescapeText = (s: string) => s.replace(/\\n/g, '\n');

export function parseAttrs(src: string | undefined): Attrs {
  const out: Attrs = {};
  if (!src) return out;
  for (const part of src.split(/,(?=(?:[^"]*"[^"]*")*[^"]*$)/)) {
    const m = part.match(/^\s*([\w-]+)\s*:\s*(.*?)\s*$/);
    if (m) {
      const key = m[1].toLowerCase();
      const value = m[2].replace(/^"(.*)"$/, '$1');
      out[key] = key === 'label' ? unescapeText(value) : value;
    }
  }
  return out;
}

/** Index of the ':' that starts an edge label: the first one outside [attrs] and "quotes", or -1. */
function labelColon(line: string): number {
  let depth = 0;
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') quoted = !quoted;
    else if (quoted) continue;
    else if (ch === '[') depth++;
    else if (ch === ']') depth = Math.max(0, depth - 1);
    else if (ch === ':' && depth === 0) return i;
  }
  return -1;
}

function splitDecl(s: string): { name: string; attrs: Attrs } {
  const m = s.match(/^(.*?)\s*(?:\[(.*)\])?\s*$/);
  return { name: (m?.[1] ?? s).trim().replace(/^"(.*)"$/, '$1'), attrs: parseAttrs(m?.[2]) };
}

export function parseDiagram(code: string): Diagram {
  const d: Diagram = { kind: 'flowchart', direction: 'right', nodes: new Map(), groups: new Map(), edges: [], tables: new Map(), errors: [] };
  const stack: { type: 'group' | 'table' | 'legend'; name: string }[] = [];
  let sawContent = false;

  const ensureNode = (name: string, line: number) => {
    if (!name) return;
    if (d.kind === 'erd') return;
    if (!d.nodes.has(name) && !d.groups.has(name)) {
      const parent = [...stack].reverse().find((x) => x.type === 'group')?.name;
      d.nodes.set(name, { name, attrs: {}, parent, line });
    }
  };

  code.split('\n').forEach((raw, idx) => {
    const lineNo = idx + 1;
    const line = raw.replace(/(^|\s)\/\/.*$/, '').trim();
    if (!line) return;

    if (!sawContent) {
      sawContent = true;
      const k = line.toLowerCase();
      if (k === 'flowchart' || k === 'architecture' || k === 'flow') return;
      if (k === 'sequence' || k === 'sequence-diagram') {
        d.kind = 'sequence';
        return;
      }
      if (k === 'erd' || k === 'entity-relationship') {
        d.kind = 'erd';
        d.direction = 'right';
        return;
      }
      if (SWIMLANE_KINDS.includes(k)) {
        d.kind = 'swimlane';
        return;
      }
    }

    let m: RegExpMatchArray | null;
    if ((m = line.match(/^title\s*:?\s+(.+)$/i))) {
      d.title = unescapeText(m[1].trim());
      return;
    }
    if ((m = line.match(/^subtitle\s*:?\s+(.+)$/i))) {
      d.subtitle = unescapeText(m[1].trim());
      return;
    }
    if ((m = line.match(/^direction\s*:?\s+(\w+)$/i))) {
      const v = m[1].toLowerCase();
      const map: Record<string, Direction> = { right: 'right', lr: 'right', left: 'left', rl: 'left', down: 'down', tb: 'down', td: 'down', up: 'up', bt: 'up' };
      if (map[v]) d.direction = map[v];
      else d.errors.push({ line: lineNo, message: t('lint.parseUnknownDirection', { value: m[1] }) });
      return;
    }
    if ((m = line.match(/^(?:edges|routing)\s*:?\s+(straight|elbow|curved)$/i))) {
      d.routing = m[1].toLowerCase() as Diagram['routing'];
      return;
    }
    if ((m = line.match(/^animate\s*(?::\s*|\s+)(auto|on|all|off|none)$/i))) {
      d.autoAnimate = /^(auto|on|all)$/i.test(m[1]);
      return;
    }
    if (d.kind === 'swimlane' && (m = line.match(/^phases?\s*:?\s+(.+)$/i))) {
      d.phases = m[1].split(',').map((p) => p.trim().replace(/^"(.*)"$/, '$1')).filter(Boolean);
      return;
    }
    if ((m = line.match(/^(?:style|look)\s*:?\s+(sketch|clean)$/i))) {
      d.look = m[1].toLowerCase() as Diagram['look'];
      return;
    }
    if (line === '}') {
      if (!stack.pop()) d.errors.push({ line: lineNo, message: t('lint.parseUnexpectedBrace'), code: 'unexpectedBrace' });
      return;
    }

    // a legend, and the items of its block
    if (stack[stack.length - 1]?.type === 'legend') {
      const colon = labelColon(line);
      const { name, attrs } = splitDecl(colon > 0 ? line.slice(0, colon) : line);
      const desc = colon > 0 ? line.slice(colon + 1).trim().replace(/^"(.*)"$/, '$1') : '';
      if (name) d.legend!.items.push({ name, attrs, ...(desc ? { desc } : {}), line: lineNo });
      return;
    }
    if ((m = line.match(LEGEND_LINE))) {
      d.legend = { attrs: parseAttrs(m[2]), auto: !!m[1] || !m[3], items: [], line: lineNo };
      if (m[3]) stack.push({ type: 'legend', name: 'legend' });
      return;
    }

    // block opener
    if (line.endsWith('{')) {
      const head = line.slice(0, -1).trim().replace(d.kind === 'swimlane' ? /^(?:group|lane|pool)\s+/i : /^group\s+/i, '');
      const { name, attrs } = splitDecl(head);
      if (d.kind === 'erd') {
        d.tables.set(name, { name, attrs, fields: [] });
        stack.push({ type: 'table', name });
      } else {
        const parent = [...stack].reverse().find((x) => x.type === 'group')?.name;
        d.groups.set(name, { name, attrs, parent });
        d.nodes.delete(name);
        stack.push({ type: 'group', name });
      }
      return;
    }

    const top = stack[stack.length - 1];
    if (top?.type === 'table') {
      const parts = line.split(/\s+/);
      d.tables.get(top.name)!.fields.push({ name: parts[0], type: parts[1] ?? '', tags: parts.slice(2).map((t) => t.toLowerCase()) });
      return;
    }

    // edges
    if (OP_RE.test(line)) {
      let body = line;
      let label: string | undefined;
      let edgeAttrs: Attrs = {};
      const colon = labelColon(line);
      if (colon > 0) {
        const after = line.slice(colon + 1).trim();
        body = line.slice(0, colon);
        // edge properties: "A > B: label [color: red]" or "A > B: [color: red]"
        const m = after.match(/^(.*?)\s*\[([^\]]*)\]$/);
        if (m) edgeAttrs = parseAttrs(m[2]);
        label = unescapeText((m ? m[1] : after).trim()) || undefined;
      }
      const tokens = body.split(OP_RE);
      // tokens: name, op, name, op, name ...
      for (let i = 0; i + 2 < tokens.length; i += 2) {
        const op = OPS[tokens[i + 1]];
        const froms = tokens[i].split(',').map((s) => splitDecl(s.trim()).name).filter(Boolean);
        const tos = tokens[i + 2].split(',').map((s) => splitDecl(s.trim()).name).filter(Boolean);
        if (!froms.length || !tos.length) {
          d.errors.push({ line: lineNo, message: t('lint.parseEdgeMissingEnd') });
          continue;
        }
        for (const f of froms)
          for (const t of tos) {
            ensureNode(f, lineNo);
            ensureNode(t, lineNo);
            d.edges.push({ from: f, to: t, startArrow: op.s, endArrow: op.e, dashed: op.d, label: i + 2 === tokens.length - 1 ? label : undefined, color: edgeAttrs.color, attrs: edgeAttrs, line: lineNo });
          }
      }
      return;
    }

    // node declaration
    const { name, attrs } = splitDecl(line.replace(/^participant\s+/i, ''));
    if (!name) {
      d.errors.push({ line: lineNo, message: t('lint.parseCouldNotParse') });
      return;
    }
    if (d.kind === 'erd') {
      if (!d.tables.has(name)) d.tables.set(name, { name, attrs, fields: [] });
      return;
    }
    const parent = [...stack].reverse().find((x) => x.type === 'group')?.name;
    const existing = d.nodes.get(name);
    d.nodes.set(name, { name, attrs: { ...(existing?.attrs ?? {}), ...attrs }, parent: existing?.parent ?? parent, line: lineNo });
  });

  if (stack.length) {
    const name = stack[stack.length - 1].name;
    d.errors.push({ line: code.split('\n').length, message: t('lint.parseMissingBrace', { name }), code: 'missingBrace', name });
  }
  if (d.kind === 'erd') {
    for (const e of d.edges) {
      const [ft] = e.from.split('.');
      const [tt] = e.to.split('.');
      if (!d.tables.has(ft)) d.errors.push({ line: e.line, message: t('lint.parseUnknownTable', { name: ft }), code: 'unknownTable', name: ft });
      if (!d.tables.has(tt)) d.errors.push({ line: e.line, message: t('lint.parseUnknownTable', { name: tt }), code: 'unknownTable', name: tt });
    }
  }
  return d;
}
