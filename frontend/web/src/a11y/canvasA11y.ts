import type React from 'react';
import { useStore } from '../store/store';
import type { ElementType, ToolType, XElement } from '../types';
import { createElement, fitTextElement, isLinear } from '../lib/element';
import { placeLegend } from '../lib/legendActions';
import { getElementBounds } from '../lib/geometry';
import { viewportCenterWorld } from '../lib/insert';
import { canQuickConnect, connect, type Direction } from '../lib/quick';
import { announce } from './announce';
import { t, type TKey } from '../i18n';

/**
 * Keyboard and screen-reader access to the canvas (WCAG 2.1.1, 2.5.7, 4.1.2, 4.1.3).
 * The canvas is one focusable "application" region. While it has focus:
 *  - Tab / Shift+Tab select the next / previous element in reading order (top to bottom, left to
 *    right); past the last one, Tab leaves the canvas, so focus is never trapped,
 *  - with a shape tool picked and nothing selected, Enter places that shape in the middle of the view,
 *  - the selection is announced with its kind, label, position and size.
 * Anywhere outside text fields:
 *  - arrow keys move the selection (Shift: 10px) — existing shortcuts,
 *  - ⌘/Ctrl+arrow keys resize it (Shift: 10px),
 *  - Alt+arrow adds a connected shape (existing); Alt+Shift+arrow connects to the nearest shape that way.
 */

const KIND: Record<ElementType, TKey> = {
  rectangle: 'a11y.kindRectangle',
  diamond: 'a11y.kindDiamond',
  ellipse: 'a11y.kindEllipse',
  cylinder: 'a11y.kindDatabase',
  triangle: 'a11y.kindTriangle',
  arrow: 'a11y.kindArrow',
  line: 'a11y.kindLine',
  freedraw: 'a11y.kindDrawing',
  text: 'a11y.kindText',
  sticky: 'a11y.kindSticky',
  frame: 'a11y.kindFrame',
  icon: 'a11y.kindIcon',
  image: 'a11y.kindImage',
  table: 'a11y.kindTable',
  legend: 'a11y.kindLegend',
};

export const kindName = (el: XElement) => (KIND[el.type] ? t(KIND[el.type]) : el.type);

/** The text a person would read on the element, if any. */
export function labelOf(el: XElement): string {
  const text = (el.type === 'frame' ? el.name : el.text)?.replace(/\s+/g, ' ').trim();
  if (text) return text;
  if (el.type === 'icon' && el.icon?.id) return el.icon.id.split(':').pop()!.replace(/[-_]/g, ' ');
  return '';
}

/**
 * Elements in reading order: rows from top to bottom, left to right within a row (elements whose
 * tops are within 24px share a row). Frames come before what's inside them; connectors come last.
 */
export function readingOrder(elements: XElement[]): XElement[] {
  const ROW = 24;
  const items = elements.map((el, i) => ({ el, i, b: getElementBounds(el) }));
  const sortRows = (list: typeof items) => {
    const byTop = [...list].sort((p, q) => p.b.minY - q.b.minY || p.i - q.i);
    const rows: (typeof items)[] = [];
    for (const it of byTop) {
      const row = rows[rows.length - 1];
      if (row && it.b.minY - row[0].b.minY < ROW) row.push(it);
      else rows.push([it]);
    }
    const frameFirst = (x: XElement) => (x.type === 'frame' ? 0 : 1);
    return rows.flatMap((row) => row.sort((p, q) => frameFirst(p.el) - frameFirst(q.el) || p.b.minX - q.b.minX || p.i - q.i)).map((x) => x.el);
  };
  return [...sortRows(items.filter((x) => !isLinear(x.el))), ...sortRows(items.filter((x) => isLinear(x.el)))];
}

const named = (el: XElement | undefined) => (el ? (labelOf(el) ? t('a11y.named', { kind: kindName(el), label: labelOf(el) }) : kindName(el)) : t('a11y.nothing'));

const where = (b: { minX: number; minY: number }) => t('a11y.at', { x: Math.round(b.minX), y: Math.round(b.minY) });
const size = (b: { minX: number; minY: number; maxX: number; maxY: number }) => t('a11y.size', { w: Math.round(b.maxX - b.minX), h: Math.round(b.maxY - b.minY) });

/** One sentence describing an element for screen readers. */
export function describe(el: XElement, elements: XElement[]): string {
  const parts = [named(el)];
  if (isLinear(el)) {
    const from = elements.find((e) => e.id === el.startBinding?.elementId);
    const to = elements.find((e) => e.id === el.endBinding?.elementId);
    if (from || to) parts.push(t('a11y.fromTo', { from: named(from), to: named(to) }));
  } else {
    const b = getElementBounds(el);
    parts.push(where(b), size(b));
    const links = elements.filter((e) => isLinear(e) && (e.startBinding?.elementId === el.id || e.endBinding?.elementId === el.id)).length;
    if (links) parts.push(t('a11y.connections', { count: links }));
  }
  if (el.locked) parts.push(t('a11y.locked'));
  return parts.join(', ');
}

/** What's announced for the current selection. */
export function describeSelection(elements: XElement[], selectedIds: string[]): string {
  if (!selectedIds.length) return t('a11y.nothingSelected');
  if (selectedIds.length > 1) return t('a11y.manySelected', { count: selectedIds.length });
  const el = elements.find((e) => e.id === selectedIds[0]);
  if (!el) return t('a11y.nothingSelected');
  const order = readingOrder(elements);
  return `${describe(el, elements)}. ${t('a11y.position', { n: order.indexOf(el) + 1, total: order.length })}.`;
}

/** The element Tab (dir 1) or Shift+Tab (dir -1) moves to, or null to leave the canvas / clear. */
export function step(elements: XElement[], selectedIds: string[], dir: 1 | -1): XElement | null {
  const order = readingOrder(elements);
  if (!order.length) return null;
  if (!selectedIds.length) return dir === 1 ? order[0] : null;
  const indexes = selectedIds.map((id) => order.findIndex((e) => e.id === id)).filter((i) => i >= 0);
  const at = dir === 1 ? Math.max(...indexes) : Math.min(...indexes);
  return order[at + dir] ?? null;
}

/** Nearest element whose centre lies in `dir` from `from` (within a 45° cone), for keyboard connecting. */
export function nearestInDirection(from: XElement, elements: XElement[], dir: Direction): XElement | null {
  const c = (el: XElement) => {
    const b = getElementBounds(el);
    return [(b.minX + b.maxX) / 2, (b.minY + b.maxY) / 2];
  };
  const [x0, y0] = c(from);
  let best: XElement | null = null;
  let bestD = Infinity;
  for (const el of elements) {
    if (el.id === from.id || isLinear(el) || el.type === 'frame' || el.type === 'freedraw') continue;
    const [x, y] = c(el);
    const dx = x - x0;
    const dy = y - y0;
    const along = dir === 'right' ? dx : dir === 'left' ? -dx : dir === 'down' ? dy : -dy;
    const across = dir === 'right' || dir === 'left' ? Math.abs(dy) : Math.abs(dx);
    if (along <= 0 || across > along) continue;
    const d = Math.hypot(dx, dy);
    if (d < bestD) [best, bestD] = [el, d];
  }
  return best;
}

/** Tools that Enter can place without dragging, with their default size. */
const PLACEABLE: Partial<Record<ToolType, [number, number]>> = {
  rectangle: [160, 80],
  diamond: [150, 110],
  ellipse: [150, 90],
  cylinder: [110, 120],
  sticky: [180, 160],
  table: [360, 120],
  legend: [200, 160],
  text: [120, 30],
  frame: [480, 320],
};

export const canPlace = (tool: ToolType) => tool in PLACEABLE;

/** Places the current tool's shape in the middle of the view (the keyboard alternative to dragging). */
export function placeShape(): XElement | null {
  const s = useStore.getState();
  const size = PLACEABLE[s.tool];
  if (!size) return null;
  if (s.tool === 'legend') return placeLegend();
  const type = s.tool as ElementType;
  const [cx, cy] = viewportCenterWorld();
  // nudge down-right while the spot is taken, so repeated Enter doesn't stack shapes exactly
  let [x, y] = [cx - size[0] / 2, cy - size[1] / 2];
  while (s.elements.some((e) => Math.abs(e.x - x) < 1 && Math.abs(e.y - y) < 1)) [x, y] = [x + 24, y + 24];
  let el = createElement(type, { x, y, width: size[0], height: size[1] }, s.style);
  if (type === 'text') el = fitTextElement({ ...el, text: '' });
  s.addElements([el]);
  s.set({ tool: s.toolLocked ? s.tool : 'selection', editingId: type === 'text' ? el.id : null });
  return el;
}

/** Resizes the selection by dw × dh (keyboard alternative to dragging a handle). */
export function resizeSelection(dw: number, dh: number) {
  const s = useStore.getState();
  const ids = s.selectedIds.filter((id) => {
    const el = s.elements.find((e) => e.id === id);
    return el && !el.locked && !isLinear(el) && el.type !== 'freedraw';
  });
  if (!ids.length) return;
  s.record();
  // updateElements also keeps connected arrows attached
  s.updateElements(ids, (el) => ({ width: Math.max(4, el.width + dw), height: Math.max(4, el.height + dh) }));
}

/** Connects the single selected shape to the nearest one in `dir`; announces the result. */
export function connectTowards(dir: Direction): boolean {
  const s = useStore.getState();
  const from = s.elements.find((e) => e.id === s.selectedIds[0]);
  if (s.selectedIds.length !== 1 || !canQuickConnect(from)) return false;
  const to = nearestInDirection(from, s.elements, dir);
  if (!to) {
    announce(t('a11y.noShape'));
    return true;
  }
  connect(from.id, to.id, dir);
  // keep the source selected so several connections can be made in a row
  useStore.getState().set({ selectedIds: [from.id] });
  announce(t('a11y.connected', { from: named(from), to: named(to) }));
  return true;
}

const DIR: Record<string, Direction> = { ArrowRight: 'right', ArrowLeft: 'left', ArrowUp: 'up', ArrowDown: 'down' };

/**
 * Keys handled anywhere outside text fields, before the app's shortcuts: resize and connect.
 * Returns true when the key was used.
 */
export function onGlobalCanvasKey(e: KeyboardEvent): boolean {
  const dir = DIR[e.key];
  if (!dir) return false;
  const s = useStore.getState();
  if (!s.selectedIds.length || s.editingId) return false;
  if ((e.metaKey || e.ctrlKey) && !e.altKey) {
    const step = e.shiftKey ? 10 : 1;
    const dw = dir === 'right' ? step : dir === 'left' ? -step : 0;
    const dh = dir === 'down' ? step : dir === 'up' ? -step : 0;
    e.preventDefault();
    resizeSelection(dw, dh);
    announceSelection('resize');
    return true;
  }
  if (e.altKey && e.shiftKey && !(e.metaKey || e.ctrlKey)) {
    e.preventDefault();
    return connectTowards(dir);
  }
  return false;
}

/** Announces the selection; after a move or resize only the new geometry is read. */
export function announceSelection(reason: 'select' | 'move' | 'resize' = 'select') {
  const s = useStore.getState();
  const el = s.selectedIds.length === 1 ? s.elements.find((e) => e.id === s.selectedIds[0]) : undefined;
  if (reason !== 'select' && el && !isLinear(el)) {
    const b = getElementBounds(el);
    return announce(reason === 'move' ? where(b) : size(b), 250);
  }
  announce(describeSelection(s.elements, s.selectedIds));
}

/** Instructions read when the canvas takes focus (its aria-describedby). */
export const canvasHelp = () => t('a11y.canvasHelp');

/** Keys the focused canvas handles itself: Tab through elements, Enter to place a shape. */
export function onCanvasKeyDown(e: React.KeyboardEvent<HTMLElement>) {
  if (e.target !== e.currentTarget || e.altKey || e.metaKey || e.ctrlKey) return;
  const s = useStore.getState();
  if (s.editingId || s.presenting !== null) return;
  if (e.key === 'Tab') {
    const next = step(s.elements, s.selectedIds, e.shiftKey ? -1 : 1);
    if (next) {
      e.preventDefault();
      s.set({ selectedIds: [next.id], tool: 'selection' });
      revealElement(next);
    } else if (s.selectedIds.length && e.shiftKey) {
      // before the first element: clear the selection; the next Shift+Tab leaves the canvas
      e.preventDefault();
      s.set({ selectedIds: [] });
    } else if (s.selectedIds.length) {
      // past the last element: let Tab move focus on, out of the canvas
      s.set({ selectedIds: [] });
    }
    return;
  }
  // nothing selected: arrow keys pan the view (Shift for bigger steps)
  if (DIR[e.key] && !s.selectedIds.length) {
    e.preventDefault();
    const d = e.shiftKey ? 200 : 40;
    const dir = DIR[e.key];
    s.setViewport({ x: s.viewport.x + (dir === 'left' ? d : dir === 'right' ? -d : 0), y: s.viewport.y + (dir === 'up' ? d : dir === 'down' ? -d : 0) });
    return;
  }
  if (e.key === 'Enter' && !s.selectedIds.length && canPlace(s.tool)) {
    e.preventDefault();
    // stop the app's Enter shortcut (edit label) from also seeing this key
    e.stopPropagation();
    placeShape();
  }
}

/** Pans the view so a keyboard-selected element is on screen (WCAG 2.4.11: focus not obscured). */
export function revealElement(el: XElement) {
  const s = useStore.getState();
  const b = getElementBounds(el);
  const z = s.viewport.zoom;
  const margin = 120;
  const [left, top] = [b.minX * z + s.viewport.x, b.minY * z + s.viewport.y];
  const [right, bottom] = [b.maxX * z + s.viewport.x, b.maxY * z + s.viewport.y];
  let { x, y } = s.viewport;
  if (left < margin) x += margin - left;
  else if (right > innerWidth - margin) x -= Math.min(right - (innerWidth - margin), left - margin);
  if (top < margin) y += margin - top;
  else if (bottom > innerHeight - margin) y -= Math.min(bottom - (innerHeight - margin), top - margin);
  if (x !== s.viewport.x || y !== s.viewport.y) s.setViewport({ x, y });
}

let watching = false;

/**
 * Announces selection changes while the canvas or the elements list has focus, so screen-reader
 * users hear what Tab, a click or a new shape selected. Call once.
 */
export function watchSelection() {
  if (watching) return;
  watching = true;
  useStore.subscribe((s, prev) => {
    if (s.selectedIds === prev.selectedIds || s.editingId) return;
    const where = document.activeElement;
    if (!where?.closest('.canvas-container, .elements-panel')) return;
    announceSelection('select');
  });
}

/** Test hook (development builds only) used by the end-to-end tests. */
if (import.meta.env.DEV && typeof window !== 'undefined') {
  (window as unknown as { __xd: unknown }).__xd = {
    selected: () => {
      const s = useStore.getState();
      return s.elements.find((e) => e.id === s.selectedIds[0]) ?? null;
    },
    count: (type: string) => useStore.getState().elements.filter((e) => e.type === type).length,
  };
}
