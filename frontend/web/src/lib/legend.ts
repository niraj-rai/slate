import { nanoid } from 'nanoid';
import type { IconData, LegendData, LegendItem, LegendMarker, StrokeStyle, XElement } from '../types';
import { t, type TKey } from '../i18n';

/** Most items a legend holds, and the longest name, description and title. */
export const LEGEND_LIMITS = { items: 40, name: 200, desc: 1000, title: 200 } as const;
/** Items a generated legend starts with at most: the most used styles first. */
export const GENERATED_MAX = 12;

export const MARKERS: LegendMarker[] = ['swatch', 'dot', 'rectangle', 'ellipse', 'diamond', 'triangle', 'cylinder', 'sticky', 'line', 'icon'];
const SHAPE_MARKERS = new Set<LegendMarker>(['rectangle', 'ellipse', 'diamond', 'triangle', 'cylinder', 'sticky']);
export const isShapeMarker = (m: LegendMarker) => SHAPE_MARKERS.has(m);

export const MARKER_NAMES: Record<LegendMarker, TKey> = {
  swatch: 'legend.markerSwatch',
  dot: 'legend.markerDot',
  rectangle: 'legend.markerRectangle',
  ellipse: 'legend.markerEllipse',
  diamond: 'legend.markerDiamond',
  triangle: 'legend.markerTriangle',
  cylinder: 'legend.markerCylinder',
  sticky: 'legend.markerSticky',
  line: 'legend.markerLine',
  icon: 'legend.markerIcon',
};

export const legendItem = (marker: LegendMarker, name: string, rest: Partial<Omit<LegendItem, 'id' | 'marker' | 'name'>> = {}): LegendItem => ({ id: nanoid(8), marker, name, ...rest });

/** A legend's data when its parts are usable (a file can hold anything), else an empty legend. */
export function usableLegend(d: XElement['legend']): LegendData {
  if (!d || typeof d !== 'object' || !Array.isArray(d.items)) return { items: [], layout: 'vertical', detail: 'compact', boxed: true };
  const items = d.items.filter((i) => i && typeof i === 'object' && typeof i.name === 'string' && MARKERS.includes(i.marker));
  return {
    items,
    ...(typeof d.title === 'string' && d.title ? { title: d.title } : {}),
    layout: d.layout === 'horizontal' ? 'horizontal' : 'vertical',
    detail: d.detail === 'detailed' ? 'detailed' : 'compact',
    boxed: d.boxed !== false,
  };
}

/** The legend as plain text (title, then "name: description" per item), kept in `text` for search, screen readers and Copilot. */
export function legendToPlain(d: LegendData): string {
  const lines = d.items.map((i) => (i.desc && d.detail === 'detailed' ? `${i.name}: ${i.desc}` : i.name));
  return [...(d.title ? [d.title] : []), ...lines].join('\n');
}

/** A patch that sets a legend's data and the plain text that goes with it. */
export const legendPatch = (d: LegendData): Pick<XElement, 'legend' | 'text'> => ({ legend: d, text: legendToPlain(d) });

/** Items for a legend on an empty board: one of each kind of indicator, to rename or remove. */
export function sampleItems(): LegendItem[] {
  return [
    legendItem('rectangle', t('legend.sampleProcess'), { fill: '#a5d8ff', stroke: '#1971c2', desc: t('legend.sampleProcessDesc') }),
    legendItem('diamond', t('legend.sampleDecision'), { fill: '#ffec99', stroke: '#e8590c', desc: t('legend.sampleDecisionDesc') }),
    legendItem('line', t('legend.sampleFlow'), { stroke: '#1e1e1e', dash: 'solid', head: true, desc: t('legend.sampleFlowDesc') }),
    legendItem('line', t('legend.sampleOptional'), { stroke: '#1e1e1e', dash: 'dashed', head: true, desc: t('legend.sampleOptionalDesc') }),
    legendItem('swatch', t('legend.sampleCritical'), { fill: '#ffc9c9', stroke: '#e03131', desc: t('legend.sampleCriticalDesc') }),
  ];
}

export function newLegendData(items: LegendItem[] = sampleItems(), over: Partial<LegendData> = {}): LegendData {
  return { items, title: t('legend.defaultTitle'), layout: 'vertical', detail: 'compact', boxed: true, ...over };
}

// ---------- editing ----------

export function addItem(d: LegendData, item: LegendItem = legendItem('swatch', t('legend.newItem'), { fill: '#b2f2bb', stroke: '#2f9e44' })): LegendData {
  if (d.items.length >= LEGEND_LIMITS.items) return d;
  return { ...d, items: [...d.items, item] };
}
export const removeItem = (d: LegendData, id: string): LegendData => ({ ...d, items: d.items.filter((i) => i.id !== id) });
export const updateItem = (d: LegendData, id: string, patch: Partial<LegendItem>): LegendData => ({ ...d, items: d.items.map((i) => (i.id === id ? { ...i, ...patch } : i)) });
/** Moves an item up (-1) or down (1); at either end nothing changes. */
export function moveItem(d: LegendData, id: string, by: -1 | 1): LegendData {
  const i = d.items.findIndex((x) => x.id === id);
  const j = i + by;
  if (i < 0 || j < 0 || j >= d.items.length) return d;
  const items = [...d.items];
  [items[i], items[j]] = [items[j], items[i]];
  return { ...d, items };
}

// ---------- generating from a diagram ----------

const SHAPE_TYPES = new Set(['rectangle', 'ellipse', 'diamond', 'triangle', 'cylinder', 'sticky']);
const norm = (c: string | undefined) => (c ?? '').trim().toLowerCase();
const LINE_NAMES: Record<StrokeStyle, [TKey, TKey]> = {
  solid: ['legend.genSolidLine', 'legend.genSolidArrow'],
  dashed: ['legend.genDashedLine', 'legend.genDashedArrow'],
  dotted: ['legend.genDottedLine', 'legend.genDottedArrow'],
};

interface Group {
  item: Omit<LegendItem, 'id' | 'name' | 'desc'>;
  base: string;
  labels: string[];
  count: number;
  order: number;
}

const labelOf = (e: XElement) => (e.text ?? '').replace(/\s+/g, ' ').trim();
const iconName = (icon: IconData) => (icon.id.split(':')[1] ?? icon.id).replace(/[-_]+/g, ' ').replace(/^\w/, (c) => c.toUpperCase());

/**
 * Legend items for the styles used in `elements`: one per kind of shape and colour, per line style
 * and colour, and per icon (in that order), the most used first. When every shape is the same kind and only the
 * colours differ, the colours alone are the items. Names are a start for the person to edit; the
 * description lists a few of the labels that use the style.
 */
export function generateLegendItems(elements: XElement[], max = GENERATED_MAX): LegendItem[] {
  const groups = new Map<string, Group>();
  const add = (key: string, make: () => Omit<Group, 'labels' | 'count' | 'order'>, label: string) => {
    let g = groups.get(key);
    if (!g) {
      g = { ...make(), labels: [], count: 0, order: groups.size };
      groups.set(key, g);
    }
    g.count++;
    if (label && g.labels.length < 3 && !g.labels.includes(label)) g.labels.push(label);
  };

  const shapes = elements.filter((e) => SHAPE_TYPES.has(e.type));
  // a diagram drawn in one kind of shape is told apart by colour
  const oneKind = new Set(shapes.map((e) => e.type)).size === 1;
  for (const e of shapes) {
    const fill = norm(e.backgroundColor) || 'transparent';
    const stroke = norm(e.strokeColor);
    const dash = e.strokeStyle === 'solid' ? undefined : e.strokeStyle;
    if (oneKind && fill !== 'transparent') {
      add(`c|${fill}`, () => ({ item: { marker: 'swatch', fill: e.backgroundColor, stroke: e.strokeColor }, base: t('legend.genColour') }), labelOf(e));
    } else {
      const marker = e.type as LegendMarker;
      add(`s|${e.type}|${fill}|${stroke}|${dash ?? ''}`, () => ({ item: { marker, fill: e.backgroundColor, stroke: e.strokeColor, ...(dash ? { dash } : {}) }, base: t(MARKER_NAMES[marker]) }), labelOf(e));
    }
  }
  for (const e of elements) {
    if (e.type === 'arrow' || e.type === 'line') {
      const head = (e.endArrowhead && e.endArrowhead !== 'none') || (e.startArrowhead && e.startArrowhead !== 'none') ? true : false;
      const dash = e.strokeStyle ?? 'solid';
      add(`l|${dash}|${head}|${norm(e.strokeColor)}`, () => ({ item: { marker: 'line', stroke: e.strokeColor, dash, head }, base: t(LINE_NAMES[dash][head ? 1 : 0]) }), labelOf(e));
    } else if (e.type === 'icon' && e.icon) {
      const icon = e.icon;
      add(`i|${icon.id}|${norm(e.strokeColor)}`, () => ({ item: { marker: 'icon', icon, stroke: e.strokeColor }, base: iconName(icon) }), labelOf(e));
    }
  }

  // shapes and colours first, then lines, then icons; within each, the most used first
  const rank = (g: Group) => (g.item.marker === 'line' ? 1 : g.item.marker === 'icon' ? 2 : 0);
  const list = [...groups.values()].sort((a, b) => rank(a) - rank(b) || b.count - a.count || a.order - b.order).slice(0, max);
  // the same name twice (two blues, two dashed lines in different colours) gets a number
  const totals = new Map<string, number>();
  list.forEach((g) => totals.set(g.base, (totals.get(g.base) ?? 0) + 1));
  const seen = new Map<string, number>();
  return list.map((g) => {
    const n = (seen.get(g.base) ?? 0) + 1;
    seen.set(g.base, n);
    const name = (totals.get(g.base) ?? 0) > 1 ? `${g.base} ${n}` : g.base;
    return legendItem(g.item.marker, name, { ...g.item, ...(g.labels.length ? { desc: t('legend.genExamples', { list: g.labels.join(', ') }) } : {}) });
  });
}

/** Elements a legend can be made from: everything but other legends, frames, text and pictures. */
export const legendSources = (elements: XElement[]) => elements.filter((e) => e.type !== 'legend' && e.type !== 'frame' && e.type !== 'text' && e.type !== 'image' && e.type !== 'freedraw' && e.type !== 'table');
