import type { CellMarks, ListKind, Mark, RichBlock, RichPara, RichTable, TableData, XElement } from '../types';

/**
 * Lists and tables in sticky notes and text boxes, and the table shape's cells.
 *
 * A note or text box keeps its words in `text` as before. When it has a list or a table it also
 * keeps `rich`, a list of blocks, and `text` holds the same content as plain text (bullets as "•",
 * numbers as "1.", table cells split by " | "). So search, Copilot, screen readers and older
 * versions of the app still read it, and a board saved before lists existed loads unchanged.
 * Something that changes `text` without knowing about `rich` (an older app in a live session,
 * a find-and-replace) leaves the two out of step: then `text` wins and the element is plain again.
 */

/** Deepest list level (0 is the outermost). */
export const MAX_LEVEL = 5;
export const MAX_TABLE_ROWS = 50;
export const MAX_TABLE_COLS = 12;

/** Elements that can hold lists and tables. */
export const canHoldRich = (el: Pick<XElement, 'type'>) => el.type === 'sticky' || el.type === 'text';

export const para = (text = '', list?: ListKind, level = 0, marks?: Mark[]): RichPara => ({ t: 'p', text, ...(list ? { list } : {}), ...(level ? { level } : {}), ...(marks?.length ? { marks } : {}) });

export function emptyRows(rows: number, cols: number): string[][] {
  return Array.from({ length: rows }, () => Array.from({ length: cols }, () => ''));
}

export const table = (rows: number, cols: number, header = true): RichTable => ({ t: 'table', rows: emptyRows(clampRows(rows), clampCols(cols)), ...(header ? { header } : {}) });

const clampRows = (n: number) => Math.max(1, Math.min(MAX_TABLE_ROWS, Math.round(n) || 1));
const clampCols = (n: number) => Math.max(1, Math.min(MAX_TABLE_COLS, Math.round(n) || 1));

/** The marker drawn before each paragraph: "•", "◦", "▪" by level for bullets, the item's number for numbered lists, '' otherwise. */
export function listMarkers(blocks: RichBlock[]): string[] {
  const counters: number[] = [];
  return blocks.map((b) => {
    if (b.t !== 'p' || !b.list) {
      counters.length = 0;
      return '';
    }
    const level = b.level ?? 0;
    // going back out ends the deeper lists; a bullet at a level ends a numbered run there
    counters.length = Math.min(counters.length, level + 1);
    for (let i = 0; i < level; i++) counters[i] ??= 0;
    if (b.list === 'bullet') {
      counters[level] = 0;
      return BULLETS[level % BULLETS.length];
    }
    counters[level] = (counters[level] ?? 0) + 1;
    return `${counters[level]}.`;
  });
}
const BULLETS = ['•', '◦', '▪'];

const cellText = (c: string) => c.replace(/\s*\n\s*/g, ' ');

/** The content as plain text: what `text` holds alongside `rich`. */
export function richToPlain(blocks: RichBlock[]): string {
  const markers = listMarkers(blocks);
  return blocks
    .map((b, i) => {
      if (b.t === 'table') return b.rows.map((r) => r.map(cellText).join(' | ')).join('\n');
      const marker = markers[i] ? `${markers[i]} ` : '';
      return '  '.repeat(b.level ?? 0) + marker + b.text;
    })
    .join('\n');
}

/** The table shape's cells as plain text, a row per line. */
export const tableToPlain = (rows: string[][]) => rows.map((r) => r.map(cellText).join(' | ')).join('\n');

const plainCache = new WeakMap<RichBlock[], string>();
function cachedPlain(blocks: RichBlock[]) {
  let s = plainCache.get(blocks);
  if (s === undefined) plainCache.set(blocks, (s = richToPlain(blocks)));
  return s;
}

/** The element's blocks when it has any and they still match its text; otherwise null (plain text). */
export function activeRich(el: Pick<XElement, 'type' | 'rich' | 'text'>): RichBlock[] | null {
  if (!Array.isArray(el.rich) || !el.rich.length || !canHoldRich(el)) return null;
  try {
    return cachedPlain(el.rich) === el.text ? el.rich : null;
  } catch {
    // malformed blocks from a hand-edited file: the plain text still shows
    return null;
  }
}

/** Plain text as paragraphs, a line each. */
export const plainToBlocks = (text: string): RichBlock[] => text.split('\n').map((line) => para(line));

/** Whether the blocks are only plain paragraphs, with nothing a plain text could not say. */
export const isPlain = (blocks: RichBlock[]) => blocks.every((b) => b.t === 'p' && !b.list && !b.level && !b.marks?.length);

/**
 * The patch that stores blocks on an element: `rich` and its plain-text copy, or just the text
 * when nothing in it needs `rich`, so plain text stays plain.
 */
export function richPatch(blocks: RichBlock[]): Pick<XElement, 'rich' | 'text'> {
  if (!blocks.length || isPlain(blocks)) return { rich: undefined, text: blocks.map((b) => (b.t === 'p' ? b.text : '')).join('\n') };
  return { rich: blocks, text: richToPlain(blocks) };
}

/** The element's content as blocks, plain text as paragraphs. */
export const blocksOf = (el: Pick<XElement, 'type' | 'rich' | 'text'>): RichBlock[] => activeRich(el) ?? plainToBlocks(el.text);

// ---------- list editing ----------

/** A markdown list start typed at the beginning of a line: "- ", "* " or "1. ". */
export function markdownList(text: string): { list: ListKind; rest: string } | null {
  const m = /^([-*]|\d{1,3}[.)]) /.exec(text);
  if (!m) return null;
  return { list: /\d/.test(m[1]) ? 'ordered' : 'bullet', rest: text.slice(m[0].length) };
}

/**
 * Turns a list on for the paragraphs `from`…`to`, or off when they all are that kind of list
 * already. Tables in the range are left as they are.
 */
export function toggleList(blocks: RichBlock[], kind: ListKind, from = 0, to = blocks.length - 1): RichBlock[] {
  const range = blocks.slice(from, to + 1).filter((b): b is RichPara => b.t === 'p');
  const off = range.length > 0 && range.every((b) => b.list === kind);
  return blocks.map((b, i) => {
    if (i < from || i > to || b.t !== 'p') return b;
    if (off) return para(b.text, undefined, 0, b.marks);
    return para(b.text, kind, b.level ?? 0, b.marks);
  });
}

/** The list kind every paragraph in the range has, or null. */
export function listOf(blocks: RichBlock[], from = 0, to = blocks.length - 1): ListKind | null {
  const range = blocks.slice(from, to + 1).filter((b): b is RichPara => b.t === 'p');
  if (!range.length) return null;
  const kind = range[0].list;
  return kind && range.every((b) => b.list === kind) ? kind : null;
}

/** Moves paragraphs in or out a level (by = 1 or -1). */
export function indent(blocks: RichBlock[], by: 1 | -1, from = 0, to = blocks.length - 1): RichBlock[] {
  return blocks.map((b, i) => {
    if (i < from || i > to || b.t !== 'p') return b;
    const level = Math.max(0, Math.min(MAX_LEVEL, (b.level ?? 0) + by));
    return para(b.text, b.list, level, b.marks);
  });
}

// ---------- tables ----------

export type TableOp = 'rowAbove' | 'rowBelow' | 'colLeft' | 'colRight' | 'deleteRow' | 'deleteCol';

/** Adds or removes a row or column of a grid next to cell (row, col); new cells are `blank`. Null when the grid would be empty. */
function gridOp<T>(grid: T[][], op: TableOp, row: number, col: number, blank: T): { grid: T[][]; row: number; col: number } | null {
  const cols = grid[0]?.length ?? 0;
  const blankRow = () => Array.from({ length: cols }, () => blank);
  switch (op) {
    case 'rowAbove':
    case 'rowBelow': {
      if (grid.length >= MAX_TABLE_ROWS) return { grid, row, col };
      const at = op === 'rowAbove' ? row : row + 1;
      return { grid: [...grid.slice(0, at), blankRow(), ...grid.slice(at)], row: at, col };
    }
    case 'colLeft':
    case 'colRight': {
      if (cols >= MAX_TABLE_COLS) return { grid, row, col };
      const at = op === 'colLeft' ? col : col + 1;
      return { grid: grid.map((r) => [...r.slice(0, at), blank, ...r.slice(at)]), row, col: at };
    }
    case 'deleteRow': {
      if (grid.length <= 1) return null;
      const next = grid.filter((_, i) => i !== row);
      return { grid: next, row: Math.min(row, next.length - 1), col };
    }
    case 'deleteCol': {
      if (cols <= 1) return null;
      const next = grid.map((r) => r.filter((_, i) => i !== col));
      return { grid: next, row, col: Math.min(col, cols - 2) };
    }
  }
}

/** Adds or removes a row or column next to cell (row, col). Returns the new rows and the cell to focus, or null when the table would be empty. */
export function tableOp(rows: string[][], op: TableOp, row: number, col: number): { rows: string[][]; row: number; col: number } | null {
  const res = gridOp(rows, op, row, col, '');
  return res && { rows: res.grid, row: res.row, col: res.col };
}

/** A table's cell marks after the same op as its rows; undefined when no cell has any left. */
export function marksOp(marks: CellMarks | undefined, rows: string[][], op: TableOp, row: number, col: number): CellMarks | undefined {
  if (!marks) return undefined;
  const res = gridOp(fitMarks(marks, rows), op, row, col, null as Mark[] | null);
  return res ? tidyMarks(res.grid) : undefined;
}

/** A marks grid shaped like `rows` (rows or cells it lacks have none). */
export const fitMarks = (marks: CellMarks | undefined, rows: string[][]): CellMarks => rows.map((r, ri) => r.map((_, ci) => marks?.[ri]?.[ci] ?? null));

/** Undefined when no cell has marks, so tables without formatting store none. */
export const tidyMarks = (marks: CellMarks | undefined): CellMarks | undefined => (marks?.some((r) => r.some((c) => c?.length)) ? marks.map((r) => r.map((c) => (c?.length ? c : null))) : undefined);

/** A table's cells and marks after a row or column op, and the cell to focus. */
export function tableBlockOp<B extends { rows: string[][]; marks?: CellMarks }>(b: B, op: TableOp, row: number, col: number): { block: B; row: number; col: number } | null {
  const res = tableOp(b.rows, op, row, col);
  if (!res) return null;
  const marks = res.rows === b.rows ? b.marks : marksOp(b.marks, b.rows, op, row, col);
  const block = { ...b, rows: res.rows };
  if (marks) block.marks = marks;
  else delete block.marks;
  return { block, row: res.row, col: res.col };
}

/** Keeps a table shape's column widths and row heights in step after a row or column op: new ones get the average. */
export function resizeWeights(weights: number[], op: TableOp, at: number): number[] {
  const avg = weights.length ? weights.reduce((a, b) => a + b, 0) / weights.length : 1;
  switch (op) {
    case 'rowAbove':
    case 'colLeft':
      return [...weights.slice(0, at), avg, ...weights.slice(at)];
    case 'rowBelow':
    case 'colRight':
      return [...weights.slice(0, at + 1), avg, ...weights.slice(at + 1)];
    case 'deleteRow':
    case 'deleteCol':
      return weights.filter((_, i) => i !== at);
  }
}

const isRowOp = (op: TableOp) => op === 'rowAbove' || op === 'rowBelow' || op === 'deleteRow';

/** A row or column op on a table shape: cells, column widths and row heights together, the element keeping its scale. */
export function tableShapeOp(el: Pick<XElement, 'width' | 'height' | 'table'>, op: TableOp, row: number, col: number): { patch: Pick<XElement, 'table' | 'width' | 'height' | 'text'>; row: number; col: number } | null {
  const data = el.table;
  if (!data) return null;
  const res = tableBlockOp(data, op, row, col);
  if (!res || res.block.rows === data.rows) return null;
  const rowOp = isRowOp(op);
  const cols = rowOp ? data.cols : resizeWeights(data.cols, op, col);
  const heights = rowOp ? resizeWeights(data.heights, op, row) : data.heights;
  // a new row or column takes room of its own: the table grows by it (and shrinks by a removed one)
  const sum = (w: number[]) => w.reduce((a, b) => a + b, 0) || 1;
  const width = rowOp ? el.width : (el.width * sum(cols)) / sum(data.cols);
  const height = rowOp ? (el.height * sum(heights)) / sum(data.heights) : el.height;
  return { patch: { table: { ...res.block, cols, heights }, width, height, text: tableToPlain(res.block.rows) }, row: res.row, col: res.col };
}

/** A new table shape's data: rows × cols cells, even columns and rows, a header row. */
export function newTableData(rows = 3, cols = 3): TableData {
  const r = clampRows(rows);
  const c = clampCols(cols);
  return { rows: emptyRows(r, c), cols: Array.from({ length: c }, () => 1), heights: Array.from({ length: r }, () => 1), header: true };
}

/** Column positions: widths scaled so they add up to `total`. */
export function scaleWeights(weights: number[], total: number): number[] {
  const sum = weights.reduce((a, b) => a + b, 0) || 1;
  return weights.map((w) => (w / sum) * total);
}

/** Moves the border after column/row `i` by `delta` (in the element's units), keeping the total: the two neighbours share the change. */
export function dragBorder(weights: number[], total: number, i: number, delta: number, min: number): number[] {
  const sizes = scaleWeights(weights, total);
  if (i < 0 || i >= sizes.length - 1) return weights;
  const pair = sizes[i] + sizes[i + 1];
  const a = Math.max(min, Math.min(pair - min, sizes[i] + delta));
  sizes[i] = a;
  sizes[i + 1] = pair - a;
  return sizes.map((s) => Math.round((s / total) * 1e6) / 1e6);
}
