import type { XElement } from "../types";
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
