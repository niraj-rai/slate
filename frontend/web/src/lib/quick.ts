import type { Binding, ElementType, Point, XElement } from '../types';
import { useStore } from '../store/store';
import { createElement, isShape, normalizeLinear, styleInk } from './element';
import { boundsIntersect, getElementBounds, type Bounds } from './geometry';

/**
 * Quick diagramming (draw.io / Miro style): from a selected shape, add the next shape in a
 * direction already connected by an arrow, or connect it to an existing shape.
 */
export type Direction = 'right' | 'down' | 'left' | 'up';
export const DIRS: Direction[] = ['right', 'down', 'left', 'up'];
const GAP = 90;

/** Element types that get quick-connect handles. */
export function canQuickConnect(el: XElement | undefined): el is XElement {
  return !!el && !el.locked && (isShape(el) || el.type === 'sticky' || el.type === 'icon' || el.type === 'image' || el.type === 'text');
}

/** Shape types offered when creating the next shape. */
export const QUICK_SHAPES: { type: ElementType; label: string }[] = [
  { type: 'rectangle', label: 'Rectangle' },
  { type: 'ellipse', label: 'Ellipse' },
  { type: 'diamond', label: 'Decision' },
  { type: 'cylinder', label: 'Database' },
  { type: 'sticky', label: 'Sticky note' },
  { type: 'text', label: 'Text' },
];

const DEFAULT_SIZE: Partial<Record<ElementType, [number, number]>> = {
  rectangle: [160, 80],
  ellipse: [150, 90],
  diamond: [150, 110],
  cylinder: [110, 120],
  sticky: [180, 160],
  text: [120, 30],
};

/** Size and style for a new shape: copies the source when the type matches. */
function template(source: XElement, type: ElementType): Partial<XElement> {
  const same = source.type === type && type !== 'text' && type !== 'image' && type !== 'icon';
  const [w, h] = same ? [source.width, source.height] : DEFAULT_SIZE[type] ?? [160, 80];
  const keep = same
    ? {
        strokeColor: source.strokeColor,
        backgroundColor: source.backgroundColor,
        fillStyle: source.fillStyle,
        strokeWidth: source.strokeWidth,
        strokeStyle: source.strokeStyle,
        roughness: source.roughness,
        roundness: source.roundness,
        fontFamily: source.fontFamily,
        fontSize: source.fontSize,
      }
    : {};
  return { width: w, height: h, ...keep };
}

/** Where a new element of size w×h goes next to `b`, shifted sideways until it doesn't overlap anything. */
export function placeNext(b: Bounds, dir: Direction, w: number, h: number, others: XElement[]): Point {
  const cx = (b.minX + b.maxX) / 2;
  const cy = (b.minY + b.maxY) / 2;
  let x = dir === 'right' ? b.maxX + GAP : dir === 'left' ? b.minX - GAP - w : cx - w / 2;
  let y = dir === 'down' ? b.maxY + GAP : dir === 'up' ? b.minY - GAP - h : cy - h / 2;
  const obstacles = others.filter((e) => e.type !== 'arrow' && e.type !== 'line' && e.type !== 'frame').map(getElementBounds);
  const horizontal = dir === 'right' || dir === 'left';
  for (let i = 1; i <= 8; i++) {
    const box: Bounds = { minX: x - 10, minY: y - 10, maxX: x + w + 10, maxY: y + h + 10 };
    if (!obstacles.some((o) => boundsIntersect(o, box))) break;
    // alternate +/− offsets perpendicular to the direction
    const step = Math.ceil(i / 2) * (horizontal ? h + 40 : w + 40) * (i % 2 ? 1 : -1);
    if (horizontal) y = cy - h / 2 + step;
    else x = cx - w / 2 + step;
  }
  return [x, y];
}

/** Connection point in the middle of the side facing `dir`, and of the opposite side. */
const SIDE: Record<Direction, Point> = { right: [1, 0.5], down: [0.5, 1], left: [0, 0.5], up: [0.5, 0] };
const OPPOSITE: Record<Direction, Direction> = { right: 'left', down: 'up', left: 'right', up: 'down' };

/**
 * Arrow from `from` to `to`. With a direction, it leaves the side facing that way; the end attaches
 * to the facing side of the new shape, or wherever `endBinding` says.
 */
function connector(from: XElement, to: XElement, dir?: Direction, endBinding?: Binding): XElement {
  const s = useStore.getState().style;
  const a: Point = [from.x + from.width / 2, from.y + from.height / 2];
  const b: Point = [to.x + to.width / 2, to.y + to.height / 2];
  const el = createElement(
    'arrow',
    {
      startBinding: dir ? { elementId: from.id, anchor: SIDE[dir] } : { elementId: from.id },
      endBinding: endBinding ?? (dir ? { elementId: to.id, anchor: SIDE[OPPOSITE[dir]] } : { elementId: to.id }),
      roughness: from.roughness,
      strokeColor: styleInk(s),
      startArrowhead: 'none',
      endArrowhead: 'arrow',
    },
    s,
  );
  return { ...el, ...normalizeLinear(el, [a, b]) };
}

function newShape(source: XElement, type: ElementType, at: Point): XElement {
  const s = useStore.getState();
  const t = template(source, type);
  const el = createElement(type, { ...t, x: at[0], y: at[1] }, s.style);
  if (type === 'text') return { ...el, text: '' };
  return el;
}

/** Adds a connected shape next to `sourceId` and starts editing its label. */
export function addConnected(sourceId: string, dir: Direction, type?: ElementType) {
  const s = useStore.getState();
  const source = s.elements.find((e) => e.id === sourceId);
  if (!source) return;
  const kind = type ?? (source.type === 'icon' || source.type === 'image' ? 'rectangle' : source.type);
  const { width, height } = template(source, kind) as { width: number; height: number };
  const at = placeNext(getElementBounds(source), dir, width, height, s.elements);
  const shape = newShape(source, kind, at);
  s.addElements([shape, connector(source, shape, dir)], false);
  s.set({ selectedIds: [shape.id], editingId: shape.id, tool: 'selection' });
}

/** Creates a shape centred on a point and connects the source to it. */
export function addConnectedAt(sourceId: string, center: Point, type: ElementType, dir?: Direction) {
  const s = useStore.getState();
  const source = s.elements.find((e) => e.id === sourceId);
  if (!source) return;
  const { width, height } = template(source, type) as { width: number; height: number };
  const shape = newShape(source, type, [center[0] - width / 2, center[1] - height / 2]);
  s.addElements([shape, connector(source, shape, dir, { elementId: shape.id })], false);
  s.set({ selectedIds: [shape.id], editingId: shape.id, tool: 'selection' });
}

/** Connects two existing elements with an arrow, leaving `from` towards `dir` and ending as `endBinding` says. */
export function connect(fromId: string, toId: string, dir?: Direction, endBinding?: Binding) {
  const s = useStore.getState();
  const from = s.elements.find((e) => e.id === fromId);
  const to = s.elements.find((e) => e.id === toId);
  if (!from || !to || from.id === to.id) return;
  const arrow = connector(from, to, dir, endBinding);
  s.addElements([arrow], false);
  s.set({ selectedIds: [arrow.id], tool: 'selection' });
}

/** Changes the type of a shape in place (rectangle ⇄ ellipse ⇄ diamond ⇄ cylinder). */
export function changeShapeType(ids: string[], type: ElementType) {
  const s = useStore.getState();
  const shapes = s.elements.filter((e) => ids.includes(e.id) && isShape(e) && e.type !== type).map((e) => e.id);
  if (!shapes.length) return;
  s.record();
  // updateElements also re-attaches arrows to the new outline
  s.updateElements(shapes, { type });
}
