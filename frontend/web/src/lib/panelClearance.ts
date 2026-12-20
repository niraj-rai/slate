/** A box on screen, in CSS pixels. */
export interface ScreenRect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

const overlaps = (a: ScreenRect, b: ScreenRect) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;

/**
 * Moves that bring the span [lo, hi] inside [min, max]: 0 when it is inside already or too big to fit,
 * otherwise the smallest shift that fits it.
 */
function clampInto(lo: number, hi: number, min: number, max: number): number {
  if (hi - lo > max - min) return 0;
  if (lo < min) return min - lo;
  if (hi > max) return max - hi;
  return 0;
}

/**
 * How far to pan the canvas (in screen pixels) so a selection at `sel` is no longer covered by a panel at
 * `panel`, keeping the selection inside `area` (the part of the screen the bars leave free) with `margin`.
 *
 * It tries the four ways out — beside the panel on either side, above it or below it — and takes the
 * shortest move that keeps the whole selection on screen. Returns null when the selection is clear of
 * the panel already, or when it can't be shown in full beside the panel (then moving would only trade
 * one hidden part for another).
 */
export function panelClearance(sel: ScreenRect, panel: ScreenRect, area: ScreenRect, margin = 16): { dx: number; dy: number } | null {
  if (!overlaps(sel, panel)) return null;
  const free: ScreenRect = { left: area.left + margin, top: area.top + margin, right: area.right - margin, bottom: area.bottom - margin };
  const candidates: { dx: number; dy: number }[] = [
    { dx: panel.right + margin - sel.left, dy: 0 },
    { dx: panel.left - margin - sel.right, dy: 0 },
    { dx: 0, dy: panel.top - margin - sel.bottom },
    { dx: 0, dy: panel.bottom + margin - sel.top },
  ];
  let best: { dx: number; dy: number } | null = null;
  for (const c of candidates) {
    const moved = { left: sel.left + c.dx, right: sel.right + c.dx, top: sel.top + c.dy, bottom: sel.bottom + c.dy };
    // the way out must land on screen along the axis it moves on...
    if (c.dx && (moved.left < free.left || moved.right > free.right)) continue;
    if (c.dy && (moved.top < free.top || moved.bottom > free.bottom)) continue;
    // ...and, along the other axis, a selection partly under a bar comes into view on the way (when it fits)
    const move = c.dx ? { dx: c.dx, dy: clampInto(moved.top, moved.bottom, free.top, free.bottom) } : { dx: clampInto(moved.left, moved.right, free.left, free.right), dy: c.dy };
    const after = { left: sel.left + move.dx, right: sel.right + move.dx, top: sel.top + move.dy, bottom: sel.bottom + move.dy };
    if (overlaps(after, panel)) continue;
    if (!best || Math.hypot(move.dx, move.dy) < Math.hypot(best.dx, best.dy)) best = move;
  }
  return best;
}
