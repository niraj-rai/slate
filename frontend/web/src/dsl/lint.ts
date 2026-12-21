import { LEGEND_LINE, SWIMLANE_KINDS, parseDiagram } from './parser';
import { balanced, splitComment } from './format';
import { NAMED_COLORS } from '../lib/constants';
import { t, type TKey } from '../i18n';
import { ENTRANCES, LINE_EFFECTS, LOOP_EFFECTS, SHAPE_EFFECTS, SPEEDS, parseEffect } from '../lib/animation';

/**
 * Linter for the diagram language: the parser's errors plus the mistakes it silently accepts
 * (a typo in a property, an arrow without spaces, a name spelled two ways…), each pointing at
 * the exact text and, where there's an obvious fix, offering it.
 */

export interface Change {
  from: number;
  to: number;
  insert: string;
}
export interface Fix {
  label: string;
  changes: Change[];
}
export type Severity = 'error' | 'warning' | 'info';
export interface Problem {
  from: number;
  to: number;
  /** 1-based */
  line: number;
  severity: Severity;
  message: string;
  fixes: Fix[];
}
export interface LintOptions {
  /** true/false once icons are loaded; undefined while they aren't (icon names aren't checked then) */
  iconExists?: (name: string) => boolean | undefined;
  /** close icon names for a misspelled one */
  suggestIcons?: (name: string) => string[];
}

/** The properties a box can have, with the keys of their short and long descriptions. */
export const PROPERTIES: Record<string, { detail: TKey; info: TKey }> = {
  icon: { detail: 'code.propIconDetail', info: 'code.propIcon' },
  color: { detail: 'code.propColorDetail', info: 'code.propColor' },
  shape: { detail: 'code.propShapeDetail', info: 'code.propShape' },
  label: { detail: 'code.propLabelDetail', info: 'code.propLabel' },
  animate: { detail: 'anim.propAnimateDetail', info: 'anim.propAnimate' },
  speed: { detail: 'anim.propSpeedDetail', info: 'anim.propSpeed' },
  reverse: { detail: 'anim.propReverseDetail', info: 'anim.propReverse' },
  enter: { detail: 'anim.propEnterDetail', info: 'anim.propEnter' },
  order: { detail: 'anim.propOrderDetail', info: 'anim.propOrder' },
  phase: { detail: 'code.propPhaseDetail', info: 'code.propPhase' },
};
/** Properties an arrow takes (after the ':' of `A > B: label [...]`). */
export const EDGE_PROPERTIES = ['color', 'animate', 'speed', 'reverse', 'enter', 'order'];
export const ANIMATE_VALUES = LOOP_EFFECTS;
export const SPEED_VALUES = SPEEDS;
export const ENTER_VALUES = ENTRANCES;
export const BOOLEAN_VALUES = ['true', 'false'];
const PROPERTY_ALIASES: Record<string, string> = { colour: 'color', fill: 'color', text: 'label', title: 'label', type: 'shape', image: 'icon', logo: 'icon', animation: 'animate', anim: 'animate', entrance: 'enter', build: 'enter', direction: 'reverse' };
export const SHAPES = ['rectangle', 'ellipse', 'circle', 'oval', 'diamond', 'rhombus', 'cylinder', 'database', 'sticky', 'note', 'start', 'end', 'bar'];
export const COLORS = Object.keys(NAMED_COLORS);
export const DIRECTIONS = ['right', 'down', 'left', 'up'];
const DIRECTION_VALUES = [...DIRECTIONS, 'lr', 'rl', 'tb', 'td', 'bt'];
const SETTINGS: Record<string, string[]> = { style: ['sketch', 'clean'], look: ['sketch', 'clean'], edges: ['straight', 'elbow', 'curved'], routing: ['straight', 'elbow', 'curved'], animate: ['auto', 'off'] };
const KEYWORDS = ['title', 'subtitle', 'direction', 'group', 'participant', 'style', 'edges', 'animate', 'lane', 'pool', 'phases', 'phase', 'legend'];
/** Properties of a `legend` line, and of each item in its block. */
export const LEGEND_PROPERTIES = ['title', 'layout', 'detail', 'box', 'position'];
export const LEGEND_ITEM_PROPERTIES = ['shape', 'color', 'line', 'arrow', 'icon'];
const KINDS = ['flowchart', 'sequence', 'erd', 'swimlane'];
const ARROW = /\s+(<-->|<--|-->|<>|--|>|<|-)\s+/;

/** Edit distance, for "did you mean". */
export function distance(a: string, b: string): number {
  if (a === b) return 0;
  const row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = row[0];
    row[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = row[j];
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = tmp;
    }
  }
  return row[b.length];
}

/** Closest candidates within a few edits, best first. */
export function closest(word: string, candidates: Iterable<string>, limit = 3): string[] {
  const w = word.toLowerCase();
  const max = w.length <= 3 ? 1 : w.length <= 6 ? 2 : 3;
  return [...new Set(candidates)]
    .map((c) => ({ c, d: c.toLowerCase() === w ? 0.5 : distance(w, c.toLowerCase()) }))
    .filter((x) => x.d <= max && x.c !== word)
    .sort((a, b) => a.d - b.d)
    .slice(0, limit)
    .map((x) => x.c);
}

/** The line with "quoted text" and [properties] blanked out, so operators inside them are ignored. */
function mask(s: string): string {
  let out = '';
  let depth = 0;
  let quoted = false;
  for (const ch of s) {
    const inside = quoted || depth > 0;
    if (ch === '"') quoted = !quoted;
    else if (!quoted && ch === '[') depth++;
    else if (!quoted && ch === ']') depth = Math.max(0, depth - 1);
    out += inside || ch === '"' || ch === '[' ? ' ' : ch;
  }
  return out;
}

interface Segment {
  /** offsets inside the line */
  from: number;
  to: number;
  body: string;
}
/** `[...]` property lists on a line, with positions (outside quotes). */
function bracketSegments(s: string): Segment[] {
  const out: Segment[] = [];
  let quoted = false;
  let start = -1;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (ch === '"') quoted = !quoted;
    else if (quoted) continue;
    else if (ch === '[' && start < 0) start = i;
    else if (ch === ']' && start >= 0) {
      out.push({ from: start, to: i + 1, body: s.slice(start + 1, i) });
      start = -1;
    }
  }
  return out;
}

export function lintCode(code: string, opts: LintOptions = {}): Problem[] {
  const problems: Problem[] = [];
  const lines = code.split('\n');
  const starts: number[] = [];
  lines.reduce((at, l) => (starts.push(at), at + l.length + 1), 0);
  const add = (line: number, from: number, to: number, severity: Severity, message: string, fixes: Fix[] = []) =>
    problems.push({ line: line + 1, from: starts[line] + from, to: starts[line] + Math.max(to, from + 1), severity, message, fixes });
  const replace = (line: number, from: number, to: number, insert: string, label = t('lint.changeTo', { text: insert })): Fix => ({ label, changes: [{ from: starts[line] + from, to: starts[line] + to, insert }] });

  const d = parseDiagram(code);
  const declared = new Map<string, number>();
  const endpoints: { name: string; line: number; from: number }[] = [];
  let sawContent = false;
  let inTable = 0;

  let inLegend = false;
  lines.forEach((raw, i) => {
    const text = splitComment(raw)[0].replace(/\s+$/, '');
    const lead = text.length - text.trimStart().length;
    const line = text.trim();
    if (!line) return;
    const end = lead + line.length;
    const first = !sawContent;
    sawContent = true;
    const lower = line.toLowerCase();

    // kind on the first line
    if (first && /^[a-z-]+$/i.test(line) && !KINDS.includes(lower) && !['architecture', 'flow', 'sequence-diagram', 'entity-relationship', ...SWIMLANE_KINDS].includes(lower)) {
      const near = closest(lower, KINDS, 1);
      if (near.length) add(i, lead, end, 'warning', t('lint.kindAsBox', { line, kind: near[0] }), near.map((k) => replace(i, lead, end, k)));
    }
    if (first && (KINDS.includes(lower) || SWIMLANE_KINDS.includes(lower))) return;

    // a legend and its items take properties of their own
    if (inLegend || LEGEND_LINE.test(line)) {
      if (inLegend && line === '}') inLegend = false;
      else {
        const keys = inLegend ? LEGEND_ITEM_PROPERTIES : LEGEND_PROPERTIES;
        if (!inLegend && line.endsWith('{')) inLegend = true;
        for (const seg of bracketSegments(text)) {
          let offset = seg.from + 1;
          for (const part of seg.body.split(/,(?=(?:[^"]*"[^"]*")*[^"]*$)/)) {
            const pLead = offset + part.length - part.trimStart().length;
            offset += part.length + 1;
            const key = part.trim().match(/^([\w-]+)\s*:/)?.[1];
            if (key && !keys.includes(key.toLowerCase())) {
              const near = closest(key, keys);
              add(i, pLead, pLead + key.length, 'warning', t('lint.unknownLegendProperty', { key, keys: keys.join(', ') }), near.map((k) => replace(i, pLead, pLead + key.length, k)));
            }
          }
        }
      }
      return;
    }
    if (d.kind === 'swimlane' && /^phases?\b/i.test(line)) return;

    // brackets and quotes
    if (!balanced(line)) {
      const quotes = (line.match(/"/g) ?? []).length;
      if (quotes % 2) add(i, lead + line.lastIndexOf('"'), end, 'error', t('lint.missingQuote'), [{ label: t('lint.addQuote'), changes: [{ from: starts[i] + end, to: starts[i] + end, insert: '"' }] }]);
      else {
        let depth = 0;
        let quoted = false;
        let stray = -1;
        let open = -1;
        for (let k = 0; k < line.length; k++) {
          const ch = line[k];
          if (ch === '"') quoted = !quoted;
          else if (quoted) continue;
          else if (ch === '[') {
            depth++;
            open = k;
          } else if (ch === ']') {
            depth--;
            if (depth < 0) {
              if (stray < 0) stray = k;
              depth = 0;
            }
          }
        }
        if (stray >= 0) add(i, lead + stray, lead + stray + 1, 'error', t('lint.unexpectedBracket'), [replace(i, lead + stray, lead + stray + 1, '', t('lint.removeIt'))]);
        else add(i, lead + open, end, 'error', t('lint.missingBracket'), [{ label: t('lint.addBracket'), changes: [{ from: starts[i] + end, to: starts[i] + end, insert: ']' }] }]);
      }
      return;
    }

    // settings with a value the parser doesn’t know turn into boxes
    const setting = line.match(/^(style|look|edges|routing)\s*:?\s+(\S+)$/i) ?? line.match(/^(animate)\s*(?::\s*|\s+)(\S+)$/i);
    if (setting && setting[1].toLowerCase() === 'animate' && /^(on|all|none)$/i.test(setting[2])) return;
    if (setting && !SETTINGS[setting[1].toLowerCase()].includes(setting[2].toLowerCase())) {
      const opts2 = SETTINGS[setting[1].toLowerCase()];
      const at = lead + line.lastIndexOf(setting[2]);
      const near = closest(setting[2], opts2);
      add(i, at, end, 'warning', t('lint.settingValues', { setting: setting[1], values: opts2.map((o) => `“${o}”`).reduce((a, b) => t('lint.listOr', { a, b })) }), (near.length ? near : opts2).map((o) => replace(i, at, end, o)));
      return;
    }
    const dir = line.match(/^direction\s*:?\s+(\w+)$/i);
    if (dir) {
      if (!DIRECTION_VALUES.includes(dir[1].toLowerCase())) {
        const at = lead + line.lastIndexOf(dir[1]);
        const near = closest(dir[1], DIRECTIONS);
        add(i, at, end, 'error', t('lint.unknownDirection', { value: dir[1] }), (near.length ? near : DIRECTIONS).map((o) => replace(i, at, end, o)));
      }
      return;
    }
    if (/^(?:sub)?title\b/i.test(line)) return;
    if (line === '}') {
      inTable = Math.max(0, inTable - 1);
      return;
    }

    // keyword typos ("tittle Shop", "directon down")
    const word = line.match(/^([a-z]{4,})\s+\S/)?.[1];
    if (word && !KEYWORDS.includes(word) && !ARROW.test(line)) {
      const near = closest(word, ['title', 'direction', 'group'], 1);
      if (near.length && distance(word, near[0]) <= 2) add(i, lead, lead + word.length, 'info', t('lint.keywordTypo', { word: near[0] }), [replace(i, lead, lead + word.length, near[0])]);
    }

    const tableField = d.kind === 'erd' && inTable > 0 && !line.endsWith('{');
    if (line.endsWith('{')) {
      if (d.kind === 'erd') inTable++;
      const head = line.slice(0, -1).trim().replace(/^(?:group|lane|pool)\s+/i, '');
      declared.set(head.replace(/\s*\[.*\]$/, '').trim().replace(/^"(.*)"$/, '$1'), i);
    }

    // properties
    const edge = ARROW.test(line);
    const masked = mask(text);
    const colon = edge ? masked.indexOf(':') : -1;
    for (const seg of tableField ? [] : bracketSegments(text)) {
      const onEdgeLabel = edge && colon >= 0 && seg.from > colon;
      const onEdgeEnd = edge && !onEdgeLabel;
      if (onEdgeEnd) {
        // `A [icon: x] > B` — the parser ignores properties inside arrows
        const before = masked.slice(0, seg.from);
        let nameStart = lead;
        for (const sep of before.matchAll(/\s+(?:<-->|<--|-->|<>|--|>|<|-)\s+|,/g)) nameStart = sep.index + sep[0].length;
        const nameText = text.slice(nameStart, seg.from).trim();
        const indent = text.slice(0, lead);
        add(i, seg.from, seg.to, 'warning', t('lint.propsInArrow', { name: nameText }), [
          {
            label: t('lint.moveToOwnLine'),
            changes: [
              { from: starts[i], to: starts[i], insert: `${indent}${nameText} ${text.slice(seg.from, seg.to)}\n` },
              { from: starts[i] + seg.from - (text[seg.from - 1] === ' ' ? 1 : 0), to: starts[i] + seg.to, insert: '' },
            ],
          },
        ]);
        continue;
      }
      let offset = seg.from + 1;
      for (const part of seg.body.split(/,(?=(?:[^"]*"[^"]*")*[^"]*$)/)) {
        const pFrom = offset;
        offset += part.length + 1;
        const trimmed = part.trim();
        if (!trimmed) continue;
        const pLead = pFrom + part.indexOf(trimmed);
        const m = trimmed.match(/^([\w-]+)\s*:\s*(.*)$/);
        if (!m) {
          const kw = trimmed.match(/^([\w-]+)\s+(.+)$/);
          if (kw && (PROPERTIES[kw[1].toLowerCase()] || PROPERTY_ALIASES[kw[1].toLowerCase()])) add(i, pLead, pLead + trimmed.length, 'error', t('lint.missingColon', { key: kw[1] }), [replace(i, pLead, pLead + trimmed.length, `${kw[1]}: ${kw[2]}`, t('lint.addColon'))]);
          else add(i, pLead, pLead + trimmed.length, 'error', t('lint.propertySyntax'));
          continue;
        }
        const key = m[1].toLowerCase();
        const value = m[2].trim().replace(/^"(.*)"$/, '$1');
        const keyTo = pLead + m[1].length;
        const valFrom = pLead + trimmed.length - m[2].trim().length;
        const valTo = pLead + trimmed.length;
        if (onEdgeLabel) {
          if (!EDGE_PROPERTIES.includes(key)) {
            const near = PROPERTY_ALIASES[key] && EDGE_PROPERTIES.includes(PROPERTY_ALIASES[key]) ? [PROPERTY_ALIASES[key]] : closest(key, EDGE_PROPERTIES);
            add(i, pLead, keyTo, 'warning', t('anim.lintArrowProps', { key: m[1] }), (near.length ? near : ['color']).map((k) => replace(i, pLead, keyTo, k)));
            continue;
          }
        } else if (!PROPERTIES[key]) {
          const near = PROPERTY_ALIASES[key] ? [PROPERTY_ALIASES[key]] : closest(key, Object.keys(PROPERTIES));
          add(i, pLead, keyTo, 'warning', t(near.length ? 'lint.unknownProperty' : 'lint.unknownPropertyHint', { key: m[1] }), near.map((k) => replace(i, pLead, keyTo, k)));
          continue;
        }
        if (!value) {
          add(i, pLead, valTo, 'error', t('lint.needsValue', { key }));
          continue;
        }
        if (key === 'color' && !NAMED_COLORS[value.toLowerCase()] && !/^#([0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(value)) {
          const near = closest(value, COLORS);
          add(i, valFrom, valTo, 'warning', t('lint.unknownColor', { value }), near.map((c) => replace(i, valFrom, valTo, c)));
        } else if (key === 'shape' && !SHAPES.includes(value.toLowerCase())) {
          const near = closest(value, SHAPES);
          add(i, valFrom, valTo, 'warning', near.length ? t('lint.unknownShape', { value }) : t('lint.unknownShapeList', { value, shapes: SHAPES.slice(1, 9).join(', ') }), near.map((s) => replace(i, valFrom, valTo, s)));
        } else if (key === 'animate') {
          const effect = parseEffect(value);
          const fits = onEdgeLabel ? LINE_EFFECTS : SHAPE_EFFECTS;
          if (!effect) {
            const near = closest(value, LOOP_EFFECTS);
            add(i, valFrom, valTo, 'warning', t('anim.lintUnknownEffect', { value }), (near.length ? near : fits.filter((f) => f !== 'none')).map((v) => replace(i, valFrom, valTo, v)));
          } else if (!fits.includes(effect)) {
            add(i, valFrom, valTo, 'warning', t(onEdgeLabel ? 'anim.lintEdgeEffect' : 'anim.lintNodeEffect', { value }), fits.filter((f) => f !== 'none').map((v) => replace(i, valFrom, valTo, v)));
          }
        } else if (key === 'speed' && !(SPEEDS as string[]).includes(value.toLowerCase())) {
          add(i, valFrom, valTo, 'warning', t('anim.lintValues', { key, values: SPEEDS.join(', ') }), SPEEDS.map((v) => replace(i, valFrom, valTo, v)));
        } else if (key === 'enter' && !(ENTRANCES as string[]).includes(value.toLowerCase())) {
          const near = closest(value, ENTRANCES);
          add(i, valFrom, valTo, 'warning', t('anim.lintValues', { key, values: ENTRANCES.join(', ') }), (near.length ? near : ENTRANCES.slice(1)).map((v) => replace(i, valFrom, valTo, v)));
        } else if (key === 'reverse' && !/^(true|false|yes|no)$/i.test(value)) {
          add(i, valFrom, valTo, 'warning', t('anim.lintValues', { key, values: 'true, false' }), BOOLEAN_VALUES.map((v) => replace(i, valFrom, valTo, v)));
        } else if (key === 'order' && !/^\d+$/.test(value)) {
          add(i, valFrom, valTo, 'warning', t('anim.lintOrder', { value }));
        } else if (key === 'phase' && d.kind === 'swimlane' && !(d.phases ?? []).some((p) => p.toLowerCase() === value.toLowerCase())) {
          const phases = d.phases ?? [];
          const near = closest(value, phases);
          add(i, valFrom, valTo, 'warning', phases.length ? t('lint.unknownPhase', { value, phases: phases.join(', ') }) : t('lint.noPhases', { value }), (near.length ? near : phases).map((v) => replace(i, valFrom, valTo, v)));
        } else if (key === 'icon' && opts.iconExists?.(value) === false) {
          const near = opts.suggestIcons?.(value) ?? [];
          add(i, valFrom, valTo, 'warning', t('lint.noIcon', { value }), near.map((s) => replace(i, valFrom, valTo, s)));
        }
      }
    }

    if (tableField) return;

    // arrows the parser won't see
    if (!edge && !line.endsWith('{')) {
      const foreign = masked.match(/\s(->|=>|==>|->>|-\.->)\s/);
      if (foreign?.index !== undefined) {
        const at = foreign.index + 1;
        add(i, at, at + foreign[1].length, 'warning', t('lint.foreignArrow', { op: foreign[1] }), [replace(i, at, at + foreign[1].length, '>'), replace(i, at, at + foreign[1].length, '-->')]);
        return;
      }
      const tight = masked.match(/(<-->|<--|-->|<>|>|<)/);
      if (tight?.index !== undefined && tight.index > lead) {
        const at = tight.index;
        const op = tight[1];
        add(i, at, at + op.length, 'warning', t('lint.spaceAround', { op }), [replace(i, text.slice(0, at).trimEnd().length, at + op.length + (text.slice(at + op.length).length - text.slice(at + op.length).trimStart().length), ` ${op} `, t('lint.addSpaces'))]);
        return;
      }
    }

    if (edge) {
      // remember where each name is, to catch two spellings of the same box
      const body = colon >= 0 ? masked.slice(0, colon) : masked;
      let at = 0;
      const pieces: [number, number][] = [];
      for (const sep of body.matchAll(/\s+(?:<-->|<--|-->|<>|--|>|<|-)\s+|,/g)) {
        pieces.push([at, sep.index]);
        at = sep.index + sep[0].length;
      }
      pieces.push([at, body.length]);
      for (const [a, b] of pieces) {
        const piece = body.slice(a, b);
        const name = piece.trim();
        if (!name) continue;
        const from = a + piece.indexOf(name);
        const full = text.slice(from, from + name.length).replace(/^"(.*)"$/, '$1');
        endpoints.push({ name: full, line: i, from });
      }
    } else if (!line.endsWith('{')) {
      declared.set(line.replace(/^participant\s+/i, '').replace(/\s*\[.*\]$/, '').trim().replace(/^"(.*)"$/, '$1'), i);
    }
  });

  // a name used in an arrow that's almost a declared one
  if (declared.size && d.kind !== 'erd') {
    const names = [...declared.keys()];
    for (const e of endpoints) {
      if (declared.has(e.name)) continue;
      const near = closest(e.name, names, 2).filter((n) => n.length >= 3);
      if (near.length) add(e.line, e.from, e.from + e.name.length, 'warning', t('lint.undeclared', { name: e.name, near: near[0] }), near.map((n) => replace(e.line, e.from, e.from + e.name.length, n)));
    }
  }

  // parser errors not already explained above
  for (const err of d.errors) {
    const i = Math.min(Math.max(err.line - 1, 0), lines.length - 1);
    if (problems.some((p) => p.line === i + 1 && p.severity === 'error')) continue;
    const text = splitComment(lines[i])[0];
    const lead = text.length - text.trimStart().length;
    const end = text.trimEnd().length;
    if (err.code === 'unexpectedBrace') add(i, lead, end, 'error', t('lint.strayBrace'), [{ label: t('lint.removeIt'), changes: [{ from: starts[i], to: starts[i] + lines[i].length + (i < lines.length - 1 ? 1 : 0), insert: '' }] }]);
    else if (err.code === 'missingBrace') {
      const name = err.name ?? '';
      const opener = lines.findIndex((l) => splitComment(l)[0].trim().endsWith('{') && l.includes(name));
      const o = opener >= 0 ? opener : i;
      const ot = splitComment(lines[o])[0];
      const tail = code.replace(/\s+$/, '').length;
      add(o, ot.length - ot.trimStart().length, ot.trimEnd().length, 'error', t('lint.missingClosingBrace', { name }), [{ label: t('lint.addBraceAtEnd'), changes: [{ from: tail, to: code.length, insert: `\n${' '.repeat(ot.length - ot.trimStart().length)}}\n` }] }]);
    } else if (err.code === 'unknownTable') {
      const name = err.name ?? '';
      const at = text.indexOf(name);
      const near = closest(name, d.tables.keys());
      add(i, at >= 0 ? at : lead, at >= 0 ? at + name.length : end, 'error', t('lint.noTable', { name }), near.map((t) => replace(i, at, at + name.length, t)));
    } else add(i, lead, end, 'error', err.message.replace(/"([^"]*)"/g, '“$1”'));
  }

  return problems.sort((a, b) => a.from - b.from);
}
