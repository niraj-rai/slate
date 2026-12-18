import type { ListKind, XElement } from "../types";
import { blocksOf, canHoldRich, headerCount, listOf, para, richPatch, table, tableBlockOp, tableShapeOp, withHeaderRows, type TableOp } from "./richText";
import { editInsertTable, editTableOp, editToggleHeader, editToggleList, useEditCaret } from "../canvas/richEditing";
import { announce } from "../a11y/announce";
import { t } from "../i18n";
import { createElement } from "./element";
import { viewportCenterWorld } from "./insert";
import { useStore } from "../store/store";
import {
  flagOn,
  hasFormattableText,
  textColorPatch,
  type TextFlag,
} from "./textFormat";

/** Text formatting actions on the selection, or on the text being edited. */

/** The elements text actions apply to: the one being edited, or the selected ones that have text. */
export function textTargets(s = useStore.getState()): XElement[] {
  if (s.editingId) {
    const el = s.elements.find((e) => e.id === s.editingId);
    return el && el.type !== "frame" ? [el] : [];
  }
  return s.elements.filter(
    (e) => s.selectedIds.includes(e.id) && hasFormattableText(e) && !e.locked,
  );
}

/** Turns a flag on for all the targets (the selected text unless given), or off when they all have it already. One undo step. */
export function toggleTextFlag(flag: TextFlag, targets?: XElement[]): boolean {
  const s = useStore.getState();
  const els = targets ?? textTargets(s);
  if (!els.length) return false;
  const on = !flagOn(els, flag);
  s.record();
  // off is stored as "not there", the same as a board saved before formatting existed
  s.updateElements(
    els.map((e) => e.id),
    { [flag]: on || undefined },
  );
  return true;
}

export function setTextColor(color: string, targets?: XElement[]) {
  const s = useStore.getState();
  const els = targets ?? textTargets(s);
  if (!els.length) return;
  s.record();
  s.updateElements(
    els.map((e) => e.id),
    (el) => textColorPatch(el, color),
  );
}

export function setFontSize(size: number, targets?: XElement[]) {
  const s = useStore.getState();
  const els = targets ?? textTargets(s);
  if (!els.length || !Number.isFinite(size) || size <= 0) return;
  s.record();
  s.updateElements(
    els.map((e) => e.id),
    { fontSize: size },
  );
}

// ---------- lists and tables ----------

/** While a note is open for typing, the edit acts at the caret; otherwise on the whole selected notes and text boxes. */
const editing = () => {
  const s = useStore.getState();
  return s.editingId ? (s.elements.find((e) => e.id === s.editingId) ?? null) : null;
};

/** Selected notes and text boxes that can hold lists and tables (or the one being edited). */
export function richTargets(s = useStore.getState()): XElement[] {
  return textTargets(s).filter(canHoldRich);
}

/** Bulleted or numbered list on for every paragraph of the targets, or off when they all have it. One undo step. */
export function toggleListOn(kind: ListKind, targets?: XElement[]): boolean {
  const ed = editing();
  if (!targets && ed && canHoldRich(ed)) return editToggleList(kind);
  const s = useStore.getState();
  const els = (targets ?? richTargets(s)).filter(canHoldRich);
  if (!els.length) return false;
  const off = els.every((e) => listOf(blocksOf(e)) === kind);
  s.record();
  s.updateElements(
    els.map((e) => e.id),
    (e) => {
      const blocks = blocksOf(e).map((b) => (b.t !== 'p' ? b : off ? para(b.text, undefined, 0, b.marks) : para(b.text, kind, b.level ?? 0, b.marks)));
      return richPatch(blocks);
    },
  );
  announce(t(off ? 'rich.listOff' : kind === 'bullet' ? 'rich.bulletOn' : 'rich.numberedOn'));
  return true;
}

/** The list kind all the targets' paragraphs share, or null. */
export function listKindOf(els: XElement[]): ListKind | null {
  const kinds = new Set(els.filter(canHoldRich).map((e) => listOf(blocksOf(e))));
  return kinds.size === 1 ? ([...kinds][0] ?? null) : null;
}

/** A rows × cols table at the caret, or at the end of the one selected note or text box. */
export function insertTableIn(rows = 3, cols = 3, target?: XElement): boolean {
  const ed = editing();
  if (!target && ed && canHoldRich(ed)) return editInsertTable(rows, cols);
  const s = useStore.getState();
  const el = target ?? (richTargets(s).length === 1 ? richTargets(s)[0] : null);
  if (!el || !canHoldRich(el)) return false;
  const blocks = el.text ? blocksOf(el) : [];
  s.record();
  s.updateElements([el.id], richPatch([...blocks, table(rows, cols)]));
  announce(t('rich.tableInserted', { rows, cols }));
  return true;
}

/** Where a row or column op acts when nothing is being edited: the end of the selected table shape, or of a selected note's last table. */
function tableTarget(s = useStore.getState()) {
  const sel = s.elements.filter((e) => s.selectedIds.includes(e.id) && !e.locked);
  if (sel.length !== 1) return null;
  const el = sel[0];
  if (el.type === 'table' && el.table) return { el, rows: el.table.rows, block: -1 };
  if (!canHoldRich(el)) return null;
  const blocks = blocksOf(el);
  for (let i = blocks.length - 1; i >= 0; i--) {
    const b = blocks[i];
    if (b.t === 'table') return { el, rows: b.rows, block: i };
  }
  return null;
}

export const canEditTable = (s = useStore.getState()) => {
  if (s.editingId) return useEditCaret.getState().caret?.row !== undefined;
  return !!tableTarget(s);
};

/** A row or column added or removed: at the caret's cell while editing, else at the end of the selected table. */
export function tableAction(op: TableOp): boolean {
  if (editing()) return editTableOp(op);
  const s = useStore.getState();
  const tt = tableTarget(s);
  if (!tt) return false;
  const row = tt.rows.length - 1;
  const col = tt.rows[0].length - 1;
  if (tt.block === -1) {
    const res = tableShapeOp(tt.el, op, row, col);
    if (!res) return false;
    s.record();
    s.updateElements([tt.el.id], res.patch);
    return true;
  }
  const tb = blocksOf(tt.el)[tt.block];
  const res = tb?.t === 'table' ? tableBlockOp(tb, op, row, col) : null;
  if (!res) return false;
  s.record();
  const blocks = blocksOf(tt.el).map((b, i) => (i === tt.block ? res.block : b));
  s.updateElements([tt.el.id], richPatch(blocks));
  return true;
}

/** The header row on or off: the caret's table while editing, else the selected table. */
export function toggleTableHeader(): boolean {
  if (editing()) return editToggleHeader();
  const s = useStore.getState();
  const tt = tableTarget(s);
  if (!tt) return false;
  s.record();
  if (tt.block === -1 && tt.el.table) {
    s.updateElements([tt.el.id], { table: withHeaderRows(tt.el.table, headerCount(tt.el.table) ? 0 : 1) });
    return true;
  }
  const blocks = blocksOf(tt.el).map((b, i) => (i === tt.block && b.t === 'table' ? withHeaderRows(b, headerCount(b) ? 0 : 1) : b));
  s.updateElements([tt.el.id], richPatch(blocks));
  return true;
}

/** A new 3 × 3 table shape in the middle of the view, its first cell ready for typing. */
export function placeTable(): XElement {
  const s = useStore.getState();
  const [cx, cy] = viewportCenterWorld();
  let [x, y] = [cx - 180, cy - 60];
  while (s.elements.some((e) => Math.abs(e.x - x) < 1 && Math.abs(e.y - y) < 1)) [x, y] = [x + 24, y + 24];
  const el = createElement('table', { x, y, width: 360, height: 120 }, s.style);
  s.addElements([el]);
  s.set({ editingId: el.id, selectedIds: [el.id], tool: s.toolLocked ? s.tool : 'selection' });
  return el;
}
