import { create } from 'zustand';
import type { ListKind, RichBlock, RichPara, XElement } from '../types';
import { useStore } from '../store/store';
import { blocksOf, canHoldRich, indent, listOf, para, richPatch, table, tableBlockOp, tableShapeOp, toggleList, type TableOp } from '../lib/richText';
import { announce } from '../a11y/announce';
import { t } from '../i18n';
import { LINE_HEIGHT } from '../lib/constants';
import { BASELINE } from '../render/textLayout';

/**
 * What the text being edited is doing: where the caret is, and the edits the edit bar, the
 * keyboard and the command palette make to lists and tables while a note is open for typing.
 */

/** Where the caret is: a paragraph (a line of plain text), a cell of a table in a note, or a cell of a table shape. */
export interface Caret {
  /** The block (or the plain text's line); -1 in a table shape. */
  block: number;
  offset: number;
  /** The selection's end, when text is selected (offset is its start). */
  end?: number;
  row?: number;
  col?: number;
}

export const useEditCaret = create<{ caret: Caret | null }>(() => ({ caret: null }));
export const setCaret = (caret: Caret | null) => {
  const cur = useEditCaret.getState().caret;
  if (cur && caret && cur.block === caret.block && cur.offset === caret.offset && cur.end === caret.end && cur.row === caret.row && cur.col === caret.col) return;
  useEditCaret.setState({ caret });
};

/** Where the editor puts the caret after its next render. */
export type Focus =
  | { kind: 'para'; block: number; offset: number; end?: number }
  | { kind: 'cell'; block: number; row: number; col: number; offset?: number; end?: number; select?: boolean }
  | { kind: 'plain'; offset: number; end?: number }
  | { kind: 'shape'; row: number; col: number; offset?: number; end?: number; select?: boolean };

let pending: Focus | null = null;
export const setPendingFocus = (f: Focus | null) => {
  pending = f;
};
export const hasPendingFocus = () => pending !== null;
export const takePendingFocus = () => {
  const f = pending;
  pending = null;
  return f;
};

export function editingElement(): XElement | null {
  const s = useStore.getState();
  return s.elements.find((e) => e.id === s.editingId) ?? null;
}

/** Stores new blocks on the element being edited, and where the caret goes next (as plain text if nothing needs blocks any more). */
export function commitBlocks(el: XElement, blocks: RichBlock[], focus: Extract<Focus, { kind: 'para' } | { kind: 'cell' }>) {
  const patch = richPatch(blocks);
  if (!patch.rich && focus.kind === 'para') {
    let offset = focus.offset;
    for (let i = 0; i < focus.block; i++) offset += (blocks[i] as RichPara).text.length + 1;
    setPendingFocus({ kind: 'plain', offset });
  } else setPendingFocus(focus);
  useStore.getState().updateElements([el.id], patch);
}

/** The element's blocks and where the caret is in them (plain text: the line it's on). */
function current(): { el: XElement; blocks: RichBlock[]; caret: Caret } | null {
  const el = editingElement();
  if (!el || !canHoldRich(el)) return null;
  const blocks = blocksOf(el);
  const caret = useEditCaret.getState().caret ?? { block: blocks.length - 1, offset: 0 };
  return { el, blocks, caret: { ...caret, block: Math.max(0, Math.min(blocks.length - 1, caret.block)) } };
}

const caretFocus = (c: Caret): Extract<Focus, { kind: 'para' } | { kind: 'cell' }> =>
  c.row !== undefined ? { kind: 'cell', block: c.block, row: c.row, col: c.col ?? 0, offset: c.offset } : { kind: 'para', block: c.block, offset: c.offset };

/** Bulleted or numbered list on or off for the paragraph the caret is in. */
export function editToggleList(kind: ListKind): boolean {
  const cur = current();
  if (!cur || cur.caret.row !== undefined) return false;
  const { el, blocks, caret } = cur;
  const next = toggleList(blocks, kind, caret.block, caret.block);
  const on = listOf(next, caret.block, caret.block) === kind;
  commitBlocks(el, next, caretFocus(caret));
  announce(t(on ? (kind === 'bullet' ? 'rich.bulletOn' : 'rich.numberedOn') : 'rich.listOff'));
  return true;
}

/** Indents (1) or outdents (-1) the paragraph the caret is in. */
export function editIndent(by: 1 | -1): boolean {
  const cur = current();
  if (!cur || cur.caret.row !== undefined) return false;
  commitBlocks(cur.el, indent(cur.blocks, by, cur.caret.block, cur.caret.block), caretFocus(cur.caret));
  return true;
}

/** Puts a rows × cols table after the paragraph the caret is in, and the caret in its first cell. */
export function editInsertTable(rows: number, cols: number): boolean {
  const cur = current();
  if (!cur) return false;
  const { el, blocks, caret } = cur;
  const at = caret.block + 1;
  const next = [...blocks.slice(0, at), table(rows, cols), ...blocks.slice(at)];
  // an empty paragraph the table was typed into gives way to it
  const here = blocks[caret.block];
  const replace = here?.t === 'p' && !here.text && !here.list && blocks.length > 1;
  const final = replace ? next.filter((_, i) => i !== caret.block) : next;
  commitBlocks(el, final, { kind: 'cell', block: replace ? caret.block : at, row: 0, col: 0 });
  announce(t('rich.tableInserted', { rows, cols }));
  return true;
}

/** A row or column added or removed next to the cell the caret is in: in a note's table or a table shape. */
export function editTableOp(op: TableOp): boolean {
  const el = editingElement();
  const caret = useEditCaret.getState().caret;
  if (!el || !caret || caret.row === undefined) return false;
  const row = caret.row;
  const col = caret.col ?? 0;
  if (el.type === 'table') {
    const res = tableShapeOp(el, op, row, col);
    if (!res) return false;
    setPendingFocus({ kind: 'shape', row: res.row, col: res.col, offset: 0 });
    useStore.getState().updateElements([el.id], res.patch);
    announce(t(OP_ANNOUNCE[op]));
    return true;
  }
  const blocks = blocksOf(el);
  const b = blocks[caret.block];
  if (b?.t !== 'table') return false;
  const res = tableBlockOp(b, op, row, col);
  if (!res) return editDeleteTable();
  const next = blocks.map((x, i) => (i === caret.block ? res.block : x));
  commitBlocks(el, next, { kind: 'cell', block: caret.block, row: res.row, col: res.col, offset: 0 });
  announce(t(OP_ANNOUNCE[op]));
  return true;
}

const OP_ANNOUNCE = {
  rowAbove: 'rich.rowAdded',
  rowBelow: 'rich.rowAdded',
  colLeft: 'rich.colAdded',
  colRight: 'rich.colAdded',
  deleteRow: 'rich.rowDeleted',
  deleteCol: 'rich.colDeleted',
} as const;

/** The header row on or off for the table the caret is in. */
export function editToggleHeader(): boolean {
  const el = editingElement();
  const caret = useEditCaret.getState().caret;
  if (!el) return false;
  if (el.type === 'table' && el.table) {
    setPendingFocus(caret?.row !== undefined ? { kind: 'shape', row: caret.row, col: caret.col ?? 0, offset: caret.offset } : null);
    useStore.getState().updateElements([el.id], { table: { ...el.table, header: !el.table.header || undefined } });
    return true;
  }
  if (!caret || caret.row === undefined) return false;
  const blocks = blocksOf(el);
  const b = blocks[caret.block];
  if (b?.t !== 'table') return false;
  const next = blocks.map((x, i) => (i === caret.block ? { ...b, header: !b.header || undefined } : x));
  commitBlocks(el, next, caretFocus(caret));
  return true;
}

/** Removes the table the caret is in from the note; the caret goes to the paragraph before it (or a new one). */
export function editDeleteTable(): boolean {
  const el = editingElement();
  const caret = useEditCaret.getState().caret;
  if (!el || el.type === 'table' || !caret || caret.row === undefined) return false;
  const blocks = blocksOf(el).filter((_, i) => i !== caret.block);
  if (!blocks.length) blocks.push(para());
  const at = Math.max(0, caret.block - 1);
  const prev = blocks[at];
  if (prev.t !== 'p') blocks.splice(at + 1, 0, para());
  const target = prev.t === 'p' ? at : at + 1;
  commitBlocks(el, blocks, { kind: 'para', block: target, offset: (blocks[target] as RichPara).text.length });
  announce(t('rich.tableDeleted'));
  return true;
}

const metricsCache = new Map<string, { ascent: number; descent: number }>();

/** Ascent and descent of a font as fractions of its size, as the browser lays out a line of text. */
export function fontMetrics(family: string, weight: number) {
  const key = `${weight} ${family}`;
  const cached = metricsCache.get(key);
  if (cached) return cached;
  let m = { ascent: 0.8, descent: 0.2 };
  try {
    const ctx = document.createElement('canvas').getContext('2d');
    if (ctx) {
      ctx.font = `${weight} 100px ${family}`;
      const t = ctx.measureText('Hg');
      if (t.fontBoundingBoxAscent) m = { ascent: t.fontBoundingBoxAscent / 100, descent: t.fontBoundingBoxDescent / 100 };
    }
  } catch {
    /* no canvas (tests): keep the typical values */
  }
  // web fonts may still be loading; only remember metrics from a loaded font
  if (typeof document === 'undefined' || !document.fonts || document.fonts.status === 'loaded') metricsCache.set(key, m);
  return m;
}

/**
 * A textarea puts its first baseline at half-leading + ascent below the top; the canvas puts it at
 * BASELINE × font size. The difference, in font sizes, moves an editor so its glyphs land on the canvas's.
 */
export function baselineShift(family: string, weight: number) {
  const { ascent, descent } = fontMetrics(family, weight);
  return BASELINE - ((LINE_HEIGHT - ascent - descent) / 2 + ascent);
}

/** Stops editing `id` (if it still is), dropping a text box left empty. */
export function finishEditing(id: string) {
  const s = useStore.getState();
  if (s.editingId !== id) return;
  const cur = s.elements.find((e) => e.id === id);
  s.set({ editingId: null });
  setCaret(null);
  if (cur && cur.type === 'text' && !cur.text.trim()) s.setElements(s.elements.filter((e) => e.id !== cur.id));
}

