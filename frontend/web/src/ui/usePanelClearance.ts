import { useEffect, type RefObject } from 'react';
import { useStore } from '../store/store';
import type { XElement } from '../types';
import { getCommonBounds, type Bounds } from '../lib/geometry';
import { animateViewport, cancelViewportAnimation, easeOut, isViewportAnimating } from '../lib/viewport';
import { panelClearance, type ScreenRect } from '../lib/panelClearance';

/** How long the nudge takes: about as long as the panel takes to appear. */
export const CLEARANCE_MS = 250;

// Pointers held down anywhere on the page, the board as it was when the first went down, and who wants
// to hear when the last comes up. A selection made by a gesture is only acted on once the gesture ends.
const down = new Set<number>();
let boardAtDown: XElement[] = [];
const onRelease = new Set<() => void>();
let tracking = false;
function track() {
  if (tracking) return;
  tracking = true;
  window.addEventListener(
    'pointerdown',
    (e) => {
      if (!down.size) boardAtDown = useStore.getState().elements;
      down.add(e.pointerId);
    },
    true,
  );
  const up = (e: PointerEvent) => {
    down.delete(e.pointerId);
    if (down.size) return;
    for (const f of [...onRelease]) f();
  };
  window.addEventListener('pointerup', up, true);
  window.addEventListener('pointercancel', up, true);
}

const sameBounds = (a: Bounds | null, b: Bounds | null) => !!a && !!b && a.minX === b.minX && a.minY === b.minY && a.maxX === b.maxX && a.maxY === b.maxY;

/** A CSS length resolved to pixels, measured with a throwaway element. */
function cssPx(prop: 'top' | 'bottom', value: string): number {
  const probe = document.createElement('div');
  probe.style.cssText = `position:fixed;visibility:hidden;pointer-events:none;height:0;${prop}:${value}`;
  document.body.appendChild(probe);
  const r = probe.getBoundingClientRect();
  probe.remove();
  return prop === 'top' ? r.top : window.innerHeight - r.bottom;
}

/** The part of the window the bars leave free for the board. */
function freeArea(): ScreenRect {
  return {
    left: 0,
    right: window.innerWidth,
    top: cssPx('top', 'var(--below-bar)'),
    bottom: window.innerHeight - cssPx('bottom', 'calc(var(--edge-bottom) + var(--bottom-left-h, var(--bar)))'),
  };
}

/** Pans the board so the selection sits beside the panel rather than under it. */
function clear(panel: HTMLElement, ids: string[]) {
  const s = useStore.getState();
  const b = getCommonBounds(s.elements.filter((e) => ids.includes(e.id)));
  if (!b) return;
  const v = s.viewport;
  const sel = { left: b.minX * v.zoom + v.x, right: b.maxX * v.zoom + v.x, top: b.minY * v.zoom + v.y, bottom: b.maxY * v.zoom + v.y };
  const move = panelClearance(sel, panel.getBoundingClientRect(), freeArea());
  if (!move) return;
  // the person can take over: a wheel or a touch on the board stops the nudge where it is
  const stop = () => cancelViewportAnimation();
  window.addEventListener('wheel', stop, { once: true, capture: true });
  window.addEventListener('pointerdown', stop, { once: true, capture: true });
  void animateViewport({ ...v, x: v.x + move.dx, y: v.y + move.dy }, CLEARANCE_MS, easeOut).finally(() => {
    window.removeEventListener('wheel', stop, true);
    window.removeEventListener('pointerdown', stop, true);
  });
}

/**
 * When the panel at `ref` appears for a selection, or the selection changes while it shows, and the
 * selection sits under it, pans the board just enough to bring the selection out beside it.
 *
 * Left alone: a selection the person is still making (a marquee, a press that becomes a drag), one the
 * gesture moved, resized or drew, and the board while something else is already moving it (Find, Frames).
 * The board stays where it is when the panel closes: moving it back would shift what the person just
 * edited out from under their eyes.
 */
export function usePanelClearance(ref: RefObject<HTMLElement | null>, open: boolean, selectedIds: string[]) {
  const key = selectedIds.join(',');
  useEffect(() => {
    if (!open || !key) return;
    track();
    const ids = key.split(',');
    const boundsNow = () => getCommonBounds(useStore.getState().elements.filter((e) => ids.includes(e.id)));
    const run = () => {
      if (ref.current && !isViewportAnimating()) clear(ref.current, ids);
    };
    if (!down.size) {
      run();
      return;
    }
    // mid-gesture: wait for it to end, then act only if it was a plain pick
    const board = boardAtDown;
    const before = boundsNow();
    const release = () => {
      onRelease.delete(release);
      const existed = ids.every((id) => board.some((e) => e.id === id));
      if (existed && sameBounds(before, boundsNow())) run();
    };
    onRelease.add(release);
    return () => {
      onRelease.delete(release);
    };
  }, [ref, open, key]);
}
