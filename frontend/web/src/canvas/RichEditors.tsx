import { useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import {
  BetweenHorizontalEnd,
  BetweenHorizontalStart,
  BetweenVerticalEnd,
  BetweenVerticalStart,
  Bold,
  Columns3,
  Grid2x2X,
  Highlighter,
  Italic,
  Link2,
  ExternalLink,
  Unlink,
  Strikethrough,
  Type,
  Underline,
  IndentDecrease,
  IndentIncrease,
  List,
  ListOrdered,
  PanelTop,
  Rows3,
  Table as TableIcon,
} from 'lucide-react';
import { useStore, worldToScreen } from '../store/store';
import { FONT_STACKS, LINE_HEIGHT } from '../lib/constants';
import type { CellMarks, Mark, MarkStyle, RichBlock, RichPara, RichTable, XElement } from '../types';
import { formatKey, isLinkKey, listKey, textColorOf, textDecorationOf } from '../lib/textFormat';
import { setTextColor, toggleTextFlag } from '../lib/textActions';
import { activeRich, blocksOf, fitMarks, markdownList, MAX_TABLE_COLS, MAX_TABLE_ROWS, para, richPatch, tableToPlain, tidyMarks, type TableOp } from '../lib/richText';
import { cleanHref, concatMarks, sliceMarks } from '../lib/marks';
import { safeLink } from '../lib/safe';
import { announce } from '../a11y/announce';
import { askForLink, formatSelected, formatSelection, linkTarget, onAskForLink, selectionHas, selectionValue, setLink } from './richFormat';
import { STROKE_COLORS } from '../lib/constants';
import type { TextFlag } from '../lib/textFormat';
import { RunField } from './RunField';
import { fieldSel, fieldText, setFieldSel, type FieldSel } from './runFieldDom';
import { containerLabelLayout } from '../render/textLayout';
import { layoutRich, richMetrics, tableShapeLayout, type LaidTable, type RichLayout } from '../render/richLayout';
import { baselineShift, commitBlocks, editDeleteTable, finishEditing, editIndent, editInsertTable, editTableOp, editToggleHeader, editToggleList, setCaret, hasPendingFocus, setPendingFocus, takePendingFocus, useEditCaret, type Focus } from './richEditing';
import { useT, type TKey } from '../i18n';

/**
 * Editors for a note's or text box's lists and tables, and a table shape's cells. They sit over the
 * element in its own units, scaled by the zoom, so what's typed lands where the canvas draws it.
 */

/** Screen placement of an element's own coordinates: zoomed, and turned with the element. */
function frameStyle(el: XElement, viewport: { x: number; y: number; zoom: number }, theme: string): CSSProperties {
  const [ox, oy] = worldToScreen(el.x, el.y, viewport);
  const cx = el.width / 2;
  const cy = el.height / 2;
  const turn = el.angle ? ` translate(${cx}px, ${cy}px) rotate(${el.angle}rad) translate(${-cx}px, ${-cy}px)` : '';
  return {
    position: 'absolute',
    left: ox,
    top: oy,
    width: el.width,
    height: el.height,
    transform: `scale(${viewport.zoom})${turn}`,
    transformOrigin: '0 0',
    filter: theme === 'dark' ? 'invert(93%) hue-rotate(180deg)' : undefined,
    zIndex: 5,
    pointerEvents: 'none',
  };
}

function textStyle(el: XElement, bold?: boolean): CSSProperties {
  const color = textColorOf(el);
  return {
    fontSize: el.fontSize,
    lineHeight: LINE_HEIGHT,
    fontFamily: FONT_STACKS[el.fontFamily],
    fontWeight: el.bold || bold ? 700 : undefined,
    fontStyle: el.italic ? 'italic' : undefined,
    textDecoration: textDecorationOf(el),
    color: color === 'transparent' ? '#1e1e1e' : color,
  };
}

/** Formatting the whole element (or a header cell) has: a field doesn't read it back as its own. */
const baseStyle = (el: XElement, bold?: boolean): MarkStyle => ({ b: !!(el.bold || bold), i: !!el.italic, u: !!el.underline, s: !!el.strikethrough });

/** A cell's new text and marks in a table's rows and marks grid. */
function setCell<B extends { rows: string[][]; marks?: CellMarks }>(b: B, r: number, c: number, value: string, marks: Mark[] | undefined): B {
  const rows = b.rows.map((row, ri) => (ri === r ? row.map((x, ci) => (ci === c ? value : x)) : row));
  const grid = fitMarks(b.marks, b.rows).map((row, ri) => (ri === r ? row.map((x, ci) => (ci === c ? (marks ?? null) : x)) : row));
  const next = { ...b, rows };
  const tidy = tidyMarks(grid);
  if (tidy) next.marks = tidy;
  else delete next.marks;
  return next;
}

/** Puts the caret where an edit asked for it, or (first time) at the end of the text. */
function useFocus(root: React.RefObject<HTMLElement | null>, first: () => Focus | null) {
  const started = useRef(false);
  useLayoutEffect(() => {
    let f = takePendingFocus();
    if (!started.current) {
      started.current = true;
      f ??= first();
    }
    if (!f || !root.current) return;
    const sel =
      f.kind === 'para' ? `[data-block="${f.block}"]` : f.kind === 'cell' ? `[data-cell="${f.block}:${f.row}:${f.col}"]` : f.kind === 'shape' ? `[data-cell="s:${f.row}:${f.col}"]` : null;
    const t = sel ? root.current.querySelector<HTMLElement>(sel) : null;
    if (!t) return;
    t.focus({ preventScroll: true });
    const len = fieldText(t).length;
    if ('select' in f && f.select) setFieldSel(t, 0, len);
    else {
      const at = 'offset' in f && f.offset !== undefined ? Math.min(f.offset, len) : len;
      setFieldSel(t, at, 'end' in f && f.end !== undefined ? Math.min(Math.max(at, f.end), len) : at);
    }
  });
}

const selOf = (t: HTMLElement): FieldSel => fieldSel(t) ?? { start: 0, end: 0 };
const atStart = (t: HTMLElement) => {
  const s = selOf(t);
  return s.start === 0 && s.end === 0;
};
const atEnd = (t: HTMLElement) => {
  const s = selOf(t);
  const len = fieldText(t).length;
  return s.start === len && s.end === len;
};
/** Moves the focus to a field, the caret at `offset` (its end when undefined). */
function focusField(t: HTMLElement, offset?: number) {
  t.focus({ preventScroll: true });
  const len = fieldText(t).length;
  const at = offset === undefined ? len : Math.min(offset, len);
  setFieldSel(t, at, at);
}

/** Keys every field of the editors shares: formatting, lists, and leaving. True when handled. */
function commonKeys(e: ReactKeyboardEvent<HTMLElement>, el: XElement, lists: boolean): boolean {
  e.stopPropagation();
  const flag = formatKey(e);
  if (flag) {
    e.preventDefault();
    if (!formatSelection(flag)) toggleTextFlag(flag);
    return true;
  }
  const list = lists ? listKey(e) : null;
  if (list) {
    e.preventDefault();
    editToggleList(list);
    return true;
  }
  if (isLinkKey(e)) {
    e.preventDefault();
    askForLink();
    return true;
  }
  if (e.key === 'Escape' || (e.key === 'Enter' && (e.metaKey || e.ctrlKey))) {
    e.preventDefault();
    finishEditing(el.id);
    return true;
  }
  return false;
}

// ---------- a note's or text box's lists and tables ----------

export function RichEditor({ el }: { el: XElement }) {
  const t = useT();
  const viewport = useStore((s) => s.viewport);
  const theme = useStore((s) => s.theme);
  const root = useRef<HTMLDivElement>(null);
  const blocks = activeRich(el) ?? [];

  // the content box, from the layout the canvas draws with
  let box: { x: number; y: number; width: number; layout: RichLayout };
  if (el.type === 'text') {
    const layout = layoutRich(blocks, el, null);
    box = { x: 0, y: 0, width: layout.width + el.fontSize, layout };
  } else {
    const l = containerLabelLayout(el);
    box = { x: l.x, y: l.y, width: l.width, layout: l.rich ?? layoutRich(blocks, el, l.width) };
  }
  const m = richMetrics(el.fontSize);
  const shift = baselineShift(FONT_STACKS[el.fontFamily], el.bold ? 700 : 400) * el.fontSize;

  useFocus(root, () => {
    const last = blocks.length - 1;
    const b = blocks[last];
    return b?.t === 'table' ? { kind: 'cell', block: last, row: 0, col: 0 } : { kind: 'para', block: last, offset: b?.t === 'p' ? b.text.length : 0 };
  });

  const save = (next: RichBlock[]) => useStore.getState().updateElements([el.id], richPatch(next));
  const go = (f: Extract<Focus, { kind: 'para' } | { kind: 'cell' }>) => {
    setPendingFocus(f);
    // nothing changed in the store, so move the focus now
    const sel = f.kind === 'para' ? `[data-block="${f.block}"]` : `[data-cell="${f.block}:${f.row}:${f.col}"]`;
    const ta = root.current?.querySelector<HTMLElement>(sel);
    if (!ta) return;
    takePendingFocus();
    focusField(ta, f.offset);
  };
  /** The caret into block i, at its start or end. */
  const enter = (i: number, end: boolean) => {
    const b = blocks[i];
    if (!b) return;
    if (b.t === 'p') go({ kind: 'para', block: i, offset: end ? b.text.length : 0 });
    else go({ kind: 'cell', block: i, row: end ? b.rows.length - 1 : 0, col: 0, offset: end ? undefined : 0 });
  };

  const onParaKey = (e: ReactKeyboardEvent<HTMLElement>, i: number, b: RichPara) => {
    const ta = e.currentTarget;
    const s = selOf(ta);
    setCaret({ block: i, offset: s.start, end: s.end });
    if (commonKeys(e, el, true)) return;
    const level = b.level ?? 0;
    if (e.key === 'Tab') {
      e.preventDefault();
      editIndent(e.shiftKey ? -1 : 1);
      return;
    }
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      // Enter on an empty item ends the list (a nested one goes back out a level first)
      if (b.list && !b.text) {
        const next = blocks.map((x, k) => (k === i ? para('', level > 0 ? b.list : undefined, Math.max(0, level - 1), b.marks) : x));
        commitBlocks(el, next, { kind: 'para', block: i, offset: 0 });
        return;
      }
      const len = b.text.length;
      const before = para(b.text.slice(0, s.start), b.list, level, sliceMarks(b.marks, len, 0, s.start));
      const after = para(b.text.slice(s.end), b.list, level, sliceMarks(b.marks, len, s.end, len));
      const next = [...blocks.slice(0, i), before, after, ...blocks.slice(i + 1)];
      commitBlocks(el, next, { kind: 'para', block: i + 1, offset: 0 });
      return;
    }
    if (e.key === 'Backspace' && atStart(ta)) {
      const prev = blocks[i - 1];
      if (b.list || level > 0) {
        // the marker goes first, then the indent, then the line joins the one above
        e.preventDefault();
        const next = blocks.map((x, k) => (k === i ? para(b.text, undefined, b.list ? level : level - 1, b.marks) : x));
        commitBlocks(el, next, { kind: 'para', block: i, offset: 0 });
      } else if (prev?.t === 'p') {
        e.preventDefault();
        const next = [...blocks.slice(0, i - 1), para(prev.text + b.text, prev.list, prev.level, concatMarks(prev.marks, prev.text.length, b.marks, b.text.length)), ...blocks.slice(i + 1)];
        commitBlocks(el, next, { kind: 'para', block: i - 1, offset: prev.text.length });
      } else if (prev) {
        e.preventDefault();
        enter(i - 1, true);
      }
      return;
    }
    if (e.key === 'Delete' && atEnd(ta)) {
      const nextB = blocks[i + 1];
      if (nextB?.t === 'p') {
        e.preventDefault();
        const next = [...blocks.slice(0, i), para(b.text + nextB.text, b.list, b.level, concatMarks(b.marks, b.text.length, nextB.marks, nextB.text.length)), ...blocks.slice(i + 2)];
        commitBlocks(el, next, { kind: 'para', block: i, offset: b.text.length });
      }
      return;
    }
    if (e.key === 'ArrowUp' && atStart(ta) && i > 0) {
      e.preventDefault();
      enter(i - 1, true);
    } else if (e.key === 'ArrowDown' && atEnd(ta) && i < blocks.length - 1) {
      e.preventDefault();
      enter(i + 1, false);
    }
  };

  const onParaChange = (value: string, marks: Mark[] | undefined, sel: FieldSel, i: number, b: RichPara) => {
    setCaret({ block: i, offset: sel.start, end: sel.end });
    // "- ", "* " or "1. " typed at the start of a paragraph makes it a list item
    if (value.length === b.text.length + 1 && value[sel.start - 1] === ' ') {
      const md = markdownList(value);
      if (md && sel.start === value.length - md.rest.length) {
        const rest = sliceMarks(marks, value.length, sel.start, value.length);
        commitBlocks(el, blocks.map((x, k) => (k === i ? para(md.rest, md.list, b.level, rest) : x)), { kind: 'para', block: i, offset: 0 });
        return;
      }
    }
    save(blocks.map((x, k) => (k === i ? para(value, b.list, b.level ?? 0, marks) : x)));
  };

  const onCellKey = (e: ReactKeyboardEvent<HTMLElement>, i: number, b: RichTable, r: number, c: number) => {
    const ta = e.currentTarget;
    const s = selOf(ta);
    setCaret({ block: i, offset: s.start, end: s.end, row: r, col: c });
    if (commonKeys(e, el, false)) return;
    const rows = b.rows.length;
    const cols = b.rows[0].length;
    if (e.key === 'Tab') {
      e.preventDefault();
      const k = r * cols + c + (e.shiftKey ? -1 : 1);
      if (k < 0) return;
      if (k >= rows * cols) {
        // Tab in the last cell adds a row
        editTableOp('rowBelow');
        setPendingFocus({ kind: 'cell', block: i, row: rows, col: 0, offset: 0 });
        return;
      }
      go({ kind: 'cell', block: i, row: Math.floor(k / cols), col: k % cols, offset: 0 });
      return;
    }
    if (e.key === 'ArrowUp' && atStart(ta)) {
      e.preventDefault();
      if (r > 0) go({ kind: 'cell', block: i, row: r - 1, col: c });
      else if (i > 0) enter(i - 1, true);
    } else if (e.key === 'ArrowDown' && atEnd(ta)) {
      e.preventDefault();
      if (r < rows - 1) go({ kind: 'cell', block: i, row: r + 1, col: c, offset: 0 });
      else if (i < blocks.length - 1) enter(i + 1, false);
      // below a note's last table: a new paragraph to carry on typing in
      else commitBlocks(el, [...blocks, para()], { kind: 'para', block: blocks.length, offset: 0 });
    }
  };

  const onCellChange = (value: string, marks: Mark[] | undefined, sel: FieldSel, i: number, b: RichTable, r: number, c: number) => {
    setCaret({ block: i, offset: sel.start, end: sel.end, row: r, col: c });
    save(blocks.map((x, k) => (k === i ? setCell(b, r, c, value, marks) : x)));
  };

  const base = textStyle(el);
  const color = base.color as string;

  return (
    <div style={frameStyle(el, viewport, theme)}>
      <div
        ref={root}
        className="rich-editor"
        role="group"
        aria-label={t(el.type === 'sticky' ? 'rich.noteText' : 'rich.boxText')}
        style={{ position: 'absolute', left: box.x, top: box.y + shift, width: box.width, ...base, pointerEvents: 'auto' }}
        onPointerDown={(e) => e.stopPropagation()}
        onDoubleClick={(e) => e.stopPropagation()}
      >
        {box.layout.blocks.map((laid) => {
          const i = laid.index;
          const b = blocks[i];
          if (!b) return null;
          if (b.t === 'p' && laid.kind === 'p') {
            return (
              <div key={i} className="re-para" style={{ position: 'relative', paddingLeft: laid.x }}>
                {laid.marker && (
                  <span className="re-marker" aria-hidden="true" style={{ position: 'absolute', left: 0, top: 0, width: laid.x - m.fontGap, textAlign: 'right', whiteSpace: 'nowrap' }}>
                    {laid.marker}
                  </span>
                )}
                <RunField
                  className="re-field"
                  data={{ block: String(i) }}
                  value={b.text}
                  marks={b.marks}
                  base={baseStyle(el)}
                  label={b.list ? t(b.list === 'bullet' ? 'rich.bulletItem' : 'rich.numberedItem', { n: laid.marker.replace('.', ''), level: (b.level ?? 0) + 1 }) : t('rich.paragraph')}
                  style={{ textAlign: laid.align }}
                  onEdit={(v, mk, sel) => onParaChange(v, mk, sel, i, b)}
                  onKeyDown={(e) => onParaKey(e, i, b)}
                  onSel={(sel) => setCaret({ block: i, offset: sel.start, end: sel.end })}
                />
              </div>
            );
          }
          if (b.t === 'table' && laid.kind === 'table') return <NoteTable key={i} el={el} b={b} laid={laid} i={i} color={color} pad={m.pad} gap={m.gap} onKey={onCellKey} onChange={onCellChange} />;
          return null;
        })}
      </div>
    </div>
  );
}

function NoteTable({
  el,
  b,
  laid,
  i,
  color,
  pad,
  gap,
  onKey,
  onChange,
}: {
  el: XElement;
  b: RichTable;
  laid: LaidTable;
  i: number;
  color: string;
  pad: number;
  gap: number;
  onKey: (e: ReactKeyboardEvent<HTMLElement>, i: number, b: RichTable, r: number, c: number) => void;
  onChange: (value: string, marks: Mark[] | undefined, sel: FieldSel, i: number, b: RichTable, r: number, c: number) => void;
}) {
  const t = useT();
  const width = laid.colWidths.reduce((a, w) => a + w, 0);
  return (
    <div className="re-table" style={{ padding: `${gap}px 0` }}>
      <table aria-label={t('rich.table', { rows: b.rows.length, cols: b.rows[0].length })} style={{ width, tableLayout: 'fixed', borderCollapse: 'collapse' }}>
        <colgroup>
          {laid.colWidths.map((w, c) => (
            <col key={c} style={{ width: w }} />
          ))}
        </colgroup>
        <tbody>
          {b.rows.map((row, r) => (
            <tr key={r} style={b.header && r === 0 ? { background: `${color}1a` } : undefined}>
              {row.map((cell, c) => (
                <td key={c} style={{ border: `1px solid ${color}`, padding: pad, verticalAlign: 'top' }}>
                  <RunField
                    className="re-field"
                    data={{ cell: `${i}:${r}:${c}` }}
                    value={cell}
                    marks={b.marks?.[r]?.[c] ?? undefined}
                    base={baseStyle(el, b.header && r === 0)}
                    label={t(b.header && r === 0 ? 'rich.headerCell' : 'rich.cell', { row: r + 1, col: c + 1 })}
                    style={{ fontWeight: el.bold || (b.header && r === 0) ? 700 : undefined, textAlign: el.textAlign }}
                    onEdit={(v, mk, sel) => onChange(v, mk, sel, i, b, r, c)}
                    onKeyDown={(e) => onKey(e, i, b, r, c)}
                    onSel={(sel) => setCaret({ block: i, offset: sel.start, end: sel.end, row: r, col: c })}
                  />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// ---------- the table shape ----------

export function TableShapeEditor({ el }: { el: XElement }) {
  const t = useT();
  const viewport = useStore((s) => s.viewport);
  const theme = useStore((s) => s.theme);
  const root = useRef<HTMLDivElement>(null);
  const data = el.table;
  const l = tableShapeLayout(el);
  const shift = baselineShift(FONT_STACKS[el.fontFamily], el.bold ? 700 : 400) * el.fontSize;
  useFocus(root, () => ({ kind: 'shape', row: 0, col: 0, select: true }));
  if (!data) return null;
  const rows = data.rows;
  const cols = rows[0]?.length ?? 0;

  const go = (row: number, col: number, offset?: number) => {
    const ta = root.current?.querySelector<HTMLElement>(`[data-cell="s:${row}:${col}"]`);
    if (ta) focusField(ta, offset);
  };

  const onKey = (e: ReactKeyboardEvent<HTMLElement>, r: number, c: number) => {
    const ta = e.currentTarget;
    const s = selOf(ta);
    setCaret({ block: -1, offset: s.start, end: s.end, row: r, col: c });
    if (commonKeys(e, el, false)) return;
    if (e.key === 'Tab') {
      e.preventDefault();
      const k = r * cols + c + (e.shiftKey ? -1 : 1);
      if (k < 0) return;
      if (k >= rows.length * cols) {
        // Tab in the last cell adds a row
        editTableOp('rowBelow');
        setPendingFocus({ kind: 'shape', row: rows.length, col: 0, offset: 0 });
        return;
      }
      go(Math.floor(k / cols), k % cols, 0);
      return;
    }
    if (e.key === 'ArrowUp' && atStart(ta) && r > 0) {
      e.preventDefault();
      go(r - 1, c);
    } else if (e.key === 'ArrowDown' && atEnd(ta) && r < rows.length - 1) {
      e.preventDefault();
      go(r + 1, c, 0);
    }
  };

  const onChange = (value: string, marks: Mark[] | undefined, sel: FieldSel, r: number, c: number) => {
    setCaret({ block: -1, offset: sel.start, end: sel.end, row: r, col: c });
    const next = setCell(data, r, c, value, marks);
    useStore.getState().updateElements([el.id], { table: next, text: tableToPlain(next.rows) });
  };

  const align = el.textAlign;
  const tops = l.rowHeights.map((_, r) => l.rowHeights.slice(0, r).reduce((a, h) => a + h, 0));
  const lefts = l.colWidths.map((_, c) => l.colWidths.slice(0, c).reduce((a, w) => a + w, 0));
  return (
    <div style={frameStyle(el, viewport, theme)}>
      <div ref={root} className="table-editor" role="group" aria-label={t('rich.table', { rows: rows.length, cols })} style={{ position: 'absolute', inset: 0, pointerEvents: 'auto' }} onPointerDown={(e) => e.stopPropagation()} onDoubleClick={(e) => e.stopPropagation()}>
        {rows.map((row, r) => {
          const top = tops[r] ?? 0;
          return row.map((cell, c) => {
            const left = lefts[c] ?? 0;
            const header = l.header && r === 0;
            return (
              <div key={`${r}-${c}`} style={{ position: 'absolute', left, top, width: l.colWidths[c], height: l.rowHeights[r], padding: l.pad, paddingTop: l.pad + shift, boxSizing: 'border-box' }}>
                <RunField
                  className="re-field"
                  data={{ cell: `s:${r}:${c}` }}
                  value={cell}
                  marks={data.marks?.[r]?.[c] ?? undefined}
                  base={baseStyle(el, header)}
                  label={t(header ? 'rich.headerCell' : 'rich.cell', { row: r + 1, col: c + 1 })}
                  style={{ ...textStyle(el, header), textAlign: align }}
                  onEdit={(v, mk, sel) => onChange(v, mk, sel, r, c)}
                  onKeyDown={(e) => onKey(e, r, c)}
                  onSel={(sel) => setCaret({ block: -1, offset: sel.start, end: sel.end, row: r, col: c })}
                />
              </div>
            );
          });
        })}
      </div>
    </div>
  );
}

// ---------- the edit bar ----------

const FORMAT_FLAGS: [TextFlag, string, TKey, React.ElementType, string][] = [
  ['bold', 'bold', 'style.bold', Bold, '⌘B'],
  ['italic', 'italic', 'style.italic', Italic, '⌘I'],
  ['underline', 'underline', 'style.underline', Underline, '⌘U'],
  ['strikethrough', 'strike', 'style.strikethrough', Strikethrough, '⌘⇧X'],
];
const HIGHLIGHTS = ['#ffec99', '#b2f2bb', '#a5d8ff', '#ffc9c9', '#eebefa', '#e9ecef'];
const FORMAT_COLORS: ['color' | 'hl', string, TKey, React.ElementType, (string | undefined)[]][] = [
  ['color', 'color', 'marks.color', Type, [undefined, ...STROKE_COLORS]],
  ['hl', 'highlight', 'marks.highlight', Highlighter, [undefined, ...HIGHLIGHTS]],
];

interface BarButton {
  id: string;
  label: TKey;
  icon: React.ElementType;
  run: () => void;
  pressed?: boolean;
  keys?: string;
}

/**
 * Lists and tables while a note, text box or table shape is being edited, floating over it. Its
 * buttons don't take the focus from the text when pressed; Alt+F10 moves the focus to it from the
 * text, and Escape goes back.
 */
export function EditBar({ el }: { el: XElement }) {
  const t = useT();
  const viewport = useStore((s) => s.viewport);
  const caret = useEditCaret((s) => s.caret);
  const bar = useRef<HTMLDivElement>(null);
  const [menu, setMenu] = useState<null | 'table' | 'color' | 'hl' | 'link'>(null);
  const picker = menu === 'table';
  const setPicker = (on: boolean) => setMenu(on ? 'table' : null);

  const isShape = el.type === 'table';
  const inTable = caret?.row !== undefined;
  const blocks = isShape ? [] : blocksOf(el);
  const here = !isShape && caret ? blocks[caret.block] : undefined;
  const list = here?.t === 'p' ? here.list : undefined;
  const tableHere = isShape ? el.table : here?.t === 'table' ? here : undefined;

  const op = (o: TableOp) => () => editTableOp(o);
  const buttons: BarButton[] = FORMAT_FLAGS.map(([flag, id, label, icon, keys]) => ({
    id,
    label,
    icon,
    keys,
    pressed: selectionHas(flag) ?? !!el[flag],
    // the selected text, or (nothing selected) all of it
    run: () => {
      if (!formatSelected({ flag })) toggleTextFlag(flag);
    },
  }));
  if (!isShape) {
    buttons.push(
      { id: 'bullet', label: 'rich.bulletList', icon: List, run: () => editToggleList('bullet'), pressed: list === 'bullet', keys: '⌘⇧8' },
      { id: 'numbered', label: 'rich.numberedList', icon: ListOrdered, run: () => editToggleList('ordered'), pressed: list === 'ordered', keys: '⌘⇧7' },
      { id: 'outdent', label: 'rich.outdent', icon: IndentDecrease, run: () => editIndent(-1), keys: '⇧Tab' },
      { id: 'indent', label: 'rich.indent', icon: IndentIncrease, run: () => editIndent(1), keys: 'Tab' },
    );
  }
  if (inTable && tableHere) {
    const r = tableHere.rows.length;
    const c = tableHere.rows[0]?.length ?? 0;
    buttons.push(
      { id: 'header', label: 'rich.headerRow', icon: PanelTop, run: () => editToggleHeader(), pressed: !!tableHere.header },
      ...(r < MAX_TABLE_ROWS ? [{ id: 'rowAbove', label: 'rich.rowAbove' as TKey, icon: BetweenHorizontalStart, run: op('rowAbove') }, { id: 'rowBelow', label: 'rich.rowBelow' as TKey, icon: BetweenHorizontalEnd, run: op('rowBelow') }] : []),
      ...(c < MAX_TABLE_COLS ? [{ id: 'colLeft', label: 'rich.colLeft' as TKey, icon: BetweenVerticalStart, run: op('colLeft') }, { id: 'colRight', label: 'rich.colRight' as TKey, icon: BetweenVerticalEnd, run: op('colRight') }] : []),
      ...(r > 1 || !isShape ? [{ id: 'deleteRow', label: 'rich.deleteRow' as TKey, icon: Rows3, run: op('deleteRow') }] : []),
      ...(c > 1 || !isShape ? [{ id: 'deleteCol', label: 'rich.deleteCol' as TKey, icon: Columns3, run: op('deleteCol') }] : []),
    );
    if (!isShape) buttons.push({ id: 'deleteTable', label: 'rich.deleteTable', icon: Grid2x2X, run: () => editDeleteTable() });
  }

  // above the element, or below it when there's no room above
  const z = viewport.zoom;
  const [sx, sy] = worldToScreen(el.x, el.y, viewport);
  const above = sy - 52;
  const top = above > 56 ? above : sy + el.height * z + 12;
  const left = Math.max(8, Math.min(sx, window.innerWidth - 8 - (buttons.length + 4) * 34));

  /** Back to the text, where the caret was. */
  const refocus = () => {
    const c = useEditCaret.getState().caret;
    const sel = c ? (c.block === -1 ? `[data-cell="s:${c.row}:${c.col}"]` : c.row !== undefined ? `[data-cell="${c.block}:${c.row}:${c.col}"]` : `[data-block="${c.block}"]`) : null;
    const field = sel ? document.querySelector<HTMLElement>(`.re-field${sel}`) : null;
    if (field && c) {
      field.focus({ preventScroll: true });
      const len = fieldText(field).length;
      setFieldSel(field, Math.min(c.offset, len), Math.min(c.end ?? c.offset, len));
      return;
    }
    const ta = document.querySelector<HTMLElement>('.text-editor, .re-field');
    ta?.focus({ preventScroll: true });
  };

  const link = linkTarget();
  const openLink = () => {
    if (linkTarget().can) setMenu('link');
    else announce(t('marks.linkNeedsText'));
  };
  // ⌘K in the text
  useLayoutEffect(() => onAskForLink(openLink));

  // Alt+F10 from the text moves into the bar (the usual way to reach an editor's toolbar)
  useLayoutEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'F10' || !e.altKey) return;
      e.preventDefault();
      bar.current?.querySelector<HTMLButtonElement>('button')?.focus();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, []);

  if (!buttons.length && isShape) return null;

  const onBarKey = (e: ReactKeyboardEvent) => {
    e.stopPropagation();
    if (e.key === 'Escape') {
      e.preventDefault();
      if (menu) setMenu(null);
      else refocus();
      return;
    }
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    if ((e.target as HTMLElement).closest('.table-picker, .mark-colors, .mark-link')) return;
    const items = [...(bar.current?.querySelectorAll<HTMLButtonElement>(':scope > button') ?? [])];
    const at = items.indexOf(document.activeElement as HTMLButtonElement);
    if (at < 0) return;
    e.preventDefault();
    items[(at + (e.key === 'ArrowRight' ? 1 : -1) + items.length) % items.length]?.focus();
  };

  return (
    <div
      ref={bar}
      className="edit-bar island"
      role="toolbar"
      aria-label={t('rich.toolbar')}
      style={{ left, top }}
      data-testid="edit-bar"
      onPointerDown={(e) => {
        e.stopPropagation();
        // keep the caret in the text while a button is pressed
        if (!(e.target as HTMLElement).closest('input')) e.preventDefault();
      }}
      onDoubleClick={(e) => e.stopPropagation()}
      onKeyDown={onBarKey}
    >
      {buttons.map((b, k) => {
        const Icon = b.icon;
        const sep = k > 0 && (b.id === 'bullet' || b.id === 'header' || (b.id === 'rowAbove' && buttons[k - 1].id !== 'header'));
        return (
          <span key={b.id} style={{ display: 'contents' }}>
            {sep && <span className="qt-divider" aria-hidden="true" />}
            <button
              type="button"
              className={b.pressed ? 'active' : ''}
              aria-pressed={b.pressed === undefined ? undefined : b.pressed}
              aria-label={t(b.label)}
              title={b.keys ? `${t(b.label)} (${b.keys})` : t(b.label)}
              data-edit={b.id}
              onClick={() => {
                const fromBar = !!document.activeElement?.closest('.edit-bar');
                b.run();
                // the edit moves the caret itself as the editor redraws; otherwise go back to the text
                if (fromBar && !hasPendingFocus()) refocus();
              }}
            >
              <Icon size={15} />
            </button>
          </span>
        );
      })}
      {FORMAT_COLORS.map(([key, id, label, Icon, colors]) => {
        const cur = selectionValue(key) ?? undefined;
        return (
          <span key={id} style={{ display: 'contents' }}>
            {key === 'color' && <span className="qt-divider" aria-hidden="true" />}
            <button type="button" aria-label={t(label)} title={t(label)} aria-expanded={menu === key} aria-haspopup="true" data-edit={id} className={menu === key ? 'active' : ''} onClick={() => setMenu(menu === key ? null : key)}>
              <Icon size={15} />
              <span className="eb-swatch-bar" aria-hidden="true" style={{ background: cur ?? (key === 'color' ? 'currentColor' : 'transparent') }} />
            </button>
            {menu === key && (
              <div className="mark-colors island" role="group" aria-label={t(label)}>
                {colors.map((c) => (
                  <button
                    key={c ?? 'none'}
                    type="button"
                    className={`swatch ${c === undefined ? 'none' : ''} ${cur === c ? 'active' : ''}`}
                    style={c ? { background: c } : undefined}
                    aria-label={c ?? t('marks.none')}
                    aria-pressed={cur === c}
                    data-mark-color={c ?? 'none'}
                    onClick={() => {
                      setMenu(null);
                      const fromBar = !!document.activeElement?.closest('.edit-bar');
                      if (!formatSelected({ key, value: c }) && key === 'color' && c) setTextColor(c);
                      if (fromBar && !hasPendingFocus()) refocus();
                    }}
                  />
                ))}
              </div>
            )}
          </span>
        );
      })}
      <span style={{ display: 'contents' }}>
        <button
          type="button"
          aria-label={t('marks.link')}
          title={link.can ? (link.href ? `${t('marks.link')}: ${link.href}` : `${t('marks.link')} (⌘K)`) : t('marks.linkNeedsText')}
          aria-expanded={menu === 'link'}
          aria-haspopup="dialog"
          aria-disabled={!link.can || undefined}
          data-edit="link"
          className={menu === 'link' || link.href ? 'active' : ''}
          onClick={() => (menu === 'link' ? setMenu(null) : openLink())}
        >
          <Link2 size={15} />
        </button>
        {menu === 'link' && (
          <LinkMenu
            href={link.href}
            onDone={(href) => {
              setMenu(null);
              if (href !== null) setLink(href);
              if (!hasPendingFocus()) refocus();
            }}
          />
        )}
      </span>
      {!isShape && (
        <>
          <span className="qt-divider" aria-hidden="true" />
          <button type="button" aria-label={t('rich.insertTable')} title={t('rich.insertTable')} aria-expanded={picker} data-edit="table" className={picker ? 'active' : ''} onClick={() => setPicker(!picker)}>
            <TableIcon size={15} />
          </button>
          {picker && (
            <TablePicker
              onPick={(r, c) => {
                setPicker(false);
                editInsertTable(r, c);
              }}
            />
          )}
        </>
      )}
    </div>
  );
}

/**
 * The address of the selected text's link: type it and press Enter (or Apply); Remove takes the
 * link off. onDone gets the new address, undefined to remove it, or null to leave it as it was.
 */
function LinkMenu({ href, onDone }: { href?: string; onDone: (href: string | undefined | null) => void }) {
  const t = useT();
  const [value, setValue] = useState(href ?? '');
  const [bad, setBad] = useState(false);
  const apply = () => {
    if (!value.trim()) return onDone(href ? undefined : null);
    const url = cleanHref(value);
    if (!url) return setBad(true);
    onDone(url);
  };
  const open = safeLink(href);
  return (
    <form
      className="mark-link island"
      role="dialog"
      aria-label={t('marks.link')}
      onSubmit={(e) => {
        e.preventDefault();
        apply();
      }}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === 'Escape') {
          e.preventDefault();
          onDone(null);
        }
      }}
    >
      <input
        type="text"
        inputMode="url"
        autoFocus
        autoComplete="off"
        spellCheck={false}
        placeholder="https://"
        aria-label={t('marks.linkAddress')}
        aria-invalid={bad || undefined}
        aria-describedby={bad ? 'mark-link-error' : undefined}
        data-link-input=""
        value={value}
        onChange={(e) => {
          setValue(e.target.value);
          setBad(false);
        }}
      />
      <button type="submit" data-link-apply="">
        {t('marks.apply')}
      </button>
      {href && (
        <button type="button" aria-label={t('marks.unlink')} title={t('marks.unlink')} data-link-remove="" onClick={() => onDone(undefined)}>
          <Unlink size={15} />
        </button>
      )}
      {open && (
        <a href={open} target="_blank" rel="noopener noreferrer" aria-label={t('marks.openLink')} title={t('marks.openLink')} className="mark-link-open" data-link-open="">
          <ExternalLink size={15} />
        </a>
      )}
      {bad && (
        <span id="mark-link-error" className="mark-link-error" role="alert">
          {t('marks.linkInvalid')}
        </span>
      )}
    </form>
  );
}

/** Rows × columns for a new table: hover the grid, or type the numbers. */
export function TablePicker({ onPick }: { onPick: (rows: number, cols: number) => void }) {
  const t = useT();
  const [hover, setHover] = useState<[number, number]>([3, 3]);
  const [rows, setRows] = useState(3);
  const [cols, setCols] = useState(3);
  const N = 6;
  return (
    <div className="table-picker island" role="group" aria-label={t('rich.insertTable')}>
      <div className="tp-size-label" aria-hidden="true">
        {hover[0]} × {hover[1]}
      </div>
      <div className="tp-grid" aria-hidden="true" onPointerLeave={() => setHover([rows, cols])}>
        {Array.from({ length: N * N }, (_, k) => {
          const r = Math.floor(k / N) + 1;
          const c = (k % N) + 1;
          return (
            <span
              key={k}
              className={r <= hover[0] && c <= hover[1] ? 'on' : ''}
              onPointerEnter={() => setHover([r, c])}
              onClick={() => onPick(r, c)}
            />
          );
        })}
      </div>
      <div className="tp-size">
        <label>
          {t('rich.rows')}
          <input type="number" min={1} max={MAX_TABLE_ROWS} value={rows} data-testid="table-rows" onChange={(e) => setRows(Math.max(1, Math.min(MAX_TABLE_ROWS, Number(e.target.value) || 1)))} />
        </label>
        <label>
          {t('rich.columns')}
          <input type="number" min={1} max={MAX_TABLE_COLS} value={cols} data-testid="table-cols" onChange={(e) => setCols(Math.max(1, Math.min(MAX_TABLE_COLS, Number(e.target.value) || 1)))} />
        </label>
        <button type="button" className="pill small primary" data-testid="table-insert" onClick={() => onPick(rows, cols)}>
          {t('common.insert')}
        </button>
      </div>
    </div>
  );
}
