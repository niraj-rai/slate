/**
 * From a recognised stroke to a board element: the shape keeps the ink's colour, width, opacity and
 * group, takes the style panel's fill and sloppiness like a shape drawn with its own tool, and an
 * arrow drawn from or onto a shape attaches to it.
 */
import type { Point, StyleDefaults, XElement } from '../types';
import { absolutePoints, createElement } from './element';
import { bindingAt, findBindTarget } from './geometry';
import { recogniseStroke, type RecognisedShape } from './shapeRecognition';

/** Strokes smaller than this on screen (px across) stay ink, at any zoom. */
const MIN_SCREEN_SIZE = 14;

interface Context {
  /** The style panel's settings: what a shape drawn with its own tool would get. */
  style: StyleDefaults;
  /** The board, for arrows that start or end on a shape. */
  elements: XElement[];
  zoom: number;
}

/** A pen stroke with its points measured from its top-left corner, as a finished stroke has them. */
export function tidyStroke(el: XElement): XElement {
  if (!el.points?.length) return el;
  const minX = Math.min(...el.points.map((p) => p[0]));
  const minY = Math.min(...el.points.map((p) => p[1]));
  if (!minX && !minY) return el;
  return { ...el, x: el.x + minX, y: el.y + minY, points: el.points.map(([x, y]) => [x - minX, y - minY] as Point) };
}

/** The element a recognised shape becomes, in place of `ink`. */
export function shapeFromStroke(ink: XElement, shape: RecognisedShape, { style, elements, zoom }: Context): XElement {
  const keep: Partial<XElement> = { strokeColor: ink.strokeColor, strokeWidth: ink.strokeWidth, opacity: ink.opacity, groupIds: ink.groupIds };
  if (!('start' in shape)) return createElement(shape.kind, { ...keep, x: shape.x, y: shape.y, width: shape.width, height: shape.height, angle: shape.angle, strokeStyle: 'solid' }, style);
  const [a, b] = [shape.start, shape.end];
  const d: Point = [b[0] - a[0], b[1] - a[1]];
  const props: Partial<XElement> = { ...keep, x: a[0], y: a[1], points: [[0, 0], d], width: Math.abs(d[0]), height: Math.abs(d[1]), routing: 'straight' };
  if (shape.kind === 'line') return createElement('line', { ...props, strokeStyle: 'solid' }, style);
  // the head goes where it was drawn, whatever the style panel's arrowheads are
  const exclude = new Set([ink.id]);
  const from = findBindTarget(elements, a, zoom, exclude);
  const to = findBindTarget(elements, b, zoom, exclude);
  return createElement(
    'arrow',
    {
      ...props,
      strokeStyle: 'solid',
      startArrowhead: 'none',
      endArrowhead: style.endArrowhead !== 'none' ? style.endArrowhead : 'arrow',
      startBinding: from ? bindingAt(from, a, zoom) : null,
      endBinding: to && to !== from ? bindingAt(to, b, zoom) : null,
    },
    style,
  );
}

/** The shape a pen stroke on the board was meant to be, as an element ready to take its place; null keeps the ink. */
export function inkToShape(ink: XElement, ctx: Context): XElement | null {
  if (ink.type !== 'freedraw' || !ink.points || ink.points.length < 3) return null;
  const shape = recogniseStroke(absolutePoints(ink), { minSize: MIN_SCREEN_SIZE / ctx.zoom });
  return shape ? shapeFromStroke(ink, shape, ctx) : null;
}

/** Strokes smaller than this on screen (px across) snap only when held still, so handwriting stays ink. */
const LIFT_MIN_SCREEN_SIZE = 40;

/**
 * Whether a recognised stroke snaps when the pen is simply lifted (not held still): a closed shape or
 * an arrow that is big enough on screen. A plain line doesn't (a dash or the stroke of a letter).
 */
export function snapsOnLift(shape: XElement, zoom: number): boolean {
  if (shape.type === 'line') return false;
  return Math.max(shape.width, shape.height) * zoom >= LIFT_MIN_SCREEN_SIZE;
}
