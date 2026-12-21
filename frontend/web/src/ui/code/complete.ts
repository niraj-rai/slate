import { snippetCompletion, type Completion, type CompletionContext, type CompletionResult } from '@codemirror/autocomplete';
import { parseDiagram } from '../../dsl/parser';
import { isMermaid } from '../../dsl/mermaid-detect';
import { BOOLEAN_VALUES, COLORS, DIRECTIONS, EDGE_PROPERTIES, ENTER_VALUES, PROPERTIES, SHAPES, SPEED_VALUES } from '../../dsl/lint';
import { LINE_EFFECTS, SHAPE_EFFECTS } from '../../lib/animation';
import { ensureIcons, searchIcons } from '../../dsl/iconNames';
import { NAMED_COLORS } from '../../lib/constants';
import { getIcon } from '../../icons/registry';
import { cleanIconNodes, cleanIconSvg } from '../../lib/safe';
import { t } from '../../i18n';

/** Suggestions while typing: keywords, box names, properties and their values (with previews). */

type Preview = Completion & { icon?: string; swatch?: string };

const SETTING_VALUES: Record<string, string[]> = {
  direction: DIRECTIONS,
  style: ['sketch', 'clean'],
  look: ['sketch', 'clean'],
  edges: ['straight', 'elbow', 'curved'],
  routing: ['straight', 'elbow', 'curved'],
};

// built when suggesting, so the notes are in the current language
const keywords = (): Completion[] => [
  { label: 'title', type: 'keyword', apply: 'title ', detail: t('code.detailTitle'), boost: 2 },
  { label: 'subtitle', type: 'keyword', apply: 'subtitle ', detail: t('code.detailSubtitle'), boost: 1 },
  { label: 'direction', type: 'keyword', apply: 'direction ', detail: 'right · down · left · up', boost: 2 },
  snippetCompletion('group ${Name} [color: ${blue}] {\n\t${}\n}', { label: 'group', type: 'keyword', detail: t('code.detailGroup'), boost: 2 }),
  { label: 'style', type: 'keyword', apply: 'style ', detail: 'sketch · clean', boost: 1 },
  { label: 'edges', type: 'keyword', apply: 'edges ', detail: 'straight · elbow · curved', boost: 1 },
];
const kinds = (): Completion[] => [
  { label: 'flowchart', type: 'keyword', detail: t('code.detailKindDefault') },
  { label: 'sequence', type: 'keyword', detail: t('code.detailKind') },
  { label: 'erd', type: 'keyword', detail: t('code.detailKindErd') },
  { label: 'swimlane', type: 'keyword', detail: t('code.detailKindSwimlane') },
];
const TABLE_TYPES = ['uuid', 'string', 'text', 'int', 'bigint', 'float', 'decimal', 'boolean', 'date', 'timestamp', 'json'];

const MERMAID: Record<string, string[]> = {
  flowchart: ['subgraph', 'end', 'direction', 'classDef', 'class', 'style', 'linkStyle', 'click'],
  graph: ['subgraph', 'end', 'direction', 'classDef', 'class', 'style', 'linkStyle', 'click'],
  sequenceDiagram: ['participant', 'actor', 'autonumber', 'activate', 'deactivate', 'loop', 'alt', 'else', 'opt', 'par', 'and', 'critical', 'break', 'rect', 'note over', 'note left of', 'note right of', 'end'],
  classDiagram: ['class', 'direction', 'note', 'classDef'],
  stateDiagram: ['state', 'direction', 'note', '[*]'],
  erDiagram: [],
};
const MERMAID_TYPES = ['flowchart LR', 'flowchart TD', 'sequenceDiagram', 'classDiagram', 'stateDiagram-v2', 'erDiagram', 'mindmap', 'gantt', 'pie', 'timeline', 'gitGraph', 'journey'];

/** Every box, group and table name in the code. */
function namesIn(code: string): string[] {
  const d = parseDiagram(code);
  return [...new Set([...d.nodes.keys(), ...d.groups.keys(), ...d.tables.keys()])].filter((n) => n && n.length < 60);
}

function mermaidComplete(ctx: CompletionContext, code: string): CompletionResult | null {
  const word = ctx.matchBefore(/[\w-]*/);
  if (!word || (word.from === word.to && !ctx.explicit)) return null;
  const line = ctx.state.doc.lineAt(ctx.pos);
  const header = code.split('\n').find((l) => l.trim() && !l.trim().startsWith('%%'))?.trim() ?? '';
  if (line.number === 1 || !header || ctx.state.doc.sliceString(0, line.from).trim() === '')
    return { from: word.from, options: MERMAID_TYPES.map((label) => ({ label, type: 'keyword' })) };
  const kind = Object.keys(MERMAID).find((k) => header.startsWith(k)) ?? '';
  const ids = new Set(code.match(/\b[A-Za-z_][\w-]*\b/g) ?? []);
  const keywords = MERMAID[kind] ?? [];
  keywords.forEach((k) => ids.delete(k));
  ids.delete(header.split(/\s/)[0]);
  return {
    from: word.from,
    options: [...keywords.map((label) => ({ label, type: 'keyword', boost: 1 })), ...[...ids].filter((i) => i !== word.text).map((label) => ({ label, type: 'variable' }))],
    validFor: /^[\w-]*$/,
  };
}

export async function complete(ctx: CompletionContext): Promise<CompletionResult | null> {
  const code = ctx.state.doc.toString();
  const line = ctx.state.doc.lineAt(ctx.pos);
  const before = line.text.slice(0, ctx.pos - line.from);
  if (/(^|\s)(\/\/|%%)/.test(before)) return null;
  if (isMermaid(code)) return mermaidComplete(ctx, code);

  // inside [properties]
  let depth = 0;
  let quoted = false;
  let open = -1;
  for (let i = 0; i < before.length; i++) {
    const ch = before[i];
    if (ch === '"') quoted = !quoted;
    else if (quoted) continue;
    else if (ch === '[') {
      depth++;
      open = i;
    }
    else if (ch === ']') depth = Math.max(0, depth - 1);
  }
  if (quoted) return null;
  if (depth > 0) {
    const seg = before.slice(Math.max(open, before.lastIndexOf(',')) + 1);
    const kv = seg.match(/^\s*([\w-]+)\s*:\s*(.*)$/);
    // `A > B: label [...]`: the properties of an arrow
    const onEdge = /\s(?:<-->|<--|-->|<>|--|>|<|-)\s/.test(before.slice(0, open)) && before.slice(0, open).includes(':');
    if (!kv) {
      const w = seg.match(/[\w-]*$/)![0];
      return {
        from: ctx.pos - w.length,
        options: Object.entries(PROPERTIES)
          .filter(([label]) => !onEdge || EDGE_PROPERTIES.includes(label))
          .map(([label, p]) => ({ label, type: 'property', apply: `${label}: `, info: t(p.info), detail: t(p.detail) })),
        validFor: /^[\w-]*$/,
      };
    }
    const key = kv[1].toLowerCase();
    const typed = kv[2];
    const from = ctx.pos - typed.length;
    const enumOf = (values: readonly string[]) => ({ from, options: values.map((label) => ({ label, type: 'enum' })), validFor: /^[\w-]*$/ });
    if (key === 'animate') return enumOf((onEdge ? LINE_EFFECTS : SHAPE_EFFECTS).filter((v) => v !== 'none'));
    if (key === 'speed') return enumOf(SPEED_VALUES);
    if (key === 'enter') return enumOf(ENTER_VALUES.filter((v) => v !== 'none'));
    if (key === 'reverse') return enumOf(BOOLEAN_VALUES);
    if (key === 'phase') return enumOf(parseDiagram(code).phases ?? []);
    if (key === 'color')
      return { from, options: COLORS.filter((c) => c !== 'grey').map((label): Preview => ({ label, type: 'constant', swatch: NAMED_COLORS[label][0] })), validFor: /^[\w#-]*$/ };
    if (key === 'shape') return { from, options: SHAPES.map((label) => ({ label, type: 'enum' })), validFor: /^[\w-]*$/ };
    if (key === 'icon') {
      await ensureIcons();
      if (ctx.aborted) return null;
      const hits = searchIcons(typed, 60);
      return {
        from,
        options: hits.map((h, i): Preview => ({ label: h.name, detail: h.set, type: 'icon', icon: h.name, boost: -i / 100 })),
        filter: false,
      };
    }
    return null;
  }

  // settings: direction down, style clean…
  const setting = before.match(/^\s*(direction|style|look|edges|routing)\s*:?\s+(\w*)$/i);
  if (setting) {
    const values = SETTING_VALUES[setting[1].toLowerCase()];
    return { from: ctx.pos - setting[2].length, options: values.map((label) => ({ label, type: 'enum' })), validFor: /^\w*$/ };
  }
  if (/^\s*title\b/i.test(before)) return null;

  // ERD columns: name type tags
  const d = parseDiagram(code.slice(0, line.from));
  let open2 = 0;
  for (const l of code.slice(0, line.from).split('\n')) {
    const tl = l.replace(/(^|\s)\/\/.*$/, '').trim();
    if (tl.endsWith('{')) open2++;
    else if (tl === '}') open2 = Math.max(0, open2 - 1);
  }
  const inTable = d.kind === 'erd' && open2 > 0;
  if (inTable) {
    const parts = before.trimStart().split(/\s+/);
    if (parts.length === 2) return { from: ctx.pos - parts[1].length, options: TABLE_TYPES.map((label) => ({ label, type: 'type' })), validFor: /^\w*$/ };
    if (parts.length >= 3) return { from: ctx.pos - parts[parts.length - 1].length, options: ['pk', 'fk', 'unique'].map((label) => ({ label, type: 'keyword' })), validFor: /^\w*$/ };
    return null;
  }

  // box names, after an arrow or a comma, or at the start of a line
  let start = 0;
  for (const sep of before.matchAll(/\s(?:<-->|<--|-->|<>|--|>|<|-)\s|,/g)) start = sep.index + sep[0].length;
  const afterLabel = /\s(?:<-->|<--|-->|<>|--|>|<|-)\s/.test(before) && before.slice(start).includes(':');
  if (afterLabel) return null;
  const token = before.slice(start).trimStart();
  const atLineStart = start === 0;
  if (!token && !ctx.explicit && atLineStart) return null;
  if (/[[\]"{}]/.test(token)) return null;
  const from = ctx.pos - token.length;
  const names = namesIn(code)
    .filter((n) => n !== token)
    .map((label): Completion => ({ label, type: 'variable', detail: t('code.detailBox'), boost: 1 }));
  const options: Completion[] = [...names];
  if (atLineStart) {
    const firstLine = code.slice(0, line.from).trim() === '';
    options.push(...keywords(), ...(firstLine ? kinds() : []));
    if (d.kind === 'sequence') options.push({ label: 'participant', type: 'keyword', apply: 'participant ' });
    if (d.kind === 'swimlane')
      options.push(
        snippetCompletion('lane ${Name} [color: ${blue}] {\n\t${}\n}', { label: 'lane', type: 'keyword', detail: t('code.detailLane'), boost: 3 }),
        { label: 'phases', type: 'keyword', apply: 'phases ', detail: t('code.detailPhases'), boost: 2 },
      );
  }
  if (!options.length) return null;
  return { from, options, validFor: /^[^,<>:[\]{}"]*$/ };
}

/** Icon previews and colour swatches next to suggestions. */
export function renderPreview(c: Completion): Node | null {
  const p = c as Preview;
  if (p.swatch) {
    const s = document.createElement('span');
    s.className = 'cm-swatch';
    s.style.background = p.swatch;
    return s;
  }
  if (!p.icon) return null;
  const icon = getIcon(p.icon);
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('class', 'cm-icon-preview');
  svg.setAttribute('viewBox', icon?.viewBox ?? '0 0 24 24');
  if (!icon) return svg;
  if (icon.mode === 'svg') svg.innerHTML = cleanIconSvg(icon.svg);
  else {
    const g = document.createElementNS(ns, 'g');
    g.setAttribute('fill', icon.mode === 'fill' ? (icon.brandColor ?? 'currentColor') : 'none');
    g.setAttribute('stroke', icon.mode === 'stroke' ? 'currentColor' : 'none');
    g.setAttribute('stroke-width', '2');
    g.setAttribute('stroke-linecap', 'round');
    g.setAttribute('stroke-linejoin', 'round');
    for (const [tag, attrs] of cleanIconNodes(icon.nodes)) {
      const el = document.createElementNS(ns, tag);
      for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
      g.appendChild(el);
    }
    svg.appendChild(g);
  }
  return svg;
}
