import { useLayoutEffect, type RefObject } from 'react';

/**
 * Keeps menus and popovers inside the visible screen: inside the safe areas (notch, rounded corners,
 * home indicator) and above the on-screen keyboard. Each popover is placed by its own CSS; this only
 * nudges it back when that placement runs off an edge, and caps its height (it scrolls) when it is
 * taller than the room there is.
 */

/** Gap kept between a popover and the edge of the safe area. */
export const POPOVER_MARGIN = 8;

// insets only change with the window (a rotation, a resize) or the direction, so they are measured once
// and kept until then: a popover that follows the board re-fits on every frame of a pan
const measured = new Map<string, Box & { key: string }>();
const cacheKey = () => `${window.innerWidth}x${window.innerHeight} ${document.documentElement.dir} ${document.documentElement.style.cssText}`;

/** Resolves four CSS lengths (which may use env() and custom properties) through a probe element. */
function measure(name: string, padding: string): Box {
  const key = cacheKey();
  const hit = measured.get(name);
  if (hit && hit.key === key) return hit;
  const probe = document.createElement('div');
  probe.style.cssText = `position:fixed;visibility:hidden;pointer-events:none;inset:0;padding:${padding}`;
  document.body.appendChild(probe);
  const cs = getComputedStyle(probe);
  const box = { top: parseFloat(cs.paddingTop) || 0, right: parseFloat(cs.paddingRight) || 0, bottom: parseFloat(cs.paddingBottom) || 0, left: parseFloat(cs.paddingLeft) || 0, key };
  probe.remove();
  measured.set(name, box);
  return box;
}

export interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/**
 * The safe area in viewport coordinates: the visual viewport (the part of the page not covered by
 * the on-screen keyboard or a pinch zoom) less the device's safe-area insets. The insets come from
 * the --safe-* properties in index.css, read through a probe element so `env()` is resolved.
 */
export function safeBox(): Box {
  const inset = measure('safe', 'var(--safe-top,0px) var(--safe-right,0px) var(--safe-bottom,0px) var(--safe-left,0px)');
  const vv = window.visualViewport;
  const vLeft = vv?.offsetLeft ?? 0;
  const vTop = vv?.offsetTop ?? 0;
  const vWidth = vv?.width ?? window.innerWidth;
  const vHeight = vv?.height ?? window.innerHeight;
  return {
    left: Math.max(inset.left, vLeft),
    top: Math.max(inset.top, vTop),
    right: Math.min(window.innerWidth - inset.right, vLeft + vWidth),
    bottom: Math.min(window.innerHeight - inset.bottom, vTop + vHeight),
  };
}

/** The margins the floating bars keep from each screen edge (--edge-* in index.css: the safe areas plus a gap). */
export function edgeInsets(): Box {
  return measure('edge', 'var(--edge-top,12px) var(--edge-right,12px) var(--edge-bottom,12px) var(--edge-left,12px)');
}

/** A popover shorter than this is moved rather than squeezed into the room on its own side. */
const MIN_SCROLL_HEIGHT = 240;

/**
 * Where a popover goes, given where its CSS put it (`rect`) and the room there is (`view`): the
 * shift (dx, dy) that brings it inside, and the height to cap it at when it can't fit whole. Pure,
 * so it can be tested without a browser.
 */
export function fitBox(rect: Box, view: Box, margin = POPOVER_MARGIN, rtl = false): { dx: number; dy: number; maxHeight: number | null } {
  const minX = view.left + margin;
  const maxX = view.right - margin;
  const minY = view.top + margin;
  const maxY = view.bottom - margin;
  const height = rect.bottom - rect.top;
  const width = rect.right - rect.left;
  let dx = 0;
  if (rect.right > maxX) dx = maxX - rect.right;
  if (rect.left + dx < minX) dx = minX - rect.left;
  // wider than the screen: start at the start edge (inline start, so the text's start shows)
  if (width > maxX - minX && rtl) dx = maxX - rect.right;

  let dy = 0;
  let maxHeight: number | null = null;
  if (rect.bottom > maxY) {
    const below = maxY - rect.top; // room on the side it opens to
    if (below >= Math.min(height, MIN_SCROLL_HEIGHT)) maxHeight = below;
    else if (height <= maxY - minY) dy = maxY - rect.bottom;
    else {
      dy = minY - rect.top;
      maxHeight = maxY - minY;
    }
  } else if (rect.top < minY) {
    const above = rect.bottom - minY; // opening upwards: the room above its foot
    // anchored by its foot (it opens upwards): capping its height trims the top, the foot stays
    if (above >= Math.min(height, MIN_SCROLL_HEIGHT)) maxHeight = above;
    else if (height <= maxY - minY) dy = minY - rect.top;
    else {
      dy = minY - rect.top;
      maxHeight = maxY - minY;
    }
  }
  return { dx: Math.round(dx), dy: Math.round(dy), maxHeight: maxHeight === null ? null : Math.floor(maxHeight) };
}

/** Moves (and if need be caps) one element so it lies inside the safe, visible part of the screen. */
export function fitInViewport(el: HTMLElement, margin = POPOVER_MARGIN) {
  el.style.translate = '';
  el.style.maxHeight = '';
  const r = el.getBoundingClientRect();
  if (!r.width && !r.height) return;
  const view = safeBox();
  const rtl = document.documentElement.dir === 'rtl';
  let { dx, dy, maxHeight } = fitBox(r, view, margin, rtl);
  if (maxHeight !== null && maxHeight < r.height) {
    el.style.maxHeight = `${maxHeight}px`;
    if (getComputedStyle(el).overflowY === 'visible') el.style.overflowY = 'auto';
    // which edge stays put depends on how its CSS anchors it: measure again, then only move it
    ({ dx, dy } = fitBox(el.getBoundingClientRect(), view, margin, rtl));
  }
  if (dx || dy) el.style.translate = `${dx}px ${dy}px`;
}

/**
 * Keeps the popover in `ref` on screen while it is open: when it opens, when its content changes
 * size, and when the window, the on-screen keyboard or a rotation changes the room there is.
 */
export function useFitInViewport(ref: RefObject<HTMLElement | null>, open = true, deps: unknown[] = []) {
  useLayoutEffect(() => {
    const el = ref.current;
    if (!open || !el) return;
    let frame = 0;
    const fit = () => fitInViewport(el);
    const later = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(fit);
    };
    fit();
    const ro = new ResizeObserver(later);
    ro.observe(el);
    window.addEventListener('resize', later);
    window.visualViewport?.addEventListener('resize', later);
    window.visualViewport?.addEventListener('scroll', later);
    return () => {
      cancelAnimationFrame(frame);
      ro.disconnect();
      window.removeEventListener('resize', later);
      window.visualViewport?.removeEventListener('resize', later);
      window.visualViewport?.removeEventListener('scroll', later);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, ...deps]);
}
