import type { Mark, RichBlock, XElement } from '../types';
import { useStore } from '../store/store';
import { blocksOf, canHoldRich, fitMarks, headerCount, para, plainToBlocks, richPatch, tidyMarks } from '../lib/richText';
import { linkAt, rangeHas, rangeValue, setMark, type MarkFlag } from '../lib/marks';
import type { TextFlag } from '../lib/textFormat';
import { editingElement, setPendingFocus, useEditCaret, type Caret, type Focus } from './richEditing';
import { announce } from '../a11y/announce';
import { t } from '../i18n';

/**
 * Formatting on the selected part of the text being edited: bold, italic, underline and
 * strikethrough toggled, a colour or highlight set. With nothing selected these do nothing
 * (the caller formats the whole element instead).
 */

export const FLAG_MARK: Record<TextFlag, MarkFlag> = { bold: 'b', italic: 'i', underline: 'u', strikethrough: 's' };

/** Which paragraph or cell: a block (−1: a table shape's cells) and, in a table, a row and column. */
interface UnitId {
  block: number;
  row?: number;
  col?: number;
}
const sameUnit = (a: UnitId, b: UnitId) => a.block === b.block && a.row === b.row && a.col === b.col;

/** Each paragraph's and cell's marks replaced by fn's: the patch that stores them. */
function mapUnits(el: XElement, fn: (text: string, marks: Mark[] | undefined, id: UnitId) => Mark[] | undefined): Partial<XElement> | null {
  if (el.type === 'table') {
    const d = el.table;
    if (!d) return null;
    const grid = fitMarks(d.marks, d.rows).map((row, r) => row.map((m, c) => fn(d.rows[r][c], m ?? undefined, { block: -1, row: r, col: c }) ?? null));
    const marks = tidyMarks(grid);
    const table = { ...d };
    if (marks) table.marks = marks;
    else delete table.marks;
    return { table };
  }
  if (!canHoldRich(el)) return null;
  const blocks: RichBlock[] = blocksOf(el).map((b, i) => {
    if (b.t === 'p') return para(b.text, b.list, b.level ?? 0, fn(b.text, b.marks, { block: i }));
    const grid = fitMarks(b.marks, b.rows).map((row, r) => row.map((m, c) => fn(b.rows[r][c], m ?? undefined, { block: i, row: r, col: c }) ?? null));
    const marks = tidyMarks(grid);
    const next = { ...b };
    if (marks) next.marks = marks;
    else delete next.marks;
    return next;
  });
  return richPatch(blocks);
}

/** The text and marks of one paragraph or cell. */
function unitOf(el: XElement, id: UnitId): { text: string; marks: Mark[] | undefined; header: boolean } | null {
  if (el.type === 'table') {
    const d = el.table;
    const text = d?.rows[id.row ?? -1]?.[id.col ?? -1];
    return text === undefined || !d ? null : { text, marks: d.marks?.[id.row!]?.[id.col!] ?? undefined, header: id.row! < headerCount(d) };
  }
  const b = blocksOf(el)[id.block];
  if (!b) return null;
  if (b.t === 'p') return id.row === undefined ? { text: b.text, marks: b.marks, header: false } : null;
  const text = b.rows[id.row ?? -1]?.[id.col ?? -1];
  return text === undefined ? null : { text, marks: b.marks?.[id.row!]?.[id.col!] ?? undefined, header: id.row! < headerCount(b) };
}

/** A selected part of one paragraph or cell. */
interface Span {
  id: UnitId;
  start: number;
  end: number;
}

/**
 * The element being edited and the selected text in it: a part of one paragraph or cell, or
 * (a selection across paragraphs) a part of each, with whole tables in between.
 */
function selection(): { el: XElement; spans: Span[]; caret: Caret } | null {
  const el = editingElement();
  const caret = useEditCaret.getState().caret;
  if (!el || !caret || caret.end === undefined) return null;
  if (el.type !== 'table' && !canHoldRich(el)) return null;
  if (caret.endBlock === undefined || caret.endBlock === caret.block || caret.row !== undefined) {
    if (caret.end <= caret.offset) return null;
    return { el, spans: [{ id: { block: caret.block, row: caret.row, col: caret.col }, start: caret.offset, end: caret.end }], caret };
  }
  const spans: Span[] = [];
  const blocks = blocksOf(el);
  for (let i = caret.block; i <= caret.endBlock; i++) {
    const b = blocks[i];
    if (!b) continue;
    if (b.t === 'p') {
      const start = i === caret.block ? caret.offset : 0;
      const end = i === caret.endBlock ? caret.end : b.text.length;
      if (end > start) spans.push({ id: { block: i }, start, end });
      continue;
    }
    // a table is selected whole, unless the selection only starts after it or ends before it
    if ((i === caret.block && caret.offset > 0) || (i === caret.endBlock && caret.end === 0)) continue;
    b.rows.forEach((row, r) => row.forEach((text, c) => text && spans.push({ id: { block: i, row: r, col: c }, start: 0, end: text.length })));
  }
  return spans.length ? { el, spans, caret } : null;
}

const spanOf = (spans: Span[], id: UnitId) => spans.find((sp) => sameUnit(sp.id, id));

/** Where the selection goes back to once the change is drawn. */
function refocusOn(el: XElement, c: Caret): Focus {
  if (el.type === 'table') return { kind: 'shape', row: c.row ?? 0, col: c.col ?? 0, offset: c.offset, end: c.end };
  if (c.row !== undefined) return { kind: 'cell', block: c.block, row: c.row, col: c.col ?? 0, offset: c.offset, end: c.end };
  return { kind: 'para', block: c.block, offset: c.offset, end: c.end, ...(c.endBlock !== undefined ? { endBlock: c.endBlock } : {}) };
}

function store(el: XElement, patch: Partial<XElement> | null, c: Caret) {
  if (!patch) return false;
  const s = useStore.getState();
  s.record();
  setPendingFocus(refocusOn(el, c));
  s.updateElements([el.id], patch);
  return true;
}

/** Whether every selected character has the flag (from its own marks, or the whole element's). */
export function selectionHas(flag: TextFlag): boolean | null {
  const sel = selection();
  if (!sel) return null;
  return sel.spans.every((sp) => {
    const u = unitOf(sel.el, sp.id);
    return !u || rangeHas(u.marks, u.text.length, sp.start, sp.end, FLAG_MARK[flag], !!sel.el[flag] || (flag === 'bold' && u.header));
  });
}

/** Toggles a flag on the selected text. False when nothing is selected. */
export function formatSelection(flag: TextFlag): boolean {
  const sel = selection();
  if (!sel) return false;
  const { el, spans } = sel;
  const k = FLAG_MARK[flag];
  const base = !!el[flag];
  const has = selectionHas(flag) ?? false;
  let patch: Partial<XElement> | null;
  if (has && base) {
    // the whole element has it: every other character keeps it as its own, the selection loses it
    patch = mapUnits(el, (text, marks, uid) => {
      const all = setMark(marks, text.length, 0, text.length, k, true);
      const sp = spanOf(spans, uid);
      return sp ? setMark(all, text.length, sp.start, sp.end, k, undefined) : all;
    });
    if (patch) patch[flag] = undefined;
  } else
    patch = mapUnits(el, (text, marks, uid) => {
      const sp = spanOf(spans, uid);
      return sp ? setMark(marks, text.length, sp.start, sp.end, k, has ? undefined : true) : marks;
    });
  const ok = store(el, patch, sel.caret);
  if (ok) announce(t(has ? 'marks.off' : 'marks.on', { format: t(`marks.${k}`) }));
  return ok;
}

/** The selection's colour or highlight, when all of it has the same one. */
export function selectionValue(key: 'color' | 'hl' | 'href'): string | undefined | null {
  const sel = selection();
  if (!sel) return null;
  const values = sel.spans.map((sp) => {
    const u = unitOf(sel.el, sp.id);
    return u ? rangeValue(u.marks, u.text.length, sp.start, sp.end, key) : undefined;
  });
  return values.every((v) => v === values[0]) ? values[0] : undefined;
}

/** Sets (or, with undefined, clears) the selected text's colour or highlight. False when nothing is selected. */
export function setSelectionValue(key: 'color' | 'hl' | 'href', value: string | undefined): boolean {
  const sel = selection();
  if (!sel) return false;
  const { el, spans } = sel;
  return store(
    el,
    mapUnits(el, (text, marks, uid) => {
      const sp = spanOf(spans, uid);
      return sp ? setMark(marks, text.length, sp.start, sp.end, key, value) : marks;
    }),
    sel.caret,
  );
}


/**
 * Formatting on the selected part of plain text (a note or text box without lists or tables yet):
 * it becomes paragraphs, a line each, and the selected part of each line gets the format.
 */
export function formatPlainRange(el: XElement, start: number, end: number, change: FormatChange): boolean {
  if (!canHoldRich(el) || end <= start) return false;
  const blocks = plainToBlocks(el.text);
  // which lines the selection covers, and where in them
  const spans: { block: number; from: number; to: number }[] = [];
  let at = 0;
  blocks.forEach((b, i) => {
    const len = (b as { text: string }).text.length;
    const from = Math.max(start, at) - at;
    const to = Math.min(end, at + len) - at;
    if (to > from) spans.push({ block: i, from, to });
    at += len + 1;
  });
  if (!spans.length) return false;
  let patch: Partial<XElement>;
  if ('flag' in change) {
    const k = FLAG_MARK[change.flag];
    const base = !!el[change.flag];
    const has = spans.every((sp) => rangeHas(undefined, (blocks[sp.block] as { text: string }).text.length, sp.from, sp.to, k, base));
    const marked = blocks.map((b, i) => {
      if (b.t !== 'p') return b;
      let m: Mark[] | undefined = has && base ? setMark(undefined, b.text.length, 0, b.text.length, k, true) : undefined;
      const sp = spans.find((x) => x.block === i);
      if (sp) m = setMark(m, b.text.length, sp.from, sp.to, k, has ? undefined : true);
      return para(b.text, undefined, 0, m);
    });
    patch = richPatch(marked);
    if (has && base) patch[change.flag] = undefined;
    announce(t(has ? 'marks.off' : 'marks.on', { format: t(`marks.${k}`) }));
  } else {
    patch = richPatch(
      blocks.map((b, i) => {
        const sp = spans.find((x) => x.block === i);
        return b.t === 'p' && sp ? para(b.text, undefined, 0, setMark(undefined, b.text.length, sp.from, sp.to, change.key, change.value)) : b;
      }),
    );
  }
  const last = spans[spans.length - 1];
  const s = useStore.getState();
  s.record();
  setPendingFocus(patch.rich ? { kind: 'para', block: last.block, offset: spans.length > 1 ? 0 : last.from, end: last.to } : { kind: 'plain', offset: start, end });
  s.updateElements([el.id], patch);
  return true;
}

// ---------- the plain text editor's selection ----------

let plain: { id: string; start: number; end: number } | null = null;
/** The plain text editor's selection, so the edit bar can format it. */
export const setPlainSel = (sel: { id: string; start: number; end: number } | null) => {
  plain = sel;
};

export type FormatChange = { flag: TextFlag } | { key: 'color' | 'hl' | 'href'; value: string | undefined };

/** Formats the selected text being edited, plain or not. False when nothing is selected. */
export function formatSelected(change: FormatChange): boolean {
  const el = editingElement();
  if (el && plain?.id === el.id) {
    // all of plain text selected (as when editing starts) is the whole element: nothing for marks to do
    // (a link is always the text's own: there's no link on the whole text as text)
    const part = plain.end > plain.start && (plain.start > 0 || plain.end < el.text.length || ('key' in change && change.key === 'href'));
    return part && formatPlainRange(el, plain.start, plain.end, change);
  }
  return 'flag' in change ? formatSelection(change.flag) : setSelectionValue(change.key, change.value);
}

// ---------- links ----------

const LINK_EVENT = 'edit-bar-link';
/** Opens the edit bar's link field (⌘K in the text). */
export const askForLink = () => window.dispatchEvent(new Event(LINK_EVENT));
/** The edit bar listens for askForLink. */
export function onAskForLink(fn: () => void) {
  window.addEventListener(LINK_EVENT, fn);
  return () => window.removeEventListener(LINK_EVENT, fn);
}

/**
 * What a link would go on: the selected text, or with nothing selected the link the caret is in.
 * `href` is the link it has already (all of it the same one), `can` whether there's text to link.
 */
export function linkTarget(): { can: boolean; href?: string } {
  const el = editingElement();
  if (el && plain?.id === el.id) return { can: plain.end > plain.start };
  const sel = selection();
  if (sel) return { can: true, href: selectionValue('href') ?? undefined };
  const c = useEditCaret.getState().caret;
  if (!el || !c) return { can: false };
  const u = unitOf(el, { block: c.block, row: c.row, col: c.col });
  const link = u ? linkAt(u.marks, c.offset) : null;
  return link ? { can: true, href: link.href } : { can: false };
}

/** Links (or, with undefined, unlinks) the selected text, or the link the caret is in. False when there's nothing to link. */
export function setLink(href: string | undefined): boolean {
  const el = editingElement();
  let ok = false;
  if (el && plain?.id === el.id) ok = formatSelected({ key: 'href', value: href });
  else if (selection()) ok = setSelectionValue('href', href);
  else {
    const c = useEditCaret.getState().caret;
    const id = c && { block: c.block, row: c.row, col: c.col };
    const u = el && id ? unitOf(el, id) : null;
    const link = u && c ? linkAt(u.marks, c.offset) : null;
    if (el && id && c && link)
      ok = store(el, mapUnits(el, (text, marks, uid) => (sameUnit(uid, id) ? setMark(marks, text.length, link.from, link.to, 'href', href) : marks)), c);
  }
  if (ok) announce(t(href ? 'marks.linked' : 'marks.unlinked'));
  return ok;
}
