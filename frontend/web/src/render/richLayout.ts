import type { CellMarks, Mark, RichBlock, TableData, TextAlign, VAlign, XElement } from '../types';
import { expand, sliceMarks } from '../lib/marks';
import { LINE_HEIGHT } from '../lib/constants';
import { measureLine, wrapText } from '../lib/text';
import { headerCount, listMarkers, scaleWeights, vAligns } from '../lib/richText';

/**
 * Where the lines of a note's or text box's lists and tables go, in the content box's own
 * coordinates (0,0 is the top left). The canvas, exports and the editor all use it.
 */

type TextEl = Pick<XElement, 'fontSize' | 'fontFamily' | 'bold' | 'italic' | 'textAlign'>;

/** Sizes that follow the font size: list indents, the room for a marker, cell padding. */
export function richMetrics(fontSize: number) {
  return {
    lh: fontSize * LINE_HEIGHT,
    /** Each level indents this much. */
    indent: fontSize * 1.25,
    /** Room for the bullet or number before an item's text. */
    marker: fontSize * 1.5,
    /** Between a marker's end and the item's text. */
    fontGap: fontSize * 0.35,
    /** Inside a table cell. */
    pad: Math.max(3, fontSize * 0.35),
    /** Above and below a table. */
    gap: fontSize * 0.3,
    /** The narrowest a table column gets in a text box. */
    minCol: fontSize * 2.5,
  };
}

export interface LaidPara {
  kind: 'p';
  index: number;
  y: number;
  /** Left of the room the text takes (after indent and marker) and its width. */
  x: number;
  width: number;
  lines: string[];
  /** Each line's formatting, when the paragraph has any. */
  lineMarks?: LineMarks;
  align: TextAlign;
  /** The bullet or number, right-aligned to end just before the text. */
  marker: string;
  height: number;
}

export interface LaidTable {
  kind: 'table';
  index: number;
  x: number;
  y: number;
  colWidths: number[];
  rowHeights: number[];
  /** Each cell's wrapped lines. */
  cells: string[][][];
  /** Each cell's lines' formatting, when any cell has some. */
  cellMarks?: (LineMarks | undefined)[][];
  /** How many rows at the top are headers. */
  headers: number;
  /** Where each cell's text sits in its row. */
  valigns: VAlign[][];
  height: number;
}

/** The formatting of each wrapped line (marks start at the line's first character). */
export type LineMarks = (Mark[] | undefined)[];

export interface RichLayout {
  width: number;
  height: number;
  blocks: (LaidPara | LaidTable)[];
}

const lines = (text: string, el: TextEl, width: number | null, bold?: boolean) => {
  const variant = bold ? { ...el, bold: true } : el;
  const out = width === null ? text.split('\n') : wrapText(text, el.fontSize, el.fontFamily, Math.max(1, width), variant);
  return out.length ? out : [''];
};


/** Width of a formatted line: each run measured in its own weight and slant. */
export function measureMarked(text: string, marks: Mark[] | undefined, el: TextEl, bold?: boolean): number {
  if (!marks?.length) return measureLine(text, el.fontSize, el.fontFamily, bold ? { ...el, bold: true } : el);
  const chars = expand(marks, text.length);
  let w = 0;
  let start = 0;
  const variant = (i: number) => ({ bold: !!(el.bold || bold || chars[i]?.b), italic: !!(el.italic || chars[i]?.i) });
  for (let i = 1; i <= text.length; i++) {
    const a = variant(start);
    if (i < text.length) {
      const b = variant(i);
      if (a.bold === b.bold && a.italic === b.italic) continue;
    }
    w += measureLine(text.slice(start, i), el.fontSize, el.fontFamily, a);
    start = i;
  }
  return w;
}

/**
 * Wraps text that has formatting on parts of it, measuring each run in its own weight, the way
 * wrapText wraps plain text; and each line's share of the marks.
 */
export function wrapMarked(text: string, marks: Mark[] | undefined, el: TextEl, maxWidth: number | null, bold?: boolean): { lines: string[]; lineMarks?: LineMarks } {
  if (!marks?.length) return { lines: lines(text, el, maxWidth, bold) };
  const ranges: [number, number][] = [];
  const width = (a: number, b: number) => measureMarked(text.slice(a, b), sliceMarks(marks, text.length, a, b), el, bold);
  const trimEnd = (a: number, b: number) => {
    while (b > a && /\s/.test(text[b - 1])) b--;
    return b;
  };
  let seg = 0;
  for (const part of text.split('\n')) {
    const end = seg + part.length;
    if (maxWidth === null || maxWidth <= 0) ranges.push([seg, end]);
    else {
      let ls = seg;
      let le = seg;
      for (const tok of part.matchAll(/\S+|\s+/g)) {
        const ts = seg + tok.index!;
        const te = ts + tok[0].length;
        if (le > ls && width(ls, trimEnd(ls, te)) > maxWidth) {
          ranges.push([ls, trimEnd(ls, le)]);
          const space = /\s/.test(tok[0][0]);
          ls = space ? te : ts;
          le = te;
          // hard-break very long words
          while (le > ls + 1 && width(ls, le) > maxWidth) {
            let i = le;
            while (i > ls + 1 && width(ls, i) > maxWidth) i--;
            ranges.push([ls, i]);
            ls = i;
          }
        } else le = te;
      }
      ranges.push([ls, trimEnd(ls, le)]);
    }
    seg = end + 1;
  }
  return { lines: ranges.map(([a, b]) => text.slice(a, b)), lineMarks: ranges.map(([a, b]) => sliceMarks(marks, text.length, a, b)) };
}

const widestMarked = (w: { lines: string[]; lineMarks?: LineMarks }, el: TextEl, bold?: boolean) => Math.max(0, ...w.lines.map((l, i) => measureMarked(l, w.lineMarks?.[i], el, bold)));

/** Wrapped lines of every cell, and their marks when any cell has some. */
function wrapCells(rows: string[][], marks: CellMarks | undefined, el: TextEl, width: (col: number) => number | null, headers: number) {
  const wrapped = rows.map((r, ri) => r.map((c, ci) => wrapMarked(c, marks?.[ri]?.[ci] ?? undefined, el, width(ci), ri < headers)));
  return {
    cells: wrapped.map((r) => r.map((c) => c.lines)),
    cellMarks: wrapped.some((r) => r.some((c) => c.lineMarks)) ? wrapped.map((r) => r.map((c) => c.lineMarks)) : undefined,
  };
}

/**
 * Lays the blocks out in `maxWidth` (a note's inside, where long lines wrap), or at their
 * natural width when it is null (a text box, which grows to fit what's typed).
 */
export function layoutRich(blocks: RichBlock[], el: TextEl, maxWidth: number | null): RichLayout {
  const m = richMetrics(el.fontSize);
  const markers = listMarkers(blocks);
  const out: (LaidPara | LaidTable)[] = [];
  let y = 0;
  let natural = 0;
  blocks.forEach((b, index) => {
    if (b.t === 'p') {
      const x = (b.level ?? 0) * m.indent + (b.list ? m.marker : 0);
      const width = maxWidth === null ? 0 : Math.max(1, maxWidth - x);
      const w = wrapMarked(b.text, b.marks, el, maxWidth === null ? null : width);
      const height = w.lines.length * m.lh;
      out.push({ kind: 'p', index, y, x, width, lines: w.lines, ...(w.lineMarks ? { lineMarks: w.lineMarks } : {}), align: b.list ? 'left' : el.textAlign, marker: markers[index], height });
      natural = Math.max(natural, x + widestMarked(w, el));
      y += height;
      return;
    }
    const cols = b.rows[0]?.length ?? 0;
    const headers = headerCount(b);
    let colWidths: number[];
    if (maxWidth === null) {
      colWidths = Array.from({ length: cols }, (_, c) => Math.max(m.minCol, ...b.rows.map((r, ri) => widestMarked(wrapMarked(r[c] ?? '', b.marks?.[ri]?.[c] ?? undefined, el, null, ri < headers), el, ri < headers) + m.pad * 2)));
    } else colWidths = Array.from({ length: cols }, () => maxWidth / Math.max(1, cols));
    const { cells, cellMarks } = wrapCells(b.rows, b.marks, el, (ci) => (maxWidth === null ? null : colWidths[ci] - m.pad * 2), headers);
    const rowHeights = cells.map((r) => Math.max(1, ...r.map((c) => c.length)) * m.lh + m.pad * 2);
    const height = rowHeights.reduce((a, h) => a + h, 0) + m.gap * 2;
    out.push({ kind: 'table', index, x: 0, y: y + m.gap, colWidths, rowHeights, cells, ...(cellMarks ? { cellMarks } : {}), headers, valigns: vAligns(b), height });
    natural = Math.max(natural, colWidths.reduce((a, w) => a + w, 0));
    y += height;
  });
  const width = maxWidth ?? natural;
  // a text box's plain paragraphs align within its natural width
  if (maxWidth === null) for (const b of out) if (b.kind === 'p') b.width = Math.max(0, width - b.x);
  return { width, height: y, blocks: out };
}

// ---------- the table shape ----------

export interface TableShapeLayout {
  colWidths: number[];
  rowHeights: number[];
  cells: string[][][];
  cellMarks?: (LineMarks | undefined)[][];
  headers: number;
  valigns: VAlign[][];
  pad: number;
}

const FALLBACK: TableData = { rows: [['']], cols: [1], heights: [1] };

/** The table data when its parts fit together (a file can hold anything), else one empty cell. */
function usableTable(d: XElement['table']) {
  if (!d || !Array.isArray(d.rows) || !d.rows.length || !Array.isArray(d.cols) || !Array.isArray(d.heights)) return FALLBACK;
  const n = d.cols.length;
  if (d.heights.length !== d.rows.length || !d.rows.every((r) => Array.isArray(r) && r.length === n && r.every((c) => typeof c === 'string'))) return FALLBACK;
  return d;
}

/** A table shape's columns and rows scaled to its size, and each cell's wrapped lines. */
export function tableShapeLayout(el: XElement): TableShapeLayout {
  const data = usableTable(el.table);
  const m = richMetrics(el.fontSize);
  const colWidths = scaleWeights(data.cols, el.width);
  const rowHeights = scaleWeights(data.heights, el.height);
  const headers = headerCount(data);
  const { cells, cellMarks } = wrapCells(data.rows, data.marks, el, (ci) => Math.max(1, (colWidths[ci] ?? 0) - m.pad * 2), headers);
  return { colWidths, rowHeights, cells, ...(cellMarks ? { cellMarks } : {}), headers, valigns: vAligns(data), pad: m.pad };
}

/** Grows the rows of a table shape whose text no longer fits; other rows keep their height. */
export function fitTableShape(el: XElement): XElement {
  if (el.type !== 'table' || !el.table || usableTable(el.table) !== el.table) return el;
  const { rowHeights, cells, pad } = tableShapeLayout(el);
  const lh = el.fontSize * LINE_HEIGHT;
  const need = cells.map((r) => Math.max(1, ...r.map((c) => c.length)) * lh + pad * 2);
  if (rowHeights.every((h, i) => h >= need[i] - 0.5)) return el;
  const heights = rowHeights.map((h, i) => Math.round(Math.max(h, need[i]) * 100) / 100);
  return { ...el, height: heights.reduce((a, h) => a + h, 0), table: { ...el.table, heights } };
}
