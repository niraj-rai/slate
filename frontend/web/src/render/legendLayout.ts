import type { LegendData, LegendItem, XElement } from '../types';
import { LINE_HEIGHT } from '../lib/constants';
import { measureLine, wrapText } from '../lib/text';
import { usableLegend } from '../lib/legend';

type LegendEl = Pick<XElement, 'fontSize' | 'fontFamily' | 'width' | 'legend'>;

/** Sizes of a legend's parts for a font size: padding, indicators, gaps and the smaller description text. */
export function legendMetrics(fontSize: number, boxed: boolean) {
  const f = fontSize;
  return {
    pad: boxed ? Math.round(f * 0.8) : Math.round(f * 0.2),
    marker: Math.round(f * 1.1),
    lineMarker: Math.round(f * 2.4),
    gap: Math.round(f * 0.6),
    rowGap: Math.round(f * 0.5),
    colGap: Math.round(f * 1.5),
    titleSize: Math.round(f * 1.1),
    descSize: Math.max(8, Math.round(f * 0.82)),
    descGap: Math.round(f * 0.15),
    /** The widest a description runs before wrapping, side by side. */
    maxText: f * 14,
  };
}

export interface LaidLegendItem {
  item: LegendItem;
  /** The item's box, relative to the legend. */
  x: number;
  y: number;
  width: number;
  height: number;
  /** The indicator's box. */
  mx: number;
  my: number;
  mw: number;
  mh: number;
  /** Where the text starts, and its wrapped lines. */
  tx: number;
  name: string[];
  desc: string[];
  descY: number;
}

export interface LegendLayout {
  data: LegendData;
  m: ReturnType<typeof legendMetrics>;
  title: string[];
  items: LaidLegendItem[];
  /** The size the content needs at this width. */
  width: number;
  height: number;
}

const markerWidth = (i: LegendItem, m: ReturnType<typeof legendMetrics>) => (i.marker === 'line' ? m.lineMarker : m.marker);

/** Lays a legend out at its width: the title, then its items one under another or side by side, wrapping. */
export function legendLayout(el: LegendEl, width = el.width): LegendLayout {
  const data = usableLegend(el.legend);
  const f = el.fontSize;
  const fam = el.fontFamily;
  const m = legendMetrics(f, data.boxed);
  const lh = f * LINE_HEIGHT;
  const dlh = m.descSize * LINE_HEIGHT;
  const detailed = data.detail === 'detailed';
  const inner = Math.max(f * 4, width - m.pad * 2);
  const title = data.title ? wrapText(data.title, m.titleSize, fam, inner, { bold: true }) : [];
  let y = m.pad + (title.length ? title.length * m.titleSize * LINE_HEIGHT + m.rowGap : 0);
  const items: LaidLegendItem[] = [];
  // side by side, each indicator takes its own width; one under another, the widest, so the names line up
  const colMarker = Math.max(m.marker, ...data.items.map((i) => markerWidth(i, m)));

  const lay = (item: LegendItem, x: number, top: number, textMax: number, mw: number): LaidLegendItem => {
    const name = wrapText(item.name || ' ', f, fam, textMax, { bold: detailed });
    const desc = detailed && item.desc ? wrapText(item.desc, m.descSize, fam, textMax) : [];
    const textW = Math.max(...name.map((l) => measureLine(l, f, fam, { bold: detailed })), ...desc.map((l) => measureLine(l, m.descSize, fam)), 0);
    const nameH = Math.max(1, name.length) * lh;
    const descY = top + nameH + m.descGap;
    const height = nameH + (desc.length ? m.descGap + desc.length * dlh : 0);
    const mh = m.marker;
    return { item, x, y: top, width: mw + m.gap + Math.min(textMax, textW), height, mx: x, my: top + (lh - mh) / 2, mw: item.marker === 'line' ? markerWidth(item, m) : m.marker, mh, tx: x + mw + m.gap, name, desc, descY };
  };

  let contentW = title.length ? Math.max(...title.map((l) => measureLine(l, m.titleSize, fam, { bold: true }))) : 0;
  if (data.layout === 'vertical') {
    const textMax = Math.max(f * 3, inner - colMarker - m.gap);
    data.items.forEach((item, i) => {
      const l = lay(item, m.pad, y, textMax, colMarker);
      // indicators centred in their column
      l.mx = m.pad + (colMarker - l.mw) / 2;
      items.push(l);
      contentW = Math.max(contentW, l.width);
      y += l.height + (i < data.items.length - 1 ? m.rowGap : 0);
    });
  } else {
    let x = m.pad;
    let rowH = 0;
    data.items.forEach((item) => {
      const mw = markerWidth(item, m);
      const textMax = Math.max(f * 3, Math.min(detailed ? m.maxText : inner, inner - mw - m.gap));
      let l = lay(item, x, y, textMax, mw);
      if (x > m.pad && x + l.width > m.pad + inner) {
        // next row
        y += rowH + m.rowGap;
        x = m.pad;
        rowH = 0;
        l = lay(item, x, y, textMax, mw);
      }
      items.push(l);
      contentW = Math.max(contentW, x + l.width - m.pad);
      x += l.width + m.colGap;
      rowH = Math.max(rowH, l.height);
    });
    y += rowH;
  }
  if (!data.items.length && !title.length) y += lh;
  return { data, m, title, items, width: Math.ceil(contentW + m.pad * 2), height: Math.ceil(y + m.pad) };
}

/** The width a legend wants on its own: its widest row, one under another, or all in one row side by side (within reason). */
export function naturalLegendWidth(el: Omit<LegendEl, 'width'>): number {
  const data = usableLegend(el.legend);
  const m = legendMetrics(el.fontSize, data.boxed);
  // one under another, descriptions wrap at a readable width; side by side, one long row
  const colMarker = Math.max(m.marker, ...data.items.map((i) => markerWidth(i, m)));
  const room = data.layout === 'vertical' ? m.pad * 2 + colMarker + m.gap + m.maxText : el.fontSize * 60;
  return Math.min(legendLayout({ ...el, width: room }).width, Math.ceil(room));
}

/** Gives a legend the height its content needs at its width, and no less width than its narrowest layout. */
export function fitLegend(el: XElement): XElement {
  if (el.type !== 'legend') return el;
  const min = el.fontSize * 6;
  const width = Math.max(el.width, min);
  const { height } = legendLayout(el, width);
  if (width === el.width && Math.abs(height - el.height) < 0.5) return el;
  return { ...el, width, height };
}

/** The item of a legend under a board point (the legend's turn ignored), if any. */
export function legendItemAt(el: XElement, p: [number, number]): string | null {
  const l = legendLayout(el);
  const x = p[0] - el.x;
  const y = p[1] - el.y;
  const hit = l.items.find((it) => x >= it.x - 2 && x <= it.x + it.width + 2 && y >= it.y - 2 && y <= it.y + it.height + 2);
  return hit?.item.id ?? null;
}
