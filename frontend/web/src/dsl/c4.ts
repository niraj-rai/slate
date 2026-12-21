/**
 * C4 diagrams as code, in the macro syntax that C4-PlantUML and Mermaid's `C4Context`, `C4Container`,
 * `C4Component`, `C4Dynamic` and `C4Deployment` share:
 *
 *   C4Container                                   (or @startuml … @enduml, with !include lines)
 *   title Online bookshop
 *   Person(customer, "Customer", "Buys books")
 *   System_Boundary(shop, "Online bookshop") {
 *     Container(api, "API", "Node.js", "Business logic")
 *     ContainerDb(db, "Database", "Postgres", "Orders")
 *   }
 *   Rel(customer, api, "Uses", "HTTPS")
 *   Rel_D(api, db, "Reads and writes", "SQL")
 *
 * The code becomes a Diagram that the layout engine draws as ordinary editable shapes in the C4 look:
 * people, systems, containers and components as tinted boxes (grey when external, a cylinder for a
 * database, a queue icon for a queue), boundaries and deployment nodes as frames, and relationships as
 * dashed arrows labelled with what they do and how. `Rel_U/D/L/R` steer the layout. Styling macros
 * (`UpdateElementStyle`, `AddRelTag`, `SHOW_LEGEND()`…) are accepted and ignored; `!include` lines are
 * skipped, never fetched.
 */
import type { Diagram, Direction, EdgeDef, ParseError } from './parser';
import { t } from '../i18n';
import { distance } from './lint';

type Family = 'person' | 'system' | 'container' | 'component';
type Variant = 'plain' | 'db' | 'queue';

interface ElementMacro {
  family: Family;
  variant: Variant;
  ext: boolean;
  params: string[];
}
interface BoundaryMacro {
  params: string[];
  /** The kind shown after the name, unless the code gives a `type`. */
  kind: string;
}

const SYSTEM_PARAMS = ['alias', 'label', 'descr', 'sprite', 'tags', 'link', 'type', 'baseShape'];
const TECH_PARAMS = ['alias', 'label', 'techn', 'descr', 'sprite', 'tags', 'link', 'baseShape'];
const REL_PARAMS = ['from', 'to', 'label', 'techn', 'descr', 'sprite', 'tags', 'link'];

const ELEMENTS: Record<string, ElementMacro> = {
  Person: { family: 'person', variant: 'plain', ext: false, params: ['alias', 'label', 'descr', 'sprite', 'tags', 'link', 'type'] },
  Person_Ext: { family: 'person', variant: 'plain', ext: true, params: ['alias', 'label', 'descr', 'sprite', 'tags', 'link', 'type'] },
};
for (const [base, family] of [['System', 'system'], ['Container', 'container'], ['Component', 'component']] as const) {
  for (const [suffix, variant] of [['', 'plain'], ['Db', 'db'], ['Queue', 'queue']] as const) {
    for (const ext of [false, true]) {
      ELEMENTS[`${base}${suffix}${ext ? '_Ext' : ''}`] = { family, variant, ext, params: family === 'system' ? SYSTEM_PARAMS : TECH_PARAMS };
    }
  }
}

const NODE_PARAMS = ['alias', 'label', 'type', 'descr', 'sprite', 'tags', 'link'];
const BOUNDARIES: Record<string, BoundaryMacro> = {
  Boundary: { params: ['alias', 'label', 'type', 'tags', 'link', 'descr'], kind: '' },
  Enterprise_Boundary: { params: ['alias', 'label', 'tags', 'link'], kind: 'Enterprise' },
  System_Boundary: { params: ['alias', 'label', 'tags', 'link'], kind: 'Software System' },
  Container_Boundary: { params: ['alias', 'label', 'tags', 'link'], kind: 'Container' },
};
for (const name of ['Deployment_Node', 'Node']) for (const side of ['', '_L', '_R']) BOUNDARIES[`${name}${side}`] = { params: NODE_PARAMS, kind: 'Deployment Node' };

type Dir = 'U' | 'D' | 'L' | 'R';
interface RelMacro {
  bi: boolean;
  back: boolean;
  dir?: Dir;
  neighbor: boolean;
  /** RelIndex: an explicit step number first */
  indexed: boolean;
}
const RELS: Record<string, RelMacro> = {
  RelIndex: { bi: false, back: false, neighbor: false, indexed: true },
};
const DIR_NAMES: [string, Dir][] = [['U', 'U'], ['Up', 'U'], ['D', 'D'], ['Down', 'D'], ['L', 'L'], ['Left', 'L'], ['R', 'R'], ['Right', 'R']];
for (const bi of [false, true]) {
  const base = bi ? 'BiRel' : 'Rel';
  RELS[base] = { bi, back: false, neighbor: false, indexed: false };
  RELS[`${base}_Neighbor`] = { bi, back: false, neighbor: true, indexed: false };
  for (const [name, dir] of DIR_NAMES) RELS[`${base}_${name}`] = { bi, back: false, dir, neighbor: false, indexed: false };
}
RELS.Rel_Back = { bi: false, back: true, neighbor: false, indexed: false };
RELS.Rel_Back_Neighbor = { bi: false, back: true, neighbor: true, indexed: false };
for (const [name, dir] of DIR_NAMES) RELS[`RelIndex_${name}`] = { bi: false, back: false, dir, neighbor: false, indexed: true };

/** Styling, legend and layout-hint macros: accepted, and apart from the layout ones, ignored. */
const IGNORED = /^(Update\w*|Add\w*Tag|Add\w*Style|SHOW_\w+|HIDE_\w+|LAYOUT_\w+|SET_\w+|Set\w+|Lay_\w+|increment|setIndex|RoundedBoxShape|EightSidedShape|DashedLine|DottedLine|BoldLine|SolidLine|Legend\w*)$/;
/** PlantUML lines that aren't macros and don't draw anything here. */
const PLANTUML_SKIP = /^(@startuml|@enduml|!|skinparam\b|hide\b|show\b|scale\b|caption\b|header\b|footer\b|autonumber\b)/i;

/** Every macro name the converter knows, for "did you mean". */
export const C4_MACROS = [
  ...Object.keys(ELEMENTS),
  ...Object.keys(BOUNDARIES),
  ...Object.keys(RELS),
  'UpdateLayoutConfig', 'UpdateElementStyle', 'UpdateRelStyle', 'UpdateBoundaryStyle', 'AddElementTag', 'AddRelTag', 'AddBoundaryTag',
  'SHOW_LEGEND', 'SHOW_FLOATING_LEGEND', 'LAYOUT_WITH_LEGEND', 'LAYOUT_TOP_DOWN', 'LAYOUT_LEFT_RIGHT', 'LAYOUT_LANDSCAPE', 'LAYOUT_AS_SKETCH',
  'HIDE_STEREOTYPE', 'SHOW_PERSON_OUTLINE', 'Lay_U', 'Lay_D', 'Lay_L', 'Lay_R',
];

/** One finding about the code: an error stops it drawing, a warning doesn't. */
export interface C4Problem {
  /** 1-based */
  line: number;
  severity: 'error' | 'warning';
  message: string;
  /** The text on the line it is about (a macro name or an alias), to underline. */
  word?: string;
  /** A replacement for `word` that fixes it. */
  fix?: string;
}

export interface C4Result {
  diagram: Diagram;
  problems: C4Problem[];
}

/** Splits a macro's arguments on commas outside quotes and brackets. */
function splitArgs(src: string): string[] {
  const out: string[] = [];
  let cur = '';
  let quote = false;
  let depth = 0;
  for (const ch of src) {
    if (ch === '"') quote = !quote;
    else if (!quote && (ch === '(' || ch === '{' || ch === '[')) depth++;
    else if (!quote && (ch === ')' || ch === '}' || ch === ']')) depth--;
    if (ch === ',' && !quote && depth <= 0) {
      out.push(cur.trim());
      cur = '';
    } else cur += ch;
  }
  if (cur.trim() || out.length) out.push(cur.trim());
  return out;
}

/** Text as C4 writes it: quoted or bare, with `\n` for a new line and PlantUML/HTML markup removed. */
function text(raw: string | undefined): string {
  return (raw ?? '')
    .trim()
    .replace(/^"(.*)"$/s, '$1')
    .replace(/\\n/g, '\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/?[a-z][^>]*>/gi, '')
    .replace(/\*\*(.*?)\*\*/g, '$1')
    .replace(/\/\/(.*?)\/\//g, '$1')
    .trim();
}

/** Positional and `$name=value` arguments, by parameter name. */
function bind(params: string[], args: string[]): Record<string, string> {
  const out: Record<string, string> = {};
  let i = 0;
  for (const a of args) {
    const named = a.match(/^\$(\w+)\s*=\s*(.*)$/s);
    if (named) out[named[1]] = text(named[2]);
    else if (i < params.length) out[params[i++]] = text(a);
  }
  return out;
}

/** Wraps a description to lines of about `width` characters, keeping its own line breaks. */
function wrap(s: string, width = 30): string {
  return s
    .split('\n')
    .map((para) => {
      const lines: string[] = [];
      let line = '';
      for (const word of para.split(/\s+/).filter(Boolean)) {
        if (line && line.length + 1 + word.length > width) {
          lines.push(line);
          line = word;
        } else line = line ? `${line} ${word}` : word;
      }
      if (line) lines.push(line);
      return lines.join('\n');
    })
    .join('\n');
}

const FAMILY_KIND: Record<Family, string> = { person: 'Person', system: 'Software System', container: 'Container', component: 'Component' };
const FAMILY_COLOR: Record<Family, string> = { person: 'blue', system: 'blue', container: 'teal', component: 'purple' };

/** The bracketed kind under an element's name: `[Person]`, `[External System]`, `[Container: Node.js]`. */
function kindText(m: ElementMacro, techn: string | undefined, type: string | undefined): string {
  const base = type || (m.ext ? `External ${FAMILY_KIND[m.family] === 'Software System' ? 'System' : FAMILY_KIND[m.family]}` : FAMILY_KIND[m.family]);
  return techn ? `${base}: ${techn}` : base;
}

/** The known macro an unknown name most likely meant, if one is close. */
function closestMacro(name: string): string | undefined {
  const lower = name.toLowerCase();
  const same = C4_MACROS.find((m) => m.toLowerCase() === lower);
  if (same) return same;
  let best: string | undefined;
  let bestD = Infinity;
  for (const m of C4_MACROS) {
    const d = distance(lower, m.toLowerCase());
    if (d < bestD) [best, bestD] = [m, d];
  }
  return bestD <= Math.max(2, Math.floor(name.length / 4)) ? best : undefined;
}

interface PendingRel {
  macro: RelMacro;
  name: string;
  args: Record<string, string>;
  line: number;
}

/** Parses C4 code (Mermaid's C4 diagrams or C4-PlantUML) into a Diagram and a list of problems. */
export function parseC4(code: string): C4Result {
  const d: Diagram = { kind: 'flowchart', direction: 'down', nodes: new Map(), groups: new Map(), edges: [], tables: new Map(), errors: [] };
  const problems: C4Problem[] = [];
  const defined = new Map<string, number>();
  const stack: { alias: string; line: number }[] = [];
  const rels: PendingRel[] = [];
  let pendingBoundary: { alias: string; line: number } | null = null;
  let skipBlock = 0;
  let header = false;
  const lines = code.split('\n');

  const define = (alias: string, line: number): boolean => {
    if (!alias) return false;
    const was = defined.get(alias);
    if (was !== undefined) {
      problems.push({ line, severity: 'error', message: t('lint.c4Duplicate', { alias, line: was }), word: alias });
      return false;
    }
    defined.set(alias, line);
    return true;
  };

  for (let i = 0; i < lines.length; i++) {
    const lineNo = i + 1;
    let s = lines[i].trim();
    // block comments: /' … '/
    if (s.startsWith("/'")) {
      while (i < lines.length && !lines[i].includes("'/")) i++;
      continue;
    }
    if (!s || s.startsWith('%%') || s.startsWith("'")) continue;
    // skinparam blocks and other { … } blocks that don't draw
    if (skipBlock) {
      if (s.endsWith('{')) skipBlock++;
      if (s === '}') skipBlock--;
      continue;
    }
    if (!header && /^C4(Context|Container|Component|Dynamic|Deployment)\b/.test(s)) {
      header = true;
      continue;
    }
    if (PLANTUML_SKIP.test(s)) {
      if (s.endsWith('{')) skipBlock = 1;
      continue;
    }
    if (/^left\s+to\s+right\s+direction$/i.test(s)) {
      d.direction = 'right';
      continue;
    }
    if (/^top\s+to\s+bottom\s+direction$/i.test(s)) {
      d.direction = 'down';
      continue;
    }
    const title = s.match(/^title\s+(.*)$/i);
    if (title) {
      d.title = text(title[1]);
      continue;
    }
    if (s === '{') {
      if (pendingBoundary) stack.push(pendingBoundary);
      else problems.push({ line: lineNo, severity: 'error', message: t('lint.c4StrayBrace') });
      pendingBoundary = null;
      continue;
    }
    pendingBoundary = null;
    if (s === '}') {
      if (!stack.pop()) problems.push({ line: lineNo, severity: 'error', message: t('lint.c4ExtraBrace') });
      continue;
    }
    // a macro's brackets may run over several lines
    const start = lineNo;
    const opens = (x: string) => {
      let n = 0;
      let q = false;
      for (const ch of x) {
        if (ch === '"') q = !q;
        else if (!q && ch === '(') n++;
        else if (!q && ch === ')') n--;
      }
      return n;
    };
    while (opens(s) > 0 && i + 1 < lines.length && /^\s*\w+\s*\(/.test(s)) s += ` ${lines[++i].trim()}`;
    const m = s.match(/^([A-Za-z_]\w*)\s*\((.*)\)\s*(\{)?\s*$/s);
    if (!m) {
      const name = s.match(/^([A-Za-z_]\w*)\s*\(/)?.[1];
      if (name && opens(s) > 0) problems.push({ line: start, severity: 'error', message: t('lint.c4UnclosedParen', { name }), word: name });
      else problems.push({ line: start, severity: 'error', message: t('lint.c4NotAMacro'), word: s.split(/\s+/)[0] });
      continue;
    }
    const [, name, argSrc, brace] = m;
    const args = splitArgs(argSrc);

    const el = ELEMENTS[name];
    if (el) {
      const a = bind(el.params, args);
      if (!a.alias || !a.label) {
        problems.push({ line: start, severity: 'error', message: t('lint.c4NeedsAliasLabel', { name }), word: name });
        continue;
      }
      if (!define(a.alias, start)) continue;
      const attrs: Record<string, string> = {
        label: [a.label, `[${kindText(el, a.techn, el.family === 'person' || el.family === 'system' ? a.type : undefined)}]`, a.descr ? wrap(a.descr) : ''].filter(Boolean).join('\n'),
        color: el.ext ? 'gray' : FAMILY_COLOR[el.family],
      };
      if (el.family === 'person') attrs.icon = 'user';
      if (el.variant === 'db') attrs.shape = 'cylinder';
      if (el.variant === 'queue') attrs.icon = 'queue';
      d.nodes.set(a.alias, { name: a.alias, attrs, parent: stack.at(-1)?.alias || undefined, line: start });
      // tolerated: elements hold nothing, but the braces must still balance
      if (brace) stack.push({ alias: '', line: start });
      continue;
    }

    const bd = BOUNDARIES[name];
    if (bd) {
      const a = bind(bd.params, args);
      if (!a.alias || !a.label) {
        problems.push({ line: start, severity: 'error', message: t('lint.c4NeedsAliasLabel', { name }), word: name });
        if (brace) stack.push({ alias: '', line: start });
        continue;
      }
      const ok = define(a.alias, start);
      const kind = a.type || bd.kind;
      if (ok) d.groups.set(a.alias, { name: a.alias, attrs: { label: kind ? `${a.label} [${kind}]` : a.label, color: 'gray', line: 'dashed' }, parent: stack.at(-1)?.alias || undefined });
      const entry = { alias: ok ? a.alias : '', line: start };
      if (brace) stack.push(entry);
      else pendingBoundary = entry;
      continue;
    }

    const rel = RELS[name];
    if (rel) {
      const a = bind(rel.indexed ? ['index', ...REL_PARAMS] : REL_PARAMS, args);
      if (!a.from || !a.to) {
        problems.push({ line: start, severity: 'error', message: t('lint.c4RelNeedsEnds', { name }), word: name });
        continue;
      }
      rels.push({ macro: rel, name, args: a, line: start });
      continue;
    }

    if (IGNORED.test(name)) {
      if (/^LAYOUT_(LEFT_RIGHT|LANDSCAPE)$/.test(name)) d.direction = 'right';
      if (name === 'LAYOUT_TOP_DOWN') d.direction = 'down';
      if (name === 'LAYOUT_AS_SKETCH') d.look = 'sketch';
      continue;
    }

    const guess = closestMacro(name);
    problems.push({
      line: start,
      severity: 'warning',
      message: guess ? t('lint.c4UnknownMacroSuggest', { name, suggestion: guess }) : t('lint.c4UnknownMacro', { name }),
      word: name,
      fix: guess,
    });
  }
  for (const open of stack) problems.push({ line: open.line, severity: 'error', message: t('lint.c4Unclosed') });

  // relationships last, once every alias is known; the code's direction decides which way each one runs
  const forward: Record<Direction, Dir> = { down: 'D', up: 'U', right: 'R', left: 'L' };
  const OPPOSITE: Record<Dir, Dir> = { U: 'D', D: 'U', L: 'R', R: 'L' };
  for (const r of rels) {
    let ok = true;
    for (const alias of [r.args.from, r.args.to]) {
      const at = defined.get(alias);
      if (at === undefined) {
        problems.push({ line: r.line, severity: 'error', message: t('lint.c4UnknownAlias', { alias }), word: alias });
        ok = false;
      } else if (at > r.line) problems.push({ line: r.line, severity: 'warning', message: t('lint.c4UsedBeforeDefined', { alias, line: at }), word: alias });
    }
    if (!ok) continue;
    let [from, to] = r.macro.back ? [r.args.to, r.args.from] : [r.args.from, r.args.to];
    const label = [r.args.index ? `${r.args.index}: ${r.args.label ?? ''}`.trim() : r.args.label, r.args.techn ? `[${r.args.techn}]` : ''].filter(Boolean).join('\n');
    const e: EdgeDef = { from, to, startArrow: r.macro.bi, endArrow: true, dashed: true, label: label || undefined, line: r.line, startHead: r.macro.bi ? 'triangle' : 'none', endHead: 'triangle' };
    let dir = r.macro.dir;
    if (r.macro.neighbor && !dir) dir = d.direction === 'down' || d.direction === 'up' ? 'R' : 'D';
    if (r.macro.back && dir) dir = OPPOSITE[dir];
    if (dir === OPPOSITE[forward[d.direction]]) {
      // laid out the other way round, drawn pointing the same way
      [from, to] = [to, from];
      Object.assign(e, { from, to, startHead: e.endHead, endHead: e.startHead, startArrow: e.endArrow, endArrow: e.startArrow });
    } else if (dir && dir !== forward[d.direction]) e.sideBySide = true;
    d.edges.push(e);
  }

  d.errors = problems.filter((p) => p.severity === 'error').map((p): ParseError => ({ line: p.line, message: p.message }));
  return { diagram: d, problems };
}

/** A C4 problem placed in the code (character offsets), as the code editor's linter wants it. */
export interface C4Placed extends C4Problem {
  from: number;
  to: number;
}

/** Every problem in C4 code, placed at the word it is about (or the whole line). */
export function c4Problems(code: string): C4Placed[] {
  const lines = code.split('\n');
  const starts: number[] = [];
  lines.reduce((n, l) => (starts.push(n), n + l.length + 1), 0);
  return parseC4(code).problems.map((p) => {
    const i = Math.min(Math.max(p.line - 1, 0), lines.length - 1);
    const text = lines[i] ?? '';
    const at = p.word ? text.search(new RegExp(`\\b${p.word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`)) : -1;
    const lead = text.length - text.trimStart().length;
    const from = starts[i] + (at >= 0 ? at : lead);
    const to = at >= 0 ? from + p.word!.length : starts[i] + Math.max(text.trimEnd().length, lead + 1);
    return { ...p, from, to };
  });
}
