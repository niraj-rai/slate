import { isMermaid } from './mermaid-detect';
import { parseDiagram, SWIMLANE_KINDS } from './parser';

/** The two ways auto-layout arranges a diagram: top to bottom, or left to right. */
export type LayoutDirection = 'down' | 'right';

const MERMAID_DIR = { down: 'TD', right: 'LR' } as const;
/** Mermaid diagrams that take a `direction` line under their header (and that we lay out). */
const MERMAID_DIRECTION_LINE = /^(stateDiagram(-v2)?|classDiagram(-v2)?|erDiagram)\b/;
const HEADER_KINDS = new Set(['flowchart', 'architecture', 'flow', 'erd', 'entity-relationship', ...SWIMLANE_KINDS]);

/** Index of the first line that isn't blank or a comment (front matter skipped), or -1. */
function firstContentLine(lines: string[], comment: RegExp): number {
  let i = 0;
  if (lines[0]?.trim() === '---') {
    i = 1;
    while (i < lines.length && lines[i].trim() !== '---') i++;
    i++;
  }
  for (; i < lines.length; i++) {
    const l = lines[i].trim();
    if (l && !comment.test(l)) return i;
  }
  return -1;
}

/** Puts `line` in place of the first line matching `re`, or after line `after`; keeps the indent of the line it replaces. */
function setLine(lines: string[], re: RegExp, line: string, after: number): string[] {
  const at = lines.findIndex((l) => re.test(l));
  if (at >= 0) {
    const indent = lines[at].match(/^\s*/)![0];
    return lines.map((l, i) => (i === at ? indent + line : l));
  }
  const indent = after >= 0 && after + 1 < lines.length ? lines[after + 1].match(/^\s*/)![0] : '';
  return [...lines.slice(0, after + 1), indent + line, ...lines.slice(after + 1)];
}

/**
 * The diagram's code with its layout direction set to `dir`, so the code and the board agree:
 * `direction down|right` in our language, `flowchart TD|LR` (or a `direction` line) in Mermaid.
 * Null when the diagram has no direction to set (a sequence diagram, a mind map, a timeline…).
 */
export function setCodeDirection(code: string, dir: LayoutDirection): string | null {
  const lines = code.split('\n');
  if (isMermaid(code)) {
    const at = firstContentLine(lines, /^%%/);
    if (at < 0) return null;
    const head = lines[at];
    const flow = head.match(/^(\s*)(graph|flowchart)\b(\s+(TB|TD|BT|RL|LR)\b)?(.*)$/);
    if (flow) {
      lines[at] = `${flow[1]}${flow[2]} ${MERMAID_DIR[dir]}${flow[5]}`;
      return lines.join('\n');
    }
    if (!MERMAID_DIRECTION_LINE.test(head.trim())) return null;
    return setLine(lines, /^\s*direction\s+(TB|TD|BT|RL|LR)\s*$/, `direction ${dir === 'down' ? 'TB' : 'LR'}`, at).join('\n');
  }
  if (parseDiagram(code).kind === 'sequence') return null;
  const at = firstContentLine(lines, /^\/\//);
  const header = at >= 0 && HEADER_KINDS.has(lines[at].replace(/(^|\s)\/\/.*$/, '').trim().toLowerCase()) ? at : -1;
  return setLine(lines, /^\s*direction\s*:?\s+\w+\s*$/i, `direction ${dir}`, header).join('\n');
}

/**
 * The way the diagram's code says it flows: from `flowchart TD|LR` or a `direction` line in Mermaid,
 * from `direction …` in our language (right when unset), up counting as down and left as right.
 * Null when the diagram has no direction (a sequence diagram, a mind map, a timeline…).
 */
export function codeDirection(code: string): LayoutDirection | null {
  const lines = code.split('\n');
  const across = (v: string) => (/^(LR|RL)$/i.test(v) ? 'right' : 'down');
  if (isMermaid(code)) {
    const at = firstContentLine(lines, /^%%/);
    if (at < 0) return null;
    const head = lines[at];
    const flow = head.match(/^\s*(graph|flowchart)\b(\s+(TB|TD|BT|RL|LR)\b)?/);
    if (flow) return flow[3] ? across(flow[3]) : 'down';
    if (!MERMAID_DIRECTION_LINE.test(head.trim())) return null;
    const line = lines.find((l) => /^\s*direction\s+(TB|TD|BT|RL|LR)\s*$/.test(l));
    return line ? across(line.trim().split(/\s+/)[1]) : 'down';
  }
  const d = parseDiagram(code);
  if (d.kind === 'sequence') return null;
  return d.direction === 'down' || d.direction === 'up' ? 'down' : 'right';
}
