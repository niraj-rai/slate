/**
 * Import from Eraser.io: converts Eraser diagram-as-code (flow charts, cloud architecture,
 * sequence diagrams and ERDs) into our own diagram language, so the result stays editable as
 * code. Eraser's REST API can't be called from a browser (it sends no CORS headers), so the
 * code is pasted from Eraser's code editor or read from a .eraserdiagram / Markdown file.
 *
 * Eraser's language is very close to ours; the differences handled here:
 *  - a first line naming the type (`cloud-architecture-diagram`, `sequence-diagram`, …), or none
 *  - groups without the `group` keyword, members separated by commas or on one line
 *  - properties on names inside connections (`A [icon: x] > B`) and after the label colon
 *  - names in "quotes" that may contain reserved characters
 *  - sequence blocks (loop, alt/else, opt, par/and, break), activations, `order`, `actor`
 *  - diagram-level styling (`colorMode`, `typeface`, `connectorStyle`, …) and legends
 */
import { t } from '../i18n';

export type EraserKind = 'flowchart' | 'architecture' | 'sequence' | 'erd' | 'bpmn';

export interface EraserDiagram {
  /** Our diagram code, ready for the code panel. */
  code: string;
  kind: EraserKind;
  title?: string;
  /** Eraser features that have no equivalent and were left out. */
  dropped: string[];
}

const HEADERS: Record<string, EraserKind> = {
  'flow-chart': 'flowchart',
  'flowchart-diagram': 'flowchart',
  'flowchart': 'flowchart',
  'flow-chart-diagram': 'flowchart',
  'cloud-architecture-diagram': 'architecture',
  'cloud-architecture': 'architecture',
  'architecture-diagram': 'architecture',
  'sequence-diagram': 'sequence',
  'entity-relationship-diagram': 'erd',
  'erd-diagram': 'erd',
  'bpmn-diagram': 'bpmn',
};

const OP = /^(<-->|<--|-->|<>|--|>|<|-)$/;
// A sequence block head is the bare keyword, optionally with [props] (a flow-chart group may be called "Loop").
const SEQ_BLOCK = /^(loop|alt|else|opt|par|and|break)(\s*\[.*\])?$/;
const STYLE_KEYS = /^(colorMode|styleMode|typeface|textSize|wrap|connectorStyle|autoNumber|notation|layout)\b\s*:?\s*(\S*)\s*$/i;
// Words our own parser reads as statements at the start of a line.
const OUR_KEYWORDS = /^(title|direction|edges|routing|style|look|participant|group|flowchart|architecture|flow|sequence|sequence-diagram|erd|entity-relationship)\b/i;
const NODE_ATTRS = new Set(['icon', 'color', 'label', 'shape']);
const SHAPES: Record<string, string> = { rectangle: '', circle: 'circle', ellipse: 'ellipse', oval: 'oval', diamond: 'diamond', cylinder: 'cylinder' };

/** Replaces everything inside "quotes" and [brackets] with spaces, so scanning for operators ignores it. */
function mask(s: string): string {
  let out = '';
  let quoted = false;
  let depth = 0;
  for (const ch of s) {
    if (ch === '"') {
      quoted = !quoted;
      out += ch;
    } else if (quoted) out += ' ';
    else if (ch === '[') {
      depth++;
      out += ch;
    } else if (ch === ']') {
      depth = Math.max(0, depth - 1);
      out += ch;
    } else out += depth ? ' ' : ch;
  }
  return out;
}

/** Splits on a separator that is outside quotes and brackets. */
function splitTop(s: string, sep: string): string[] {
  const m = mask(s);
  const parts: string[] = [];
  let start = 0;
  for (let i = 0; i < m.length; i++)
    if (m[i] === sep) {
      parts.push(s.slice(start, i));
      start = i + 1;
    }
  parts.push(s.slice(start));
  return parts.map((p) => p.trim()).filter(Boolean);
}

function stripComment(line: string): string {
  const m = mask(line);
  const i = m.search(/(^|\s)\/\//);
  return i < 0 ? line : line.slice(0, i);
}

/** Splits lines so every `{` ends a line and every `}` stands alone (`A { B, C }` → three lines). */
function logicalLines(code: string): string[] {
  const out: string[] = [];
  for (const raw of code.split(/\r?\n/)) {
    const line = stripComment(raw);
    const m = mask(line);
    let start = 0;
    for (let i = 0; i < m.length; i++) {
      if (m[i] === '{') {
        out.push(line.slice(start, i + 1));
        start = i + 1;
      } else if (m[i] === '}') {
        out.push(line.slice(start, i), '}');
        start = i + 1;
      }
    }
    out.push(line.slice(start));
  }
  return out.map((l) => l.trim()).filter(Boolean);
}

function parseProps(src: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!src) return out;
  for (const part of splitTop(src, ',')) {
    const m = part.match(/^([\w-]+)\s*:\s*(.*)$/);
    if (m) out[m[1]] = m[2].trim().replace(/^"(.*)"$/, '$1');
  }
  return out;
}

/** `Name [props]` → name and props. */
function splitDecl(s: string): { name: string; props: Record<string, string> } {
  const m = mask(s);
  const open = m.indexOf('[');
  const close = m.lastIndexOf(']');
  const rawName = (open >= 0 ? s.slice(0, open) : s).trim();
  return { name: rawName.replace(/^"(.*)"$/, '$1').trim(), props: open >= 0 && close > open ? parseProps(s.slice(open + 1, close)) : {} };
}

const quoteValue = (v: string) => (/[,[\]:"]/.test(v) ? `"${v.replace(/"/g, '”')}"` : v);

function formatAttrs(props: Record<string, string>): string {
  const parts = Object.entries(props).map(([k, v]) => `${k}: ${quoteValue(v)}`);
  return parts.length ? ` [${parts.join(', ')}]` : '';
}

/** Detects the diagram type of headerless code. */
function detectKind(lines: string[]): EraserKind {
  if (lines.some((l) => /^(activate|deactivate|order|autoNumber|actor|column)\s/i.test(l) || (l.endsWith('{') && SEQ_BLOCK.test(l.slice(0, -1).trim())))) return 'sequence';
  if (lines.some((l) => /^notation\s/i.test(l))) return 'erd';
  // ERD: connections between attributes (users.teamId > teams.id)
  if (lines.some((l) => /^\S+\.\S+\s+(<>|<|>|-)\s+\S+\.\S+/.test(mask(l)))) return 'erd';
  // ERD: blocks whose rows are "name type …" with no properties or connections
  let inBlock = false;
  let rows = 0;
  let plain = 0;
  for (const l of lines) {
    if (l.endsWith('{')) inBlock = true;
    else if (l === '}') inBlock = false;
    else if (inBlock) {
      rows++;
      if (/^"?[\w-]+"?\s+("[^"]*"|[\w()[\],.-]+)(\s+\S+)*$/.test(l) && !l.includes('[') && !/\s(<-->|<--|-->|<>|--|>|<|-)\s/.test(l)) plain++;
    }
  }
  if (rows && plain === rows) return 'erd';
  return 'flowchart';
}

/** Converts Eraser diagram-as-code into our diagram language. */
export function convertEraserCode(source: string, forceKind?: EraserKind): EraserDiagram {
  let lines = logicalLines(source);
  let kind: EraserKind | undefined = forceKind;
  const header = lines[0]?.toLowerCase();
  if (header && HEADERS[header]) {
    kind ??= HEADERS[header];
    lines = lines.slice(1);
  }
  kind ??= detectKind(lines);
  const dropped = new Set<string>();
  const head: string[] = [kind === 'sequence' ? 'sequence' : kind === 'erd' ? 'erd' : 'flowchart'];
  const order: string[] = [];
  const body: string[] = [];
  let title: string | undefined;
  let direction: string | undefined;
  let connector: string | undefined;
  let typeface: string | undefined;

  // names that our parser can't take literally get a short id and keep the text as their label
  const ids = new Map<string, string>();
  const declared = new Set<string>();
  const safe = (name: string) =>
    !!name && !/[[\]{}:,"]|\s(<-->|<--|-->|<>|--|>|<|-)\s|\/\//.test(name) && !/^(<-->|<--|-->|<>|--|>|<|-)$/.test(name) && !OUR_KEYWORDS.test(name) && !name.includes('.');
  const ref = (name: string, erdField = false): { id: string; label?: string } => {
    if (erdField || safe(name)) return { id: name };
    if (!ids.has(name)) ids.set(name, `n${ids.size + 1}`);
    return { id: ids.get(name)!, label: name };
  };
  const nodeProps = (props: Record<string, string>, label?: string): Record<string, string> => {
    const out: Record<string, string> = {};
    for (const [k, v] of Object.entries(props)) {
      if (!NODE_ATTRS.has(k)) {
        if (k !== 'link') dropped.add(t('dialogs.eraserDroppedProperty', { name: k }));
        continue;
      }
      if (k === 'shape') {
        const s = SHAPES[v.toLowerCase()];
        if (s === undefined) dropped.add(t('dialogs.eraserDroppedShape', { name: v }));
        else if (s) out.shape = s;
      } else out[k] = v;
    }
    if (label && !out.label) out.label = label;
    return out;
  };
  /**
   * Emits a declaration line for a node; for a name inside a connection (`inline`) only when it
   * carries properties or needs its label, since our parser creates connected nodes itself.
   */
  const declare = (raw: string, into: string[], prefix = '', inline = false) => {
    const { name, props } = splitDecl(raw);
    if (!name) return '';
    const r = ref(name);
    const attrs = nodeProps(props, declared.has(r.id) ? undefined : r.label);
    if ((!inline && !declared.has(r.id)) || Object.keys(attrs).length) into.push(`${prefix}${r.id}${formatAttrs(attrs)}`);
    declared.add(r.id);
    return r.id;
  };

  type Block = 'group' | 'table' | 'legend' | 'flatten';
  const stack: Block[] = [];
  const indent = () => '  '.repeat(stack.filter((b) => b === 'group' || b === 'table').length);

  for (const line of lines) {
    const inLegend = stack.includes('legend');
    if (line === '}') {
      const b = stack.pop();
      if (b === 'group' || b === 'table') body.push(`${indent()}}`);
      continue;
    }
    if (line.endsWith('{')) {
      const headText = line.slice(0, -1).trim();
      if (inLegend || /^legend\b/i.test(headText)) {
        if (!inLegend) dropped.add(t('dialogs.eraserDroppedLegend'));
        stack.push('legend');
      } else if (kind === 'sequence') {
        // loop / alt / opt / par / break blocks: keep their messages, drop the frame
        if (SEQ_BLOCK.test(headText)) dropped.add(t('dialogs.eraserDroppedBlocks'));
        stack.push('flatten');
      } else if (kind === 'erd') {
        const { name, props } = splitDecl(headText);
        const r = ref(name);
        declared.add(r.id);
        body.push(`${indent()}${r.id}${formatAttrs(nodeProps(props, r.label))} {`);
        stack.push('table');
      } else {
        const { name, props } = splitDecl(headText);
        const r = ref(name);
        declared.add(r.id);
        body.push(`${indent()}group ${r.id}${formatAttrs(nodeProps(props, r.label))} {`);
        stack.push('group');
      }
      continue;
    }
    if (inLegend) continue;

    let m: RegExpMatchArray | null;
    if ((m = line.match(/^title\s*:?\s+(.+)$/i))) {
      title = m[1].trim().replace(/^"(.*)"$/, '$1');
      continue;
    }
    if ((m = line.match(/^direction\s*:?\s+(\w+)$/i))) {
      direction = m[1].toLowerCase();
      continue;
    }
    if ((m = line.match(STYLE_KEYS))) {
      const key = m[1].toLowerCase();
      if (key === 'connectorstyle') connector = m[2].toLowerCase();
      else if (key === 'typeface') typeface = m[2].toLowerCase();
      else dropped.add(t('dialogs.eraserDroppedSetting', { name: m[1] }));
      continue;
    }

    const top = stack[stack.length - 1];
    if (top === 'table') {
      // attribute row: name type metadata… (a quoted type may contain spaces)
      const row = line.match(/^("[^"]*"|\S+)\s*("[^"]*"|\S+)?\s*(.*)$/);
      if (row) {
        const name = row[1].replace(/^"(.*)"$/, '$1').replace(/\s+/g, '_');
        const type = (row[2] ?? '').replace(/^"(.*)"$/, '$1').replace(/\s+/g, '');
        body.push(`${indent()}${[name, type, row[3]].filter(Boolean).join(' ')}`);
      }
      continue;
    }

    if (kind === 'sequence') {
      if ((m = line.match(/^(activate|deactivate)\s/i))) {
        dropped.add(t('dialogs.eraserDroppedActivations'));
        continue;
      }
      if ((m = line.match(/^order\s+(.+)$/i))) {
        for (const n of splitTop(m[1], ',')) declare(n, order, 'participant ');
        continue;
      }
      if ((m = line.match(/^(actor|column)\s+(.+)$/i))) {
        const { name, props } = splitDecl(m[2]);
        declare(`"${name}"${formatAttrs(m[1].toLowerCase() === 'actor' && !props.icon ? { ...props, icon: 'user' } : props)}`, body);
        continue;
      }
    }

    // connection: names separated by operators, then ": label [props]"
    const masked = mask(line);
    const colon = masked.indexOf(':');
    const chain = colon >= 0 ? line.slice(0, colon) : line;
    const tail = colon >= 0 ? line.slice(colon + 1).trim() : '';
    const tokens = mask(chain).split(/(\s+(?:<-->|<--|-->|<>|--|>|<|-)\s+)/);
    if (tokens.length >= 3) {
      // map the masked pieces back onto the original text
      const pieces: string[] = [];
      let pos = 0;
      for (const t of tokens) {
        pieces.push(chain.slice(pos, pos + t.length));
        pos += t.length;
      }
      const out: string[] = [];
      for (let i = 0; i < pieces.length; i++) {
        const piece = pieces[i].trim();
        if (i % 2 === 1 && OP.test(piece)) {
          out.push(piece);
          continue;
        }
        const names = splitTop(piece, ',').map((n) => {
          if (kind === 'erd') {
            // table.attribute: make sure the table exists
            const dot = mask(n).indexOf('.');
            const table = ref(splitDecl(dot >= 0 ? n.slice(0, dot) : n).name);
            const field = dot >= 0 ? n.slice(dot + 1).trim().replace(/^"(.*)"$/, '$1').replace(/\s+/g, '_') : '';
            if (!declared.has(table.id)) {
              body.push(`${table.id}${formatAttrs(table.label ? { label: table.label } : {})}`);
              declared.add(table.id);
            }
            return field ? `${table.id}.${field}` : table.id;
          }
          return declare(n, body, kind === 'sequence' ? '' : indent(), true);
        });
        out.push(names.filter(Boolean).join(', '));
      }
      let label = '';
      let props: Record<string, string> = {};
      if (tail) {
        const tm = mask(tail);
        const open = tm.lastIndexOf('[');
        if (open >= 0 && tm.trimEnd().endsWith(']')) {
          props = parseProps(tail.slice(open + 1, tail.lastIndexOf(']')));
          label = tail.slice(0, open).trim();
        } else label = tail;
      }
      label = label.replace(/^"(.*)"$/, '$1');
      const edgeProps: Record<string, string> = {};
      if (props.color) edgeProps.color = props.color;
      for (const k of Object.keys(props)) if (k !== 'color' && k !== 'wrap') dropped.add(t('dialogs.eraserDroppedConnectionProperty', { name: k }));
      const suffix = label || edgeProps.color ? `: ${label}${formatAttrs(edgeProps)}`.replace(/:\s+/, ': ') : '';
      body.push(`${kind === 'sequence' ? '' : indent()}${out.join(' ')}${suffix}`);
      continue;
    }

    // declarations, possibly several separated by commas
    for (const item of splitTop(line, ',')) {
      if (kind === 'erd') {
        const { name, props } = splitDecl(item);
        const r = ref(name);
        if (!declared.has(r.id)) body.push(`${r.id}${formatAttrs(nodeProps(props, r.label))}`);
        declared.add(r.id);
      } else declare(item, body, kind === 'sequence' ? '' : indent());
    }
  }

  if (title) head.push(`title ${title}`);
  if (kind !== 'sequence' && kind !== 'erd') {
    // Eraser lays flow charts and architecture diagrams out top-down with elbow connectors by default
    head.push(`direction ${direction && ['right', 'left', 'down', 'up'].includes(direction) ? direction : 'down'}`);
    head.push(`edges ${connector === 'straight' ? 'straight' : connector === 'arc' ? 'curved' : 'elbow'}`);
  }
  if (typeface) head.push(`style ${typeface === 'rough' ? 'sketch' : 'clean'}`);
  return { code: [...head, ...order, ...body].join('\n'), kind, title, dropped: [...dropped] };
}

/**
 * Finds the diagrams in pasted text or a file: plain Eraser code (.eraserdiagram) or Markdown
 * with ```eraser / ```<type>-diagram code fences (Eraser's Markdown export).
 */
export function extractEraserSources(text: string): { code: string; kind?: EraserKind }[] {
  const fences = [...text.matchAll(/^```[ \t]*([\w-]*)[^\n]*\n([\s\S]*?)^```/gm)];
  const eraserFences = fences.filter((f) => /^(eraser|eraserdiagram)$/i.test(f[1]) || HEADERS[f[1].toLowerCase()]);
  if (eraserFences.length) return eraserFences.map((f) => ({ code: f[2], kind: HEADERS[f[1].toLowerCase()] }));
  return text.trim() ? [{ code: text }] : [];
}
