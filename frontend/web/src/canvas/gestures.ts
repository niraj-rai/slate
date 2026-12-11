import type { Point, ToolType, XElement } from '../types';
import { expandGroups } from '../store/store';

/**
 * Small, pure rules behind the canvas's pointer handling (see Canvas.tsx), kept here so they can be
 * unit-tested without a browser.
 */

/** A touch or pen held this long without moving opens the context menu. */
export const LONG_PRESS_MS = 500;
/** Screen pixels a finger may drift during a long press. */
export const LONG_PRESS_SLOP = 10;

/** A pen stroke held still this long at its end snaps to the shape it looks like (shape recognition). */
export const SNAP_HOLD_MS = 500;
/** Screen pixels the pointer may drift and still be holding still: a hand on a pen or a finger shakes a little. */
export function holdSlop(pointerType: string): number {
  return pointerType === 'touch' ? 6 : pointerType === 'pen' ? 4 : 2;
}

/** Extra reach (screen px) for grabbing selection handles with a finger or pen. */
export function handleSlop(pointerType: string): number {
  return pointerType === 'touch' ? 14 : pointerType === 'pen' ? 8 : 2;
}

type Mods = { shiftKey: boolean; metaKey: boolean; ctrlKey: boolean };

/** Shift, or ⌘ on a Mac and Ctrl elsewhere: a click adds the shape to the selection or takes it out. */
export function togglesSelection(e: Mods, mac: boolean): boolean {
  return e.shiftKey || (mac ? e.metaKey : e.ctrlKey);
}

/** On a Mac, Ctrl-click is the secondary click: it opens the context menu. */
export function isMacSecondaryClick(e: Mods & { button: number; pointerType: string }, mac: boolean): boolean {
  return mac && e.ctrlKey && !e.metaKey && e.button === 0 && e.pointerType === 'mouse';
}

/** Adds the clicked element (with its group) to the selection, or removes it when it is already in. */
export function toggleInSelection(selectedIds: string[], hitId: string, elements: XElement[]): string[] {
  const group = expandGroups(elements, [hitId]);
  return selectedIds.includes(hitId) ? selectedIds.filter((id) => !group.includes(id)) : [...selectedIds, ...group.filter((id) => !selectedIds.includes(id))];
}

/** In pen mode a single finger pans with the drawing tools; it still selects and moves with the Select tool. */
export function fingerPans(tool: ToolType, penMode: boolean): boolean {
  return penMode && tool !== 'selection';
}

/** Long press opens the context menu with the Select and Hand tools (with other tools a press draws). */
export function longPressTool(tool: ToolType): boolean {
  return tool === 'selection' || tool === 'hand';
}

export const movedBeyond = (a: Point, b: Point, slop: number) => Math.hypot(a[0] - b[0], a[1] - b[1]) > slop;

/** Keeps a menu of the given size inside the viewport, opening up or left of the point when there's no room. */
export function placeMenu(at: Point, size: { width: number; height: number }, view: { width: number; height: number }, margin = 8): Point {
  let [x, y] = at;
  if (x + size.width + margin > view.width) x = Math.max(margin, x - size.width);
  if (y + size.height + margin > view.height) y = Math.max(margin, view.height - size.height - margin);
  return [Math.max(margin, x), Math.max(margin, y)];
}
