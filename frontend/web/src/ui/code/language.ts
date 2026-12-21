import { HighlightStyle, StreamLanguage, type StreamParser } from '@codemirror/language';
import { tags as t } from '@lezer/highlight';
import { NAMED_COLORS } from '../../lib/constants';

/** Syntax highlighting for our diagram language and for Mermaid. */

const ARROW_LINE = /\s(<-->|<--|-->|<>|--|>|<|-)\s/;
const SETTINGS = /^(direction|style|look|edges|routing)\b/i;
const KINDS = /^(flowchart|architecture|flow|sequence|sequence-diagram|erd|entity-relationship|swimlane)\s*$/i;

interface XState {
  /** inside [properties]: 'key' before the colon, 'value' after */
  attr: '' | 'key' | 'value';
  quoted: boolean;
  /** what the rest of the line is */
  rest: '' | 'title' | 'setting' | 'label';
  edge: boolean;
  field: 0 | 1 | 2;
  blocks: ('group' | 'table')[];
  erd: boolean;
  started: boolean;
}

export const xdrawParser: StreamParser<XState> = {
  name: 'xdraw',
  startState: () => ({ attr: '', quoted: false, rest: '', edge: false, field: 0, blocks: [], erd: false, started: false }),
  copyState: (s) => ({ ...s, blocks: [...s.blocks] }),
  token(stream, s) {
    if (stream.sol()) {
      s.attr = '';
      s.quoted = false;
      s.rest = '';
      s.field = 0;
      const line = stream.string.replace(/(^|\s)\/\/.*$/, '');
      s.edge = ARROW_LINE.test(line.replace(/"[^"]*"|\[[^\]]*\]/g, (m) => ' '.repeat(m.length)));
    }
    if (stream.eatSpace()) return null;
    if ((stream.sol() || /\s/.test(stream.string.charAt(stream.pos - 1))) && stream.match('//')) {
      stream.skipToEnd();
      return 'comment';
    }
    if (s.quoted || stream.peek() === '"') {
      if (!s.quoted) stream.next();
      s.quoted = true;
      while (!stream.eol()) if (stream.next() === '"') {
        s.quoted = false;
        break;
      }
      return 'string';
    }
    const lineStart = stream.string.slice(0, stream.pos).trim() === '';

    if (s.attr) {
      if (stream.eat(']')) {
        s.attr = '';
        return 'squareBracket';
      }
      if (stream.eat(',')) {
        s.attr = 'key';
        return 'punctuation';
      }
      if (stream.eat(':')) {
        s.attr = 'value';
        return 'punctuation';
      }
      if (s.attr === 'key') {
        if (!stream.match(/^[\w-]+/)) stream.next();
        return 'propertyName';
      }
      const v = stream.match(/^[^,\]"]+/) as RegExpMatchArray | null;
      if (!v) {
        stream.next();
        return null;
      }
      const word = v[0].trim().toLowerCase();
      if (/^#[0-9a-f]{3,8}$/.test(word)) return 'number';
      if (NAMED_COLORS[word]) return 'atom';
      return 'string';
    }
    if (stream.eat('[')) {
      s.attr = 'key';
      return 'squareBracket';
    }
    if (stream.eat('{')) {
      s.blocks.push(s.erd && !/^\s*legend\b/i.test(stream.string) ? 'table' : 'group');
      return 'brace';
    }
    if (stream.eat('}')) {
      s.blocks.pop();
      return 'brace';
    }

    if (lineStart) {
      if (!s.started) {
        s.started = true;
        if (stream.match(KINDS)) {
          s.erd = /^(erd|entity)/i.test(stream.current());
          return 'keyword';
        }
      }
      if (stream.match(/^title\b\s*:?/i)) {
        s.rest = 'title';
        return 'keyword';
      }
      if (stream.match(SETTINGS)) {
        s.rest = 'setting';
        stream.eat(':');
        return 'keyword';
      }
      if (stream.match(/^(group|participant)\b/i) || stream.match(/^(lane|phases|animate)(?= )/) || stream.match(/^legend(\s+auto)?\b/i)) return 'keyword';
      if (s.blocks[s.blocks.length - 1] === 'table') s.field = 1;
    }
    if (s.rest === 'title') {
      stream.skipToEnd();
      return 'heading';
    }
    if (s.rest === 'setting') {
      stream.match(/^\S+/);
      return 'atom';
    }
    if (s.field) {
      stream.match(/^\S+/);
      const kind = s.field;
      s.field = 2;
      if (kind === 1) return 'propertyName';
      return /^(pk|fk|unique|null|not)$/i.test(stream.current()) ? 'keyword' : 'typeName';
    }
    if (s.edge) {
      if (/\s/.test(stream.string.charAt(stream.pos - 1)) && stream.match(/^(<-->|<--|-->|<>|--|>|<|-)(?=\s)/)) return 'operator';
      if (s.rest !== 'label' && stream.peek() === ':') {
        stream.next();
        s.rest = 'label';
        return 'punctuation';
      }
      if (s.rest === 'label') {
        if (!stream.match(/^[^[]+/)) stream.next();
        return 'labelName';
      }
      if (stream.eat(',')) return 'punctuation';
      if (!stream.match(/^[^\s,[":]+/)) stream.next();
      return 'variableName';
    }
    if (!stream.match(/^[^\s[":{]+/)) stream.next();
    return 'variableName.definition';
  },
  languageData: { commentTokens: { line: '//' } },
};

const MERMAID_HEADER = /^(graph|flowchart|sequenceDiagram|erDiagram|classDiagram(-v2)?|stateDiagram(-v2)?|mindmap|gantt|pie|journey|gitGraph|timeline|quadrantChart|requirementDiagram|C4\w+|sankey(-beta)?|xychart(-beta)?|block(-beta)?|packet(-beta)?|architecture(-beta)?|kanban|radar(-beta)?|treemap(-beta)?|flowchart-elk)\b/;
const MERMAID_KEYWORDS =
  /^(subgraph|end|direction|participant|actor|loop|alt|else|opt|par|and|critical|option|break|rect|box|note|over|left of|right of|activate|deactivate|autonumber|class|classDef|style|linkStyle|click|state|as|title|section|dateFormat|axisFormat|TB|TD|BT|RL|LR)\b/;
const MERMAID_ARROW = /^(<<-+>>|<?[-=.]{2,}[>xo)]?>?|-+>>|-+[x)]|<\|--|--\|>|[|o}]{1,2}[-.]{2}[|o{]{1,2}|\*--|--\*|o--|--o|\.\.>|<\.\.|-\.->|==>|-->|->>|->)/;

/** C4 macros (C4-PlantUML and Mermaid's C4 diagrams), when a bracket follows. */
const C4_MACRO = /^(Person(_Ext)?|(System|Container|Component)(Db|Queue)?(_Ext)?|(Enterprise_|System_|Container_)?Boundary|(Deployment_)?Node(_[LR])?|(Bi)?Rel(Index)?(_\w+)?|Update\w+|Add\w*Tag|SHOW_\w+|HIDE_\w+|LAYOUT_\w+|Lay_\w+)(?=\s*\()/;

export const mermaidParser: StreamParser<{ started: boolean; label: boolean }> = {
  name: 'mermaid',
  startState: () => ({ started: false, label: false }),
  token(stream, s) {
    if (stream.sol()) s.label = false;
    if (stream.eatSpace()) return null;
    if (stream.match('%%')) {
      stream.skipToEnd();
      return 'comment';
    }
    if (s.label) {
      stream.skipToEnd();
      return 'string';
    }
    // C4-PlantUML: @startuml/@enduml, !include lines and ' comments (C4 code shares Mermaid's highlighting)
    if (stream.sol() || stream.string.slice(0, stream.pos).trim() === '') {
      if (stream.match(/^'.*/) || stream.match(/^\/'.*/)) return 'comment';
      if (stream.match(/^@(startuml|enduml)\b/)) {
        s.started = true;
        return 'keyword';
      }
      if (stream.match(/^![a-z]+/)) {
        stream.skipToEnd();
        return 'comment';
      }
    }
    if (stream.match(C4_MACRO)) {
      s.started = true;
      return 'keyword';
    }
    if (stream.match(/^\$\w+(?=\s*=)/)) return 'propertyName';
    if (!s.started && stream.match(MERMAID_HEADER)) {
      s.started = true;
      return 'keyword';
    }
    if (stream.match(/^"[^"]*"?/)) return 'string';
    if (stream.match(/^\|[^|]*\|?/)) return 'string';
    if (stream.match(MERMAID_ARROW)) return 'operator';
    if (stream.peek() === ':') {
      stream.next();
      s.label = true;
      return 'punctuation';
    }
    if (stream.match(/^[[\](){}]+/)) return 'bracket';
    if (stream.string.slice(0, stream.pos).trim() === '' || /\s/.test(stream.string.charAt(stream.pos - 1))) {
      if (stream.match(MERMAID_KEYWORDS)) return 'keyword';
    }
    if (stream.match(/^[\w-]+/)) return 'variableName';
    stream.next();
    return null;
  },
  languageData: { commentTokens: { line: '%%' } },
};

export const xdrawLanguage = StreamLanguage.define(xdrawParser);
export const mermaidLanguage = StreamLanguage.define(mermaidParser);

/** Colours come from CSS variables, so they follow the light and dark themes. */
export const highlight = HighlightStyle.define([
  { tag: t.comment, color: 'var(--code-comment)', fontStyle: 'italic' },
  { tag: t.keyword, color: 'var(--code-keyword)', fontWeight: '600' },
  { tag: t.heading, color: 'var(--code-heading)', fontWeight: '600' },
  { tag: [t.string, t.special(t.string)], color: 'var(--code-string)' },
  { tag: t.labelName, color: 'var(--code-label)' },
  { tag: t.propertyName, color: 'var(--code-property)' },
  { tag: [t.atom, t.number], color: 'var(--code-atom)' },
  { tag: t.typeName, color: 'var(--code-type)' },
  { tag: t.operator, color: 'var(--code-operator)', fontWeight: '700' },
  { tag: t.definition(t.variableName), color: 'var(--code-name)', fontWeight: '500' },
  { tag: [t.brace, t.squareBracket, t.bracket, t.punctuation], color: 'var(--muted)' },
]);
