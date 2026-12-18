import type { CellMarks, CellVAligns, ListKind, Mark, RichBlock, RichPara, RichTable, TableData, TableLook, VAlign, XElement } from '../types';
import { concatMarks, sliceMarks } from './marks';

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

/** A table's cells, marks, alignments and header rows after a row or column op, and the cell to focus. */
export function tableBlockOp<B extends { rows: string[][]; marks?: CellMarks } & TableLook>(b: B, op: TableOp, row: number, col: number): { block: B; row: number; col: number } | null {
  const res = tableOp(b.rows, op, row, col);
  if (!res) return null;
  if (res.rows === b.rows) return { block: b, row: res.row, col: res.col };
  const marks = marksOp(b.marks, b.rows, op, row, col);
  let block = { ...b, rows: res.rows };
  if (marks) block.marks = marks;
  else delete block.marks;
  const aligns = b.cellValign ? gridOp(fitGrid(b.cellValign, b.rows), op, row, col, null as VAlign | null) : null;
  const tidy = aligns ? tidyAligns(aligns.grid) : undefined;
  if (tidy) block.cellValign = tidy;
  else delete block.cellValign;
  // a row added or removed among the header rows makes them one more or one fewer
  const heads = headerCount(b);
  const at = op === 'rowAbove' ? row : op === 'rowBelow' ? row + 1 : -1;
  if (heads && ((at >= 0 && at < heads) || (op === 'deleteRow' && row < heads))) block = withHeaderRows(block, heads + (op === 'deleteRow' ? -1 : 1));
  return { block, row: res.row, col: res.col };
}

// ---------- header rows and vertical alignment ----------

/** The most header rows a table can have. */
export const MAX_HEADER_ROWS = 5;

/** How many rows at the top of a table are headers. */
export function headerCount(t: TableLook & { rows: unknown[] }): number {
  if (!t.header) return 0;
  const n = Number.isInteger(t.headerRows) ? (t.headerRows as number) : 1;
  return Math.max(1, Math.min(n, MAX_HEADER_ROWS, t.rows.length));
}

/** The table with `n` header rows (0: none). */
export function withHeaderRows<T extends TableLook & { rows: unknown[] }>(t: T, n: number): T {
  const count = Math.max(0, Math.min(Math.round(n) || 0, MAX_HEADER_ROWS, t.rows.length));
  const next = { ...t };
  if (count) next.header = true;
  else delete next.header;
  if (count > 1) next.headerRows = count;
  else delete next.headerRows;
  return next;
}

/** Where a cell's text sits: its own alignment, else the table's. */
export const cellVAlign = (t: TableLook, r: number, c: number): VAlign => t.cellValign?.[r]?.[c] ?? t.valign ?? 'top';

/** Every cell's vertical alignment, row by row. */
export const vAligns = (t: TableLook & { rows: string[][] }): VAlign[][] => t.rows.map((row, r) => row.map((_, c) => cellVAlign(t, r, c)));

/** A grid shaped like `rows` (rows or cells it lacks are null). */
const fitGrid = <T>(grid: (T | null)[][] | undefined, rows: string[][]): (T | null)[][] => rows.map((r, ri) => r.map((_, ci) => grid?.[ri]?.[ci] ?? null));

/** Undefined when no cell has an alignment of its own. */
const tidyAligns = (grid: CellVAligns | undefined): CellVAligns | undefined => (grid?.some((r) => r.some((c) => c)) ? grid : undefined);

/**
 * The table with its text aligned `v`: in one cell, or (cell omitted) in all of them, which
 * also drops the cells' own alignments.
 */
export function withVAlign<T extends TableLook & { rows: string[][] }>(t: T, v: VAlign, cell?: { row: number; col: number }): T {
  const next = { ...t };
  if (!cell) {
    if (v === 'top') delete next.valign;
    else next.valign = v;
    delete next.cellValign;
    return next;
  }
  const own = v === (t.valign ?? 'top') ? null : v;
  const grid = fitGrid(t.cellValign, t.rows).map((row, r) => row.map((x, c) => (r === cell.row && c === cell.col ? own : x)));
  const tidy = tidyAligns(grid);
  if (tidy) next.cellValign = tidy;
  else delete next.cellValign;
  return next;
}

/** How far down a cell's text starts: the room it leaves, shared out by its alignment. */
export const vOffset = (v: VAlign, room: number) => (room <= 0 ? 0 : v === 'middle' ? room / 2 : v === 'bottom' ? room : 0);

// ---------- editing across paragraphs ----------

/**
 * A place in a note's blocks: a character in a paragraph, or before (0) or after (1) a table.
 */
export interface BlockPoint {
  block: number;
  offset: number;
}

const pointBefore = (a: BlockPoint, b: BlockPoint) => a.block < b.block || (a.block === b.block && a.offset <= b.offset);
/** The two points in order. */
export const ordered = (a: BlockPoint, b: BlockPoint): [BlockPoint, BlockPoint] => (pointBefore(a, b) ? [a, b] : [b, a]);

/**
 * The blocks with the text from `a` to `b` taken out, and where the caret goes. The paragraphs at
 * either end join into one (the first one's list and level), tables wholly inside go, and a table
 * at an end goes when the range covers it.
 */
export function deleteRange(blocks: RichBlock[], a: BlockPoint, b: BlockPoint): { blocks: RichBlock[]; at: BlockPoint } {
  const [s, e] = ordered(a, b);
  const head = blocks[s.block];
  const tail = blocks[e.block];
  if (!head || !tail) return { blocks, at: s };
  const keep: RichBlock[] = [];
  let at: BlockPoint;
  if (s.block === e.block && head.t === 'p') {
    const len = head.text.length;
    keep.push(para(head.text.slice(0, s.offset) + head.text.slice(e.offset), head.list, head.level ?? 0, concatMarks(sliceMarks(head.marks, len, 0, s.offset), s.offset, sliceMarks(head.marks, len, e.offset, len), len - e.offset)));
    at = { block: s.block, offset: s.offset };
  } else {
    // what's left of the first block, then of the last
    const before = head.t === 'p' ? para(head.text.slice(0, s.offset), head.list, head.level ?? 0, sliceMarks(head.marks, head.text.length, 0, s.offset)) : s.offset > 0 ? head : null;
    const after = tail.t === 'p' ? { text: tail.text.slice(e.offset), marks: sliceMarks(tail.marks, tail.text.length, e.offset, tail.text.length) } : null;
    const tableAfter = tail.t === 'table' && e.offset < 1 ? tail : null;
    if (before?.t === 'p') {
      const text = before.text + (after?.text ?? '');
      keep.push(para(text, before.list, before.level ?? 0, concatMarks(before.marks, before.text.length, after?.marks, after?.text.length ?? 0)));
      at = { block: s.block, offset: before.text.length };
    } else {
      if (before) keep.push(before);
      if (after) keep.push(para(after.text, tail.t === 'p' ? tail.list : undefined, tail.t === 'p' ? (tail.level ?? 0) : 0, after.marks));
      at = { block: s.block + (before ? 1 : 0), offset: 0 };
    }
    if (tableAfter) keep.push(tableAfter);
  }
  const next = [...blocks.slice(0, s.block), ...keep, ...blocks.slice(e.block + 1)];
  if (!next.length) return { blocks: [para()], at: { block: 0, offset: 0 } };
  // the caret needs a paragraph to stand in
  if (next[at.block]?.t !== 'p') {
    next.splice(at.block, 0, para());
    at = { block: at.block, offset: 0 };
  }
  return { blocks: next, at };
}

/**
 * The blocks with `text` typed (or pasted) at a point in a paragraph: each line after the first
 * starts a paragraph of its own, in the same list and level (`split` false keeps them as line
 * breaks in the one paragraph). Next to a table, it goes in a new paragraph there. Returns where
 * the caret goes.
 */
export function insertText(blocks: RichBlock[], at: BlockPoint, text: string, marks?: Mark[], split = true): { blocks: RichBlock[]; at: BlockPoint } {
  if (blocks[at.block]?.t === 'table') {
    const i = at.block + (at.offset > 0 ? 1 : 0);
    blocks = [...blocks.slice(0, i), para(), ...blocks.slice(i)];
    at = { block: i, offset: 0 };
  }
  const b = blocks[at.block];
  if (!b || b.t !== 'p') return { blocks, at };
  const len = b.text.length;
  const lines = split ? text.split('\n') : [text];
  const headMarks = sliceMarks(b.marks, len, 0, at.offset);
  const tailMarks = sliceMarks(b.marks, len, at.offset, len);
  const head = b.text.slice(0, at.offset);
  const tail = b.text.slice(at.offset);
  // the typed text carries the formatting where it lands (as typing does), unless it brings its own
  const typed = (line: string, from: number) => marks ?? (from === 0 ? spread(b.marks, len, at.offset, line.length) : undefined);
  if (lines.length === 1) {
    const mid = typed(text, 0);
    const m = concatMarks(concatMarks(headMarks, head.length, mid, text.length), head.length + text.length, tailMarks, tail.length);
    return { blocks: blocks.map((x, i) => (i === at.block ? para(head + text + tail, b.list, b.level ?? 0, m) : x)), at: { block: at.block, offset: at.offset + text.length } };
  }
  const first = lines[0];
  const last = lines[lines.length - 1];
  const out: RichPara[] = [para(head + first, b.list, b.level ?? 0, concatMarks(headMarks, head.length, typed(first, 0), first.length))];
  for (const line of lines.slice(1, -1)) out.push(para(line, b.list, b.level ?? 0));
  out.push(para(last + tail, b.list, b.level ?? 0, concatMarks(undefined, last.length, tailMarks, tail.length)));
  return { blocks: [...blocks.slice(0, at.block), ...out, ...blocks.slice(at.block + 1)], at: { block: at.block + out.length - 1, offset: last.length } };
}

/** The marks the character before `at` has, spread over `n` new characters typed there. */
function spread(marks: Mark[] | undefined, len: number, at: number, n: number): Mark[] | undefined {
  if (!marks?.length || at === 0 || !n) return undefined;
  const one = sliceMarks(marks, len, at - 1, at);
  return one?.map((m) => ({ ...m, from: 0, to: n }));
}

/** The paragraph with a line break: the part after `at` becomes a new paragraph in the same list. */
export function splitAt(blocks: RichBlock[], at: BlockPoint): { blocks: RichBlock[]; at: BlockPoint } {
  const b = blocks[at.block];
  if (!b || b.t !== 'p') return { blocks, at };
  const len = b.text.length;
  const before = para(b.text.slice(0, at.offset), b.list, b.level ?? 0, sliceMarks(b.marks, len, 0, at.offset));
  const after = para(b.text.slice(at.offset), b.list, b.level ?? 0, sliceMarks(b.marks, len, at.offset, len));
  return { blocks: [...blocks.slice(0, at.block), before, after, ...blocks.slice(at.block + 1)], at: { block: at.block + 1, offset: 0 } };
}

/** The selected text as plain text: a line a paragraph, a table's cells as in `text`. */
export function rangeText(blocks: RichBlock[], a: BlockPoint, b: BlockPoint): string {
  const [s, e] = ordered(a, b);
  const parts: string[] = [];
  for (let i = s.block; i <= e.block; i++) {
    const x = blocks[i];
    if (!x) continue;
    if (x.t === 'p') parts.push(x.text.slice(i === s.block ? s.offset : 0, i === e.block ? e.offset : x.text.length));
    else if ((i !== s.block || s.offset === 0) && (i !== e.block || e.offset > 0)) parts.push(tableToPlain(x.rows));
  }
  return parts.join('\n');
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
