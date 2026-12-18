import type { BlockPoint } from '../lib/richText';
import { offsetOf, pointAt } from './runFieldDom';
import type { Caret } from './richEditing';
import { t } from '../i18n';
import { IS_MAC } from '../lib/keys';

/**
 * The page side of a note's rich editor: one editable area (the host) holding a field for each
 * paragraph and, between them, tables that can't be edited as text (their cells are fields of
 * their own). A selection can run across paragraphs and tables, which is how select-all, a drag
 * over several lines, or Shift with the arrows select more than one paragraph.
 *
 * Points in it are counted as BlockPoints: a character in a paragraph, or before (0) or after
 * (1) a table.
 */

/** A paragraph's field in the host. */
export const paraField = (host: HTMLElement, block: number) => host.querySelector<HTMLElement>(`:scope > .re-para[data-block="${block}"]`);
/** A table's box in the host. */
const tableBox = (host: HTMLElement, block: number) => host.querySelector<HTMLElement>(`:scope > [data-table="${block}"]`);

/** The block a child of the host stands for. */
function blockOf(child: Node | null | undefined): { block: number; table: boolean } | null {
  if (!(child instanceof HTMLElement)) return null;
  if (child.dataset.block !== undefined) return { block: Number(child.dataset.block), table: false };
  if (child.dataset.table !== undefined) return { block: Number(child.dataset.table), table: true };
  return null;
}

/**
 * A DOM point as a BlockPoint. In a table (a selection can only cover it whole) it is before the
 * table as a start and after it as an end. `inField` is whether the point is inside a paragraph's
 * field, where the browser can be left to edit.
 */
export function hostPoint(host: HTMLElement, node: Node, offset: number, side: 'start' | 'end'): (BlockPoint & { inField: boolean }) | null {
  if (!host.contains(node)) return null;
  if (node === host) {
    const kids = host.childNodes;
    const at = blockOf(kids[offset]);
    if (at) return { block: at.block, offset: 0, inField: false };
    // after the last block
    for (let k = Math.min(offset, kids.length) - 1; k >= 0; k--) {
      const b = blockOf(kids[k]);
      if (b) return { block: b.block, offset: b.table ? 1 : textLength(kids[k] as HTMLElement), inField: false };
    }
    return { block: 0, offset: 0, inField: false };
  }
  let child: Node | null = node;
  while (child && child.parentNode !== host) child = child.parentNode;
  const b = blockOf(child);
  if (!b || !(child instanceof HTMLElement)) return null;
  if (b.table) return { block: b.block, offset: side === 'start' ? 0 : 1, inField: false };
  return { block: b.block, offset: offsetOf(child, node, offset), inField: true };
}

const textLength = (field: HTMLElement) => offsetOf(field, field, field.childNodes.length);

export interface HostSel {
  /** Where the selection started and where it was moved to (Shift+arrows move the focus). */
  anchor: BlockPoint;
  focus: BlockPoint;
  /** The same, in order. */
  start: BlockPoint;
  end: BlockPoint;
  collapsed: boolean;
  /** Both ends are in the same paragraph's field: the browser can edit it. */
  inOneField: boolean;
}

/** The selection in the host, or null when it isn't there. */
export function hostSel(host: HTMLElement): HostSel | null {
  const sel = host.ownerDocument.getSelection();
  if (!sel || !sel.rangeCount || !sel.anchorNode || !sel.focusNode) return null;
  const range = sel.getRangeAt(0);
  const s = hostPoint(host, range.startContainer, range.startOffset, 'start');
  const e = hostPoint(host, range.endContainer, range.endOffset, 'end');
  if (!s || !e) return null;
  const backward = sel.anchorNode !== range.startContainer || sel.anchorOffset !== range.startOffset;
  const start = { block: s.block, offset: s.offset };
  const end = { block: e.block, offset: e.offset };
  return {
    anchor: backward ? end : start,
    focus: backward ? start : end,
    start,
    end,
    collapsed: range.collapsed,
    inOneField: s.inField && e.inField && s.block === e.block,
  };
}

/** The DOM point for a BlockPoint. */
function domPoint(host: HTMLElement, p: BlockPoint): [Node, number] | null {
  const field = paraField(host, p.block);
  if (field) return pointAt(field, p.offset);
  const box = tableBox(host, p.block);
  if (!box) return null;
  const at = Array.prototype.indexOf.call(host.childNodes, box) as number;
  return [host, at + (p.offset > 0 ? 1 : 0)];
}

/** Selects from `anchor` to `focus` (the caret, when they're the same). */
export function setHostSel(host: HTMLElement, anchor: BlockPoint, focus: BlockPoint = anchor) {
  const sel = host.ownerDocument.getSelection();
  const a = domPoint(host, anchor);
  const f = domPoint(host, focus);
  if (!sel || !a || !f) return;
  sel.setBaseAndExtent(a[0], a[1], f[0], f[1]);
}

/** Puts the focus back in a note's text at its caret, when the note is being edited with lists or tables. True when it did. */
export function focusRichText(c: Caret | null): boolean {
  const host = document.querySelector<HTMLElement>('.rich-editor');
  if (!host || !c || c.row !== undefined || c.block < 0) return false;
  host.focus({ preventScroll: true });
  setHostSel(host, { block: c.block, offset: c.offset }, { block: c.endBlock ?? c.block, offset: c.end ?? c.offset });
  return true;
}

/** The tooltip on a link in a field: its address, and how to open it. */
export const linkTip = (url: string) => `${url}\n${t('marks.linkTip', { key: IS_MAC ? '⌘' : 'Ctrl' })}`;
