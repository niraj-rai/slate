/**
 * What Copilot can do to a board: one vocabulary of operations, shared by both ways Copilot runs.
 *
 * - Signed in, the server's model offers them in a `canvas.changes` block (CanvasBlocks on the
 *   server checks its shape); in the browser, on the person's own key, the model calls the
 *   `canvas_propose_changes` tool with them (browser/turn.ts). Either way they arrive here first.
 * - {@link checkOps} keeps only operations it recognises, with fields of the right kinds and sizes,
 *   rebuilt from those fields alone: a model wrote them, and part of what it read was typed by
 *   somebody else. Nothing it leaves out is repaired.
 * - The board runs what survives as one undoable step (ai/ops.ts), when the person presses Apply
 *   on the card, and the card can take it back.
 *
 * Pure: imported by the Copilot frame and by the editor, neither of whose state it touches.
 */

export const SHAPES = ['rectangle', 'ellipse', 'diamond', 'cylinder', 'triangle', 'text', 'sticky', 'frame'] as const;
export type OpShape = (typeof SHAPES)[number];

export const COLORS = ['black', 'gray', 'red', 'orange', 'yellow', 'green', 'teal', 'blue', 'purple', 'pink', 'white', 'none'] as const;
export type OpColor = (typeof COLORS)[number] | `#${string}`;

export const ALIGN_TO = ['left', 'hcenter', 'right', 'top', 'vcenter', 'bottom'] as const;
export const EXPORT_FORMATS = ['png', 'svg', 'xdraw'] as const;

/**
 * Actions from the app's registry (src/actions/registry.ts) Copilot may run by id: the ones that
 * act on the board or the view, not the ones that open a file picker or change settings.
 */
export const RUNNABLE_ACTIONS = [
  'undo',
  'redo',
  'selectAll',
  'duplicate',
  'delete',
  'group',
  'ungroup',
  'lock',
  'bringToFront',
  'sendToBack',
  'bringForward',
  'sendBackward',
  'zoomFit',
  'zoomSelection',
  'zoomIn',
  'zoomOut',
  'grid',
  'minimap',
  'snap',
  'sketchy',
  'clean',
  'autoAnimate',
  'layout.auto',
  'layout.vertical',
  'layout.horizontal',
  'present',
  'templates',
  'export',
  'share',
  'panel.code',
  'panel.library',
  'panel.frames',
  'panel.elements',
  'clear',
  'newBoard',
  'myBoards',
  'text.bold',
  'text.italic',
  'text.underline',
] as const;
export type RunnableAction = (typeof RUNNABLE_ACTIONS)[number];

/** Registry actions that take something away the person may want: asked about first. */
const DESTRUCTIVE_ACTIONS: readonly string[] = ['delete', 'clear'];

export interface OpStyle {
  stroke?: OpColor;
  fill?: OpColor;
  fillStyle?: 'solid' | 'hachure' | 'cross-hatch' | 'none';
  strokeWidth?: number;
  strokeStyle?: 'solid' | 'dashed' | 'dotted';
  fontSize?: number;
  opacity?: number;
  bold?: boolean;
  italic?: boolean;
  rounded?: boolean;
  /** Hand-drawn (true) or clean lines (false). */
  sketch?: boolean;
}

/**
 * One operation. Element ids are the board's (in square brackets in what the board shows), or the
 * `ref` an earlier `add` or `connect` in the same plan gave what it made.
 */
export type CopilotOp =
  | ({ op: 'add'; ref?: string; shape: OpShape; text?: string; x?: number; y?: number; width?: number; height?: number; near?: string; side?: 'right' | 'below' | 'left' | 'above' } & OpStyle)
  | ({ op: 'connect'; ref?: string; from: string; to: string; label?: string; arrow?: boolean } & Pick<OpStyle, 'stroke' | 'strokeStyle' | 'strokeWidth'>)
  | { op: 'update'; ids: string[]; text?: string; x?: number; y?: number; dx?: number; dy?: number; width?: number; height?: number }
  | ({ op: 'style'; ids: string[] } & OpStyle)
  | { op: 'delete'; ids: string[] }
  | { op: 'select'; ids: string[] }
  | { op: 'group'; ids: string[] }
  | { op: 'ungroup'; ids: string[] }
  | { op: 'align'; ids: string[]; to: (typeof ALIGN_TO)[number] }
  | { op: 'distribute'; ids: string[]; axis: 'h' | 'v' }
  | { op: 'layout'; ids?: string[]; direction?: 'auto' | 'down' | 'right' }
  | { op: 'diagram'; code: string; mode: 'insert' | 'replace' | 'board'; name?: string }
  | { op: 'template'; id: string }
  | { op: 'shape'; id: string }
  | { op: 'icon'; id: string; text?: string }
  | { op: 'board.new'; name?: string }
  | { op: 'board.open'; id: string }
  | { op: 'board.rename'; name: string }
  | { op: 'present'; from?: number }
  | { op: 'export'; format: (typeof EXPORT_FORMATS)[number] }
  | { op: 'zoom'; to: 'fit' | 'selection'; ids?: string[] }
  | { op: 'action'; id: RunnableAction };

export type OpName = CopilotOp['op'];

export const OP_NAMES: readonly OpName[] = [
  'add',
  'connect',
  'update',
  'style',
  'delete',
  'select',
  'group',
  'ungroup',
  'align',
  'distribute',
  'layout',
  'diagram',
  'template',
  'shape',
  'icon',
  'board.new',
  'board.open',
  'board.rename',
  'present',
  'export',
  'zoom',
  'action',
];

/** The most operations one plan may carry, and the bounds on what they say. */
export const MOST = { ops: 60, ids: 200, text: 500, name: 120, code: 20_000, ref: 40, coordinate: 100_000, size: 10_000 } as const;

const obj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const str = (v: unknown, most: number): v is string => typeof v === 'string' && v.trim().length > 0 && v.length <= most;
const num = (v: unknown, most: number, least = -most): v is number => typeof v === 'number' && Number.isFinite(v) && v >= least && v <= most;
const oneOf = <T extends string>(v: unknown, list: readonly T[]): v is T => typeof v === 'string' && (list as readonly string[]).includes(v);
const HEX = /^#[0-9a-fA-F]{3}(?:[0-9a-fA-F]{3})?$/;
const color = (v: unknown): v is OpColor => oneOf(v, COLORS) || (typeof v === 'string' && HEX.test(v));
/** An id or a ref: letters, digits and a few marks, never markup. */
const ID = /^[\w.:-]{1,80}$/;
const id = (v: unknown): v is string => typeof v === 'string' && ID.test(v);

function ids(v: unknown): string[] | null {
  if (!Array.isArray(v) || !v.length || v.length > MOST.ids) return null;
  return v.every(id) ? [...v] : null;
}

/** The optional fields of an operation that pass, copied; one that is there and fails fails the operation. */
function optional<T extends Record<string, unknown>>(raw: Record<string, unknown>, checks: { [K in keyof T]: (v: unknown) => boolean }): Partial<T> | null {
  const kept: Record<string, unknown> = {};
  for (const [key, check] of Object.entries(checks) as [string, (v: unknown) => boolean][]) {
    const v = raw[key];
    if (v === undefined || v === null) continue;
    if (!check(v)) return null;
    kept[key] = v;
  }
  return kept as Partial<T>;
}

const STYLE_CHECKS = {
  stroke: color,
  fill: color,
  fillStyle: (v: unknown) => oneOf(v, ['solid', 'hachure', 'cross-hatch', 'none'] as const),
  strokeWidth: (v: unknown) => num(v, 16, 0.5),
  strokeStyle: (v: unknown) => oneOf(v, ['solid', 'dashed', 'dotted'] as const),
  fontSize: (v: unknown) => num(v, 200, 6),
  opacity: (v: unknown) => num(v, 100, 5),
  bold: (v: unknown) => typeof v === 'boolean',
  italic: (v: unknown) => typeof v === 'boolean',
  rounded: (v: unknown) => typeof v === 'boolean',
  sketch: (v: unknown) => typeof v === 'boolean',
};

const coordinate = (v: unknown) => num(v, MOST.coordinate);
const size = (v: unknown) => num(v, MOST.size, 4);
const text = (v: unknown) => typeof v === 'string' && v.length <= MOST.text;

/** One operation, checked and rebuilt; null when it doesn't pass. */
export function checkOp(raw: unknown): CopilotOp | null {
  if (!obj(raw) || !oneOf(raw.op, OP_NAMES)) return null;
  const ref = raw.ref === undefined || raw.ref === null ? undefined : id(raw.ref) && raw.ref.length <= MOST.ref ? raw.ref : null;
  if (ref === null) return null;
  const withRef = ref ? { ref } : {};

  switch (raw.op) {
    case 'add': {
      if (!oneOf(raw.shape, SHAPES)) return null;
      const rest = optional(raw, { text, x: coordinate, y: coordinate, width: size, height: size, near: id, side: (v) => oneOf(v, ['right', 'below', 'left', 'above'] as const), ...STYLE_CHECKS });
      return rest && ({ op: 'add', ...withRef, shape: raw.shape, ...rest } as CopilotOp);
    }
    case 'connect': {
      if (!id(raw.from) || !id(raw.to)) return null;
      const rest = optional(raw, { label: text, arrow: (v) => typeof v === 'boolean', stroke: color, strokeStyle: STYLE_CHECKS.strokeStyle, strokeWidth: STYLE_CHECKS.strokeWidth });
      return rest && ({ op: 'connect', ...withRef, from: raw.from, to: raw.to, ...rest } as CopilotOp);
    }
    case 'update': {
      const list = ids(raw.ids);
      const rest = optional(raw, { text, x: coordinate, y: coordinate, dx: coordinate, dy: coordinate, width: size, height: size });
      if (!list || !rest || !Object.keys(rest).length) return null;
      return { op: 'update', ids: list, ...rest } as CopilotOp;
    }
    case 'style': {
      const list = ids(raw.ids);
      const rest = optional(raw, STYLE_CHECKS);
      if (!list || !rest || !Object.keys(rest).length) return null;
      return { op: 'style', ids: list, ...rest } as CopilotOp;
    }
    case 'delete':
    case 'select':
    case 'group':
    case 'ungroup': {
      const list = ids(raw.ids);
      if (!list || (raw.op === 'group' && list.length < 2)) return null;
      return { op: raw.op, ids: list };
    }
    case 'align': {
      const list = ids(raw.ids);
      return list && list.length >= 2 && oneOf(raw.to, ALIGN_TO) ? { op: 'align', ids: list, to: raw.to } : null;
    }
    case 'distribute': {
      const list = ids(raw.ids);
      return list && list.length >= 3 && oneOf(raw.axis, ['h', 'v'] as const) ? { op: 'distribute', ids: list, axis: raw.axis } : null;
    }
    case 'layout': {
      const list = raw.ids === undefined || raw.ids === null ? undefined : ids(raw.ids);
      if (list === null) return null;
      // without one, each diagram keeps the direction it already flows in
      const direction = raw.direction === undefined || raw.direction === null ? 'auto' : raw.direction;
      if (!oneOf(direction, ['auto', 'down', 'right'] as const)) return null;
      return { op: 'layout', ...(list ? { ids: list } : {}), direction };
    }
    case 'diagram': {
      const mode = raw.mode ?? 'insert';
      if (!str(raw.code, MOST.code) || !oneOf(mode, ['insert', 'replace', 'board'] as const)) return null;
      if (raw.name !== undefined && raw.name !== null && !str(raw.name, MOST.name)) return null;
      return { op: 'diagram', code: raw.code, mode, ...(typeof raw.name === 'string' ? { name: raw.name } : {}) };
    }
    case 'template':
    case 'shape':
      return id(raw.id) ? { op: raw.op, id: raw.id } : null;
    case 'icon': {
      if (!id(raw.id)) return null;
      if (raw.text !== undefined && raw.text !== null && !text(raw.text)) return null;
      return { op: 'icon', id: raw.id, ...(typeof raw.text === 'string' && raw.text ? { text: raw.text } : {}) };
    }
    case 'board.new':
      if (raw.name !== undefined && raw.name !== null && !str(raw.name, MOST.name)) return null;
      return { op: 'board.new', ...(typeof raw.name === 'string' ? { name: raw.name } : {}) };
    case 'board.open':
      return id(raw.id) ? { op: 'board.open', id: raw.id } : null;
    case 'board.rename':
      return str(raw.name, MOST.name) ? { op: 'board.rename', name: raw.name } : null;
    case 'present':
      if (raw.from !== undefined && raw.from !== null && !num(raw.from, 500, 0)) return null;
      return { op: 'present', ...(typeof raw.from === 'number' ? { from: Math.floor(raw.from) } : {}) };
    case 'export':
      return oneOf(raw.format, EXPORT_FORMATS) ? { op: 'export', format: raw.format } : null;
    case 'zoom': {
      if (!oneOf(raw.to, ['fit', 'selection'] as const)) return null;
      const list = raw.ids === undefined || raw.ids === null ? undefined : ids(raw.ids);
      if (list === null) return null;
      return { op: 'zoom', to: raw.to, ...(list ? { ids: list } : {}) };
    }
    case 'action':
      return oneOf(raw.id, RUNNABLE_ACTIONS) ? { op: 'action', id: raw.id } : null;
  }
  return null;
}

export interface CheckedOps {
  ops: CopilotOp[];
  /** Why each dropped operation was dropped, by its place in what was given: for the model to fix. */
  problems: string[];
}

/**
 * A plan, checked: the operations that pass, and what was wrong with the rest. A ref used before
 * an operation makes it, or made twice, fails the operation that uses it.
 */
export function checkOps(raw: unknown): CheckedOps {
  if (!Array.isArray(raw)) return { ops: [], problems: ['"ops" must be an array of operations.'] };
  const ops: CopilotOp[] = [];
  const problems: string[] = [];
  const refs = new Set<string>();
  raw.slice(0, MOST.ops).forEach((item, i) => {
    const op = checkOp(item);
    if (!op) {
      const name = obj(item) && typeof item.op === 'string' ? item.op.slice(0, 40) : '?';
      problems.push(`#${i + 1} (${name}): ${oneOf(name, OP_NAMES) ? 'a field is missing, of the wrong kind or too long' : 'not an operation there is'}.`);
      return;
    }
    if ('ref' in op && op.ref) {
      if (refs.has(op.ref)) {
        problems.push(`#${i + 1}: the ref "${op.ref}" is used twice.`);
        return;
      }
      refs.add(op.ref);
    }
    ops.push(op);
  });
  if (raw.length > MOST.ops) problems.push(`Only the first ${MOST.ops} operations are kept.`);
  return { ops, problems };
}

/** Whether the operation takes away something the person may want: they confirm it first, and Auto never applies it. */
export function isDestructive(op: CopilotOp): boolean {
  switch (op.op) {
    case 'delete':
      return true;
    case 'diagram':
      return op.mode === 'replace';
    case 'action':
      return DESTRUCTIVE_ACTIONS.includes(op.id);
    default:
      return false;
  }
}

/** Whether the operation changes the board's content (and so can be undone with it), rather than the view or the app. */
export function changesContent(op: CopilotOp): boolean {
  return !['select', 'zoom', 'present', 'export', 'board.new', 'board.open', 'board.rename', 'action'].includes(op.op);
}

/** The element ids an operation names, refs included. */
export function namedIds(op: CopilotOp): string[] {
  switch (op.op) {
    case 'connect':
      return [op.from, op.to];
    case 'add':
      return op.near ? [op.near] : [];
    default:
      return 'ids' in op && Array.isArray(op.ids) ? op.ids : [];
  }
}

/** The JSON shape of an operation, as the model is told it: the same words on the server (CanvasBlocks.Changes) and in the browser. */
export const OPS_GUIDE = `Operations, each a JSON object with an "op" field:
  {"op":"add","ref":"a","shape":"rectangle|ellipse|diamond|cylinder|triangle|text|sticky|frame","text":"...","near":"<id or ref>","side":"right|below|left|above","fill":"blue","stroke":"#1971c2"}  - a new element; x, y, width, height optional (placed beside what is there, or beside "near")
  {"op":"connect","ref":"c","from":"<id or ref>","to":"<id or ref>","label":"...","arrow":true,"strokeStyle":"dashed"}
  {"op":"update","ids":["<id>"],"text":"...","dx":40,"dy":0}  - also x, y, width, height
  {"op":"style","ids":["<id>"],"stroke":"red","fill":"yellow","fillStyle":"solid","strokeWidth":2,"strokeStyle":"dashed","fontSize":20,"opacity":80,"bold":true,"rounded":true,"sketch":false}
  {"op":"delete","ids":["<id>"]}   {"op":"select","ids":["<id>"]}   {"op":"group","ids":[...]}   {"op":"ungroup","ids":[...]}
  {"op":"align","ids":[...],"to":"left|hcenter|right|top|vcenter|bottom"}   {"op":"distribute","ids":[...],"axis":"h|v"}
  {"op":"layout","ids":[...],"direction":"auto|down|right"}  - auto-layout the connected shapes (all of the board's without ids); "auto" (the default) keeps the way each diagram already flows
  {"op":"diagram","code":"<complete checked diagram code>","mode":"insert|replace|board","name":"..."}  - "board" opens it as a new board
  {"op":"template","id":"<template id>"}   {"op":"shape","id":"<library shape id>"}   {"op":"icon","id":"<icon id, like aws:lambda or lucide:server>","text":"..."}
  {"op":"board.new","name":"..."}   {"op":"board.open","id":"<board id>"}   {"op":"board.rename","name":"..."}
  {"op":"present"}   {"op":"export","format":"png|svg|xdraw"}   {"op":"zoom","to":"fit|selection"}
  {"op":"action","id":"<one of: ${RUNNABLE_ACTIONS.join(', ')}>"}
Ids are the board's element ids (in square brackets in what the board shows), or a "ref" an earlier operation in the same list gave what it made. Colours: ${COLORS.join(', ')}, or #rrggbb.`;
