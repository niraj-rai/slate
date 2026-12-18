import { isMermaid } from './mermaid-detect';
import { LEGEND_LINE, SWIMLANE_KINDS } from './parser';

/**
 * Formatter for diagram code. It only changes layout (indentation, spacing, blank lines and the
 * case of keywords), never what the code means, so formatting twice gives the same result.
 * Lines it can't read safely (an unclosed bracket or quote) are only trimmed.
 */

const INDENT = '  ';
const OP_SPLIT = /\s+(<-->|<--|-->|<>|--|>|<|-)\s+/;
const KINDS = new Set(['flowchart', 'architecture', 'flow', 'sequence', 'sequence-diagram', 'erd', 'entity-relationship', ...SWIMLANE_KINDS]);

/** Splits off a `// comment` the same way the parser does. */
export function splitComment(line: string): [string, string] {
  const m = line.match(/(^|\s)\/\/.*$/);
  if (!m || m.index === undefined) return [line, ''];
  const at = m.index + m[1].length;
  return [line.slice(0, at), line.slice(at)];
}

/** True when brackets and quotes on the line are balanced. */
export function balanced(s: string): boolean {
  let depth = 0;
  let quoted = false;
  for (const ch of s) {
    if (ch === '"') quoted = !quoted;
    else if (quoted) continue;
    else if (ch === '[') depth++;
    else if (ch === ']' && --depth < 0) return false;
  }
  return depth === 0 && !quoted;
}

/** `[ icon:server ,color : blue]` → `[icon: server, color: blue]` */
export function formatAttrs(src: string): string {
  const parts = src
    .split(/,(?=(?:[^"]*"[^"]*")*[^"]*$)/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => {
      const m = p.match(/^([\w-]+)\s*:\s*(.*)$/);
      return m ? `${m[1].toLowerCase()}: ${m[2].trim()}` : p;
    });
  return `[${parts.join(', ')}]`;
}

function formatDecl(s: string): string {
  const m = s.trim().match(/^(.*?)\s*(?:\[(.*)\])?$/);
  if (!m) return s.trim();
  const name = m[1].trim();
  return m[2] === undefined ? name : `${name}${name ? ' ' : ''}${formatAttrs(m[2])}`;
}

/** Index of the ':' that starts an edge label (outside [attrs] and "quotes"), or -1. */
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

function formatEdge(line: string): string {
  const colon = labelColon(line);
  const body = colon > 0 ? line.slice(0, colon) : line;
  const tokens = body.split(OP_SPLIT);
  const out = tokens
    .map((t, i) =>
      i % 2
        ? t
        : t
            .split(',')
            .map((n) => formatDecl(n))
            .join(', '),
    )
    .join(' ')
    .replace(/ (<-->|<--|-->|<>|--|>|<|-) /g, ' $1 ');
  if (colon <= 0) return out;
  const after = line.slice(colon + 1).trim();
  const m = after.match(/^(.*?)\s*\[([^\]]*)\]$/);
  const label = m ? [m[1].trim(), formatAttrs(m[2])].filter(Boolean).join(' ') : after;
  return label ? `${out}: ${label}` : `${out}:`;
}

interface Out {
  depth: number;
  text: string;
  comment: string;
  /** ERD field: [name, rest] so a table's columns can be lined up */
  field?: [string, string];
}

function formatXDraw(code: string): string {
  const out: (Out | null)[] = [];
  const stack: ('group' | 'table' | 'legend')[] = [];
  let kind = 'flowchart';
  let sawContent = false;

  for (const raw of code.split('\n')) {
    const [codePart, comment] = splitComment(raw);
    const line = codePart.trim();
    if (!line) {
      out.push(comment ? { depth: stack.length, text: '', comment: comment.trim() } : null);
      continue;
    }
    let depth = stack.length;
    let text = line;
    let field: Out['field'];
    let m: RegExpMatchArray | null;

    if (!sawContent && KINDS.has(line.toLowerCase())) {
      kind = line.toLowerCase().startsWith('erd') || line.toLowerCase() === 'entity-relationship' ? 'erd' : SWIMLANE_KINDS.includes(line.toLowerCase()) ? 'swimlane' : 'other';
      text = line.toLowerCase();
    } else if (!balanced(line)) {
      // leave lines the parser would trip on alone; the linter points at them
    } else if ((m = line.match(/^title\s*:?\s+(.+)$/i))) {
      text = `title ${m[1].trim()}`;
    } else if (kind === 'swimlane' && (m = line.match(/^phases?\s*:?\s+(.+)$/i))) {
      text = `phases ${m[1].split(',').map((p) => p.trim()).filter(Boolean).join(', ')}`;
    } else if ((m = line.match(/^(direction|edges|routing|style|look)\s*:?\s+(\w+)$/i))) {
      text = `${m[1].toLowerCase()} ${m[2].toLowerCase()}`;
    } else if (line === '}') {
      stack.pop();
      depth = stack.length;
    } else if (stack[stack.length - 1] === 'legend') {
      // a legend item: name, properties, and what it means after the ':'
      const colon = labelColon(line);
      text = colon > 0 ? `${formatDecl(line.slice(0, colon))}: ${line.slice(colon + 1).trim()}` : formatDecl(line);
    } else if (LEGEND_LINE.test(line)) {
      const m = line.match(LEGEND_LINE)!;
      text = `legend${m[1] ? ' auto' : ''}${m[2] !== undefined ? ` ${formatAttrs(m[2])}` : ''}${m[3] ? ' {' : ''}`;
      if (m[3]) stack.push('legend');
    } else if (line.endsWith('{')) {
      const head = line.slice(0, -1).trim();
      const g = head.match(kind === 'swimlane' ? /^(group|lane|pool)\s+(.*)$/i : /^(group)\s+(.*)$/i);
      text = `${g ? `${g[1].toLowerCase()} ${formatDecl(g[2])}` : formatDecl(head)} {`;
      stack.push(kind === 'erd' ? 'table' : 'group');
    } else if (stack[stack.length - 1] === 'table') {
      const parts = line.split(/\s+/);
      field = [parts[0], parts.slice(1).join(' ')];
      text = parts.join(' ');
    } else if (OP_SPLIT.test(line)) {
      text = formatEdge(line);
    } else {
      const p = line.match(/^participant\s+(.*)$/i);
      text = p ? `participant ${formatDecl(p[1])}` : formatDecl(line);
    }
    sawContent = true;
    out.push({ depth, text, comment: comment.trim(), field });
  }

  // line up the field types of each table
  for (let i = 0; i < out.length; i++) {
    if (!out[i]?.field) continue;
    let j = i;
    while (j < out.length && out[j]?.field) j++;
    const width = Math.max(...out.slice(i, j).map((o) => o!.field![0].length));
    for (let k = i; k < j; k++) {
      const f = out[k]!.field!;
      out[k]!.text = f[1] ? `${f[0].padEnd(width)} ${f[1]}` : f[0];
    }
    i = j - 1;
  }

  return join(out.map((o) => (o ? INDENT.repeat(o.depth) + [o.text, o.comment].filter(Boolean).join(' ') : '')));
}

/** Mermaid block keywords. Only diagram types where indentation doesn't matter are re-indented. */
const MERMAID_REINDENT = /^(graph|flowchart|sequenceDiagram|classDiagram|stateDiagram|erDiagram)\b/;
const MERMAID_OPEN = /^(subgraph|loop|alt|opt|par|critical|break|rect|box)\b|\{$/;
const MERMAID_MID = /^(else|and|option)\b/;
const MERMAID_CLOSE = /^(end|\})$/;

function formatMermaid(code: string): string {
  const lines = code.split('\n').map((l) => l.replace(/\s+$/, ''));
  let i = 0;
  const out: string[] = [];
  // front matter stays as written
  if (lines[0]?.trim() === '---') {
    do out.push(lines[i]);
    while (++i < lines.length && lines[i].trim() !== '---');
    if (i < lines.length) out.push(lines[i++]);
  }
  const rest = lines.slice(i);
  const header = rest.find((l) => l.trim() && !l.trim().startsWith('%%'))?.trim() ?? '';
  if (!MERMAID_REINDENT.test(header)) return join([...out, ...rest]);

  let depth = 0;
  let sawHeader = false;
  for (const raw of rest) {
    const t = raw.trim();
    if (!t) {
      out.push('');
      continue;
    }
    if (!sawHeader && !t.startsWith('%%')) {
      sawHeader = true;
      out.push(t);
      continue;
    }
    if (MERMAID_CLOSE.test(t)) depth = Math.max(0, depth - 1);
    const d = MERMAID_MID.test(t) ? Math.max(0, depth - 1) : depth;
    out.push(INDENT.repeat(sawHeader ? d + 1 : 0) + t);
    if (MERMAID_OPEN.test(t)) depth++;
  }
  return join(out);
}

/** Drops trailing spaces and extra blank lines, and ends with a single newline. */
function join(lines: string[]): string {
  const out: string[] = [];
  for (const l of lines) {
    const t = l.replace(/\s+$/, '');
    if (!t && (!out.length || !out[out.length - 1])) continue;
    out.push(t);
  }
  while (out.length && !out[out.length - 1]) out.pop();
  return out.length ? `${out.join('\n')}\n` : '';
}

/** Formats diagram code, ours or Mermaid. */
export function formatCode(code: string): string {
  return isMermaid(code) ? formatMermaid(code) : formatXDraw(code);
}
