import type { XElement } from "../types";
import { FALLBACK_INK, NO_STROKE, isLinear, isShape } from "./element";

/**
 * Text formatting for a whole label: bold, italic, underline, strikethrough, colour and size.
 * The properties are optional on elements, so boards saved before they existed load unchanged.
 */

export type TextFlag = "bold" | "italic" | "underline" | "strikethrough";
export const TEXT_FLAGS: TextFlag[] = [
  "bold",
  "italic",
  "underline",
  "strikethrough",
];

/** Font sizes offered by the quick toolbar's size picker. */
export const FONT_SIZES = [12, 14, 16, 20, 24, 28, 32, 40, 48, 64, 80];

/** Elements whose text can be formatted: text boxes, and shapes, sticky notes, icons and connectors that have a label. */
export function hasFormattableText(el: XElement): boolean {
  if (el.type === "text" || el.type === "table") return true;
  if (!el.text) return false;
  return (
    isShape(el) || isLinear(el) || el.type === "sticky" || el.type === "icon"
  );
}

/** The colour the element's text is drawn in. Text never takes a "no stroke" colour: it falls back to ink. */
export function textColorOf(el: XElement): string {
  const c = el.type === "text" ? el.strokeColor : (el.textColor ?? el.strokeColor);
  return c === NO_STROKE ? FALLBACK_INK : c;
}

/** The colour of an element's own marks (an icon, a frame's name, travelling dots): its stroke or, with no stroke, its text colour. */
export function inkOf(el: XElement): string {
  return el.strokeColor === NO_STROKE ? textColorOf(el) : el.strokeColor;
}

/** The patch that sets the text colour: a text box's text is its stroke; other elements keep a separate label colour. */
export function textColorPatch(el: XElement, color: string): Partial<XElement> {
  return el.type === "text" ? { strokeColor: color } : { textColor: color };
}

/** On when every target has it. */
export function flagOn(els: XElement[], flag: TextFlag): boolean {
  return els.length > 0 && els.every((e) => !!e[flag]);
}

/** Underline and strikethrough as CSS text-decoration (for the text editor). */
export function textDecorationOf(
  el: Pick<XElement, "underline" | "strikethrough">,
): string | undefined {
  const parts = [
    el.underline && "underline",
    el.strikethrough && "line-through",
  ].filter(Boolean);
  return parts.length ? parts.join(" ") : undefined;
}

/** ⌘/Ctrl shortcuts that format the text being edited. */
/** ⌘K / Ctrl+K while editing text: link the selected text. */
export const isLinkKey = (e: Pick<KeyboardEvent, "key" | "metaKey" | "ctrlKey" | "shiftKey" | "altKey">) =>
  (e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === "k";

export function formatKey(
  e: Pick<KeyboardEvent, "key" | "metaKey" | "ctrlKey" | "shiftKey" | "altKey">,
): TextFlag | null {
  if (!(e.metaKey || e.ctrlKey) || e.altKey) return null;
  const k = e.key.toLowerCase();
  if (!e.shiftKey)
    return k === "b"
      ? "bold"
      : k === "i"
        ? "italic"
        : k === "u"
          ? "underline"
          : null;
  return k === "x" ? "strikethrough" : null;
}

/** ⌘/Ctrl+Shift+8 and ⌘/Ctrl+Shift+7: a bulleted or numbered list (by the key's place, whatever the layout prints on it). */
export function listKey(
  e: Pick<KeyboardEvent, "code" | "metaKey" | "ctrlKey" | "shiftKey" | "altKey">,
): "bullet" | "ordered" | null {
  if (!(e.metaKey || e.ctrlKey) || !e.shiftKey || e.altKey) return null;
  return e.code === "Digit8" ? "bullet" : e.code === "Digit7" ? "ordered" : null;
}
