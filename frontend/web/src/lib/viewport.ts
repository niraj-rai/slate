import type { Viewport, XElement } from '../types';
import { getCommonBounds, type Bounds } from './geometry';
import { useStore } from '../store/store';
import { MAX_ZOOM, MIN_ZOOM } from './constants';

/** Viewport that fits `b` inside a screen area of w×h with padding. */
export function fitBounds(b: Bounds, w = window.innerWidth, h = window.innerHeight, pad = 40, maxZoom = MAX_ZOOM): Viewport {
  const bw = Math.max(1, b.maxX - b.minX);
  const bh = Math.max(1, b.maxY - b.minY);
  const zoom = Math.min(maxZoom, Math.max(MIN_ZOOM, Math.min((w - pad * 2) / bw, (h - pad * 2) / bh)));
  return { zoom, x: w / 2 - ((b.minX + b.maxX) / 2) * zoom, y: h / 2 - ((b.minY + b.maxY) / 2) * zoom };
}

let anim = 0;
/** The animation that is running, 0 when none is. */
let running = 0;
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
/** Ease-out (cubic): starts quickly and settles, for small nudges that answer something the person did. */
export const easeOut = (t: number) => 1 - (1 - t) ** 3;

/**
 * Smoothly moves the viewport to `target`. Zoom is interpolated in log space and the
 * world point at the screen centre is interpolated linearly, which avoids the swoop of
 * interpolating raw offsets.
 */
export function animateViewport(target: Viewport, ms = 450, easing: (t: number) => number = ease): Promise<void> {
  const start = { ...useStore.getState().viewport };
  const id = ++anim;
  running = 0;
  if (ms <= 0 || matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
    useStore.getState().setViewport(target);
    return Promise.resolve();
  }
  const cw = window.innerWidth / 2;
  const ch = window.innerHeight / 2;
  const c0 = [(cw - start.x) / start.zoom, (ch - start.y) / start.zoom];
  const c1 = [(cw - target.x) / target.zoom, (ch - target.y) / target.zoom];
  const t0 = performance.now();
  running = id;
  return new Promise((resolve) => {
    const step = (now: number) => {
      if (id !== anim) return resolve();
      const t = Math.min(1, (now - t0) / ms);
      const k = easing(t);
      const zoom = Math.exp(Math.log(start.zoom) + (Math.log(target.zoom) - Math.log(start.zoom)) * k);
      const wx = c0[0] + (c1[0] - c0[0]) * k;
      const wy = c0[1] + (c1[1] - c0[1]) * k;
      useStore.getState().setViewport(t === 1 ? target : { zoom, x: cw - wx * zoom, y: ch - wy * zoom });
      if (t < 1) requestAnimationFrame(step);
      else {
        if (running === id) running = 0;
        resolve();
      }
    };
    requestAnimationFrame(step);
  });
}

export function cancelViewportAnimation() {
  anim++;
  running = 0;
}

/** Whether animateViewport is moving the board right now (someone is taking the person somewhere). */
export const isViewportAnimating = () => running !== 0 && running === anim;

/** Fits the given elements (default: the whole board) in the window, below the top bar. */
export function zoomToFit(elements?: XElement[]) {
  const s = useStore.getState();
  const els = elements ?? s.elements;
  const b = getCommonBounds(els);
  if (!b) return s.setViewport({ x: window.innerWidth / 2, y: window.innerHeight / 2, zoom: 1 });
  const pad = 80;
  const w = window.innerWidth - pad * 2;
  const h = window.innerHeight - pad * 2 - 60;
  const zoom = Math.min(2, Math.max(0.1, Math.min(w / (b.maxX - b.minX || 1), h / (b.maxY - b.minY || 1))));
  s.setViewport({
    zoom,
    x: window.innerWidth / 2 - ((b.minX + b.maxX) / 2) * zoom,
    y: window.innerHeight / 2 + 30 - ((b.minY + b.maxY) / 2) * zoom,
  });
}

/**
 * Viewport that centres `b`: it keeps the current zoom when the element fits, zooms out when it
 * doesn't, and zooms in to 100% when the board is zoomed far out.
 */
export function viewportFor(b: Bounds, v: Viewport, w = window.innerWidth, h = window.innerHeight, pad = 80): Viewport {
  const bw = Math.max(1, b.maxX - b.minX);
  const bh = Math.max(1, b.maxY - b.minY);
  const fit = Math.min((w - pad * 2) / bw, (h - pad * 2) / bh);
  const zoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Math.min(fit, Math.max(v.zoom, 1))));
  return { zoom, x: w / 2 - ((b.minX + b.maxX) / 2) * zoom, y: h / 2 - ((b.minY + b.maxY) / 2) * zoom };
}
