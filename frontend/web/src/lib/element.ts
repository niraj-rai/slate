import { nanoid } from 'nanoid';
import type { ElementType, Point, StyleDefaults, XElement } from '../types';
import { DEFAULT_STYLE } from './constants';
import { measureText } from './text';
import { separateCopies } from '../dsl/diagrams';
import { activeRich, newTableData, tableToPlain } from './richText';
import { fitTableShape, layoutRich } from '../render/richLayout';
import { fitLegend, naturalLegendWidth } from '../render/legendLayout';
import { fitNote } from '../render/labelSize';
import { legendToPlain, newLegendData } from './legend';

export const newId = () => nanoid(10);
export const randomSeed = () => Math.floor(Math.random() * 2 ** 31);

export function createElement(
  type: ElementType,
  props: Partial<XElement> = {},
  style: StyleDefaults = DEFAULT_STYLE,
): XElement {
  const isLinear = type === 'arrow' || type === 'line';
  const base: XElement = {
    id: newId(),
    type,
    x: 0,
    y: 0,
    width: 0,
    height: 0,
    angle: 0,
    strokeColor: style.strokeColor,
    backgroundColor: type === 'sticky' ? '#fff3bf' : style.backgroundColor,
    fillStyle: style.fillStyle,
    strokeWidth: style.strokeWidth,
    strokeStyle: style.strokeStyle,
    roughness: style.roughness,
    opacity: style.opacity,
    roundness: style.roundness,
    seed: randomSeed(),
    version: 1,
    locked: false,
    groupIds: [],
    text: '',
    fontSize: type === 'sticky' ? 20 : style.fontSize,
    fontFamily: style.fontFamily,
    textAlign: type === 'text' ? 'left' : style.textAlign,
    verticalAlign: 'middle',
  };
  // no stroke in the defaults: shapes are drawn without an outline and keep the ink for their label;
  // lines, freehand, icons and text are drawn in that ink
  if (style.strokeColor === NO_STROKE) {
    if (!canHaveNoStroke(type)) base.strokeColor = styleInk(style);
    else if (style.textColor) base.textColor = style.textColor;
  }
  if (isLinear) {
    base.points = [[0, 0]];
    base.startBinding = null;
    base.endBinding = null;
    base.startArrowhead = type === 'arrow' ? style.startArrowhead : 'none';
    base.endArrowhead = type === 'arrow' ? style.endArrowhead : 'none';
    base.routing = style.routing;
  }
  if (type === 'freedraw') {
    base.points = [[0, 0]];
    base.pressures = [];
  }
  if (type === 'table') {
    base.table = newTableData();
    base.text = tableToPlain(base.table.rows);
    base.fontSize = 16;
    base.roughness = 0;
    base.strokeWidth = 1;
    base.textAlign = 'left';
    base.verticalAlign = 'top';
  }
  if (type === 'legend') {
    // a legend's colours are its items' own: a box in the canvas's ink on white
    const legend = props.legend ?? newLegendData();
    const el: XElement = { ...base, fontSize: 16, roughness: 0, strokeWidth: 1, strokeStyle: 'solid', strokeColor: '#1e1e1e', backgroundColor: '#ffffff', textAlign: 'left', verticalAlign: 'top', ...props, legend, text: legendToPlain(legend) };
    if (!props.width || props.width < 5) el.width = naturalLegendWidth(el);
    return fitLegend(el);
  }
  if (type === 'frame') {
    base.name = 'Frame';
    base.strokeColor = '#868e96';
    base.backgroundColor = 'transparent';
    base.strokeWidth = 1;
    base.roughness = 0;
  }
  return { ...base, ...props };
}

/** Returns a new element with the patch applied and the version bumped. */
export function mutate(el: XElement, patch: Partial<XElement>): XElement {
  return { ...el, ...patch, version: el.version + 1 };
}

export function isLinear(el: XElement) {
  return el.type === 'arrow' || el.type === 'line';
}
export function isShape(el: XElement) {
  return el.type === 'rectangle' || el.type === 'ellipse' || el.type === 'diamond' || el.type === 'cylinder' || el.type === 'triangle';
}
/** The stroke colour that draws no outline. */
export const NO_STROKE = 'transparent';
/** Ink used for text when there is no stroke or text colour to take it from. */
export const FALLBACK_INK = '#1e1e1e';

/**
 * Elements whose stroke is an outline around something else (a fill, a note, cells, a label), so it can be
 * taken away and the element still shows. Lines, freehand, icons and text are their stroke: they keep one.
 */
export function canHaveNoStroke(type: XElement['type']) {
  return type === 'rectangle' || type === 'ellipse' || type === 'diamond' || type === 'cylinder' || type === 'triangle' || type === 'sticky' || type === 'frame' || type === 'table' || type === 'legend';
}

/** The ink to draw with in `style` when its stroke is none: the colour it had before, kept as its text colour. */
export function styleInk(style: Pick<StyleDefaults, 'strokeColor' | 'textColor'>) {
  return style.strokeColor === NO_STROKE ? (style.textColor ?? FALLBACK_INK) : style.strokeColor;
}

export function isBindable(el: XElement) {
  return isShape(el) || el.type === 'sticky' || el.type === 'text' || el.type === 'icon' || el.type === 'image' || el.type === 'frame' || el.type === 'table' || el.type === 'legend';
}
export function hasLabel(el: XElement) {
  return isShape(el) || el.type === 'sticky' || isLinear(el) || el.type === 'icon';
}

/** Re-normalises a linear element so its first point is at (0,0), updating x/y/width/height. */
export function normalizeLinear(_el: XElement, absPoints: Point[]): Partial<XElement> {
  const [x0, y0] = absPoints[0];
  const points = absPoints.map(([x, y]) => [x - x0, y - y0] as Point);
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  return {
    x: x0,
    y: y0,
    points,
    width: Math.max(...xs) - Math.min(...xs),
    height: Math.max(...ys) - Math.min(...ys),
  };
}

export function absolutePoints(el: XElement): Point[] {
  return (el.points ?? [[0, 0]]).map(([px, py]) => [el.x + px, el.y + py]);
}

/**
 * The same arrow or line pointing the other way: its points in reverse order (so an elbow or curved
 * route keeps its shape) and its ends' bindings swapped, so a connector bound A→B becomes B→A. The
 * arrowheads stay with the start and end, so they move to the other ends of the line: the arrow that
 * pointed at B now points at A. The label stays put: it sits at the middle of the line, which
 * reversing doesn't move.
 */
export function flipLinear(el: XElement): Partial<XElement> {
  return {
    ...normalizeLinear(el, absolutePoints(el).reverse()),
    startBinding: el.endBinding ?? null,
    endBinding: el.startBinding ?? null,
  };
}

/** Sizes a text box to its text, grows a table shape's rows to fit theirs and a note to fit what it holds. Other elements come back as they are. */
export function fitTextElement(el: XElement): XElement {
  if (el.type === 'table') return fitTableShape(el);
  if (el.type === 'sticky') return fitNote(el);
  if (el.type === 'legend') return fitLegend(el);
  if (el.type !== 'text') return el;
  const rich = activeRich(el);
  if (rich) {
    const l = layoutRich(rich, el, null);
    return { ...el, width: Math.ceil(l.width) + 4, height: Math.ceil(l.height) };
  }
  const m = measureText(el.text || ' ', el.fontSize, el.fontFamily, el);
  return { ...el, width: m.width, height: m.height };
}

export function duplicateElements(els: XElement[], offset = 20): XElement[] {
  const idMap = new Map<string, string>();
  const groupMap = new Map<string, string>();
  els.forEach((e) => idMap.set(e.id, newId()));
  const copies = els.map((e) => {
    const copy: XElement = {
      ...structuredClone(e),
      id: idMap.get(e.id)!,
      x: e.x + offset,
      y: e.y + offset,
      seed: randomSeed(),
      version: 1,
      groupIds: e.groupIds.map((g) => {
        if (!groupMap.has(g)) groupMap.set(g, newId());
        return groupMap.get(g)!;
      }),
    };
    // a copy keeps the side its ends are fixed to (anchor), joined to the copies of its shapes
    if (copy.startBinding) copy.startBinding = idMap.has(copy.startBinding.elementId) ? { ...copy.startBinding, elementId: idMap.get(copy.startBinding.elementId)! } : null;
    if (copy.endBinding) copy.endBinding = idMap.has(copy.endBinding.elementId) ? { ...copy.endBinding, elementId: idMap.get(copy.endBinding.elementId)! } : null;
    return copy;
  });
  // copies of a diagram are diagrams of their own
  return separateCopies(copies);
}

/** Sticky notes are top-aligned unless the user explicitly chose middle (older boards stored 'middle' by default). */
export function effectiveVAlign(el: XElement): 'top' | 'middle' | 'bottom' {
  if (el.type === 'sticky' && el.verticalAlign === 'middle' && el.meta?.valign !== 'middle') return 'top';
  return el.verticalAlign ?? 'middle';
}
