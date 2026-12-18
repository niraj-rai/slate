/**
 * Checks for everything that arrives from other people in a live session. Anyone holding an edit
 * link can send anything, so remote elements are rebuilt field by field: unknown types are
 * skipped, numbers must be finite and in range, strings and arrays are capped, and fields that
 * fail fall back to defaults. Markup and links are still cleaned where they are used (lib/safe.ts).
 */
import type { CanvasStyle, CellMarks, CellVAligns, ElementType, LegendData, LegendItem, LegendMarker, Mark, Point, RichBlock, TableData, TableLook, VAlign, XElement } from '../types';
import { createElement } from '../lib/element';
import { MAX_HEADER_ROWS, MAX_LEVEL, MAX_TABLE_COLS, MAX_TABLE_ROWS, tidyMarks } from '../lib/richText';
import { isMarkHref, MARK_COLOR, normalize } from '../lib/marks';
import { LEGEND_LIMITS, legendToPlain, MARKERS } from '../lib/legend';

export const LIMITS = {
  /** Elements on a board; more is ignored. */
  elements: 50_000,
  coord: 10_000_000,
  text: 100_000,
  short: 256,
  points: 50_000,
  groupIds: 64,
  /** data: URL of an image, about 4 MB of image bytes */
  imageData: 6 * 1024 * 1024,
  iconSvg: 512 * 1024,
  link: 2048,
  /** Participant names */
  name: 40,
  code: 200_000,
  /** Paragraphs and tables in a note or text box */
  blocks: 2000,
  cell: 10_000,
  marks: 5000,
};

const TYPES = new Set<ElementType>(['rectangle', 'diamond', 'ellipse', 'cylinder', 'triangle', 'arrow', 'line', 'freedraw', 'text', 'sticky', 'frame', 'icon', 'image', 'table', 'legend']);
const FILL = new Set(['none', 'hachure', 'cross-hatch', 'solid']);
const STROKE = new Set(['solid', 'dashed', 'dotted']);
const FONT = new Set(['hand', 'sans', 'mono']);
const ALIGN = new Set(['left', 'center', 'right']);
const VALIGN = new Set(['top', 'middle', 'bottom']);
const HEADS = new Set(['none', 'arrow', 'triangle', 'triangle-outline', 'dot', 'bar', 'crowfoot', 'diamond', 'diamond-outline']);
const ROUTING = new Set(['straight', 'elbow', 'curved']);
const LISTS = new Set(['bullet', 'ordered']);
const VALIGNS = new Set(['top', 'middle', 'bottom']);
const PATTERNS = new Set(['none', 'dots', 'grid', 'graph', 'ruled', 'paper']);
export const ID = /^[A-Za-z0-9_-]{1,64}$/;

type Raw = Record<string, unknown>;

const num = (v: unknown, min = -LIMITS.coord, max = LIMITS.coord): number | undefined =>
  typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max ? v : undefined;
const str = (v: unknown, max = LIMITS.short): string | undefined => (typeof v === 'string' && v.length <= max ? v : undefined);
const oneOf = <T extends string>(v: unknown, set: Set<string>): T | undefined => (typeof v === 'string' && set.has(v) ? (v as T) : undefined);
const bool = (v: unknown): boolean | undefined => (typeof v === 'boolean' ? v : undefined);

function point(v: unknown): Point | undefined {
  if (!Array.isArray(v) || v.length !== 2) return undefined;
  const x = num(v[0]);
  const y = num(v[1]);
  return x === undefined || y === undefined ? undefined : [x, y];
}

function points(v: unknown): Point[] | undefined {
  if (!Array.isArray(v) || v.length > LIMITS.points) return undefined;
  const out: Point[] = [];
  for (const p of v) {
    const q = point(p);
    if (!q) return undefined;
    out.push(q);
  }
  return out;
}

function binding(v: unknown): XElement['startBinding'] {
  if (v === null) return null;
  if (!v || typeof v !== 'object') return undefined;
  const b = v as Raw;
  const elementId = str(b.elementId, 64);
  if (!elementId || !ID.test(elementId)) return undefined;
  const anchor = b.anchor === undefined ? undefined : point(b.anchor);
  return anchor && anchor.every((n) => n >= 0 && n <= 1) ? { elementId, anchor } : { elementId };
}

function icon(v: unknown): XElement['icon'] {
  if (v === null) return null;
  if (!v || typeof v !== 'object') return undefined;
  const i = v as Raw;
  const id = str(i.id);
  const viewBox = str(i.viewBox, 64);
  const mode = oneOf<'stroke' | 'fill' | 'svg'>(i.mode, new Set(['stroke', 'fill', 'svg']));
  if (!id || !viewBox || !mode || !Array.isArray(i.nodes) || i.nodes.length > 2000) return undefined;
  // node tags and attributes are filtered again when drawn (cleanIconNodes); here only the shape is checked
  const nodes: [string, Record<string, string>][] = [];
  for (const n of i.nodes) {
    if (!Array.isArray(n) || typeof n[0] !== 'string' || !n[1] || typeof n[1] !== 'object') return undefined;
    const attrs: Record<string, string> = {};
    for (const [k, val] of Object.entries(n[1] as Raw)) if (typeof val === 'string' && val.length <= 20_000) attrs[k] = val;
    nodes.push([n[0].slice(0, 32), attrs]);
  }
  const svg = i.svg === undefined ? undefined : str(i.svg, LIMITS.iconSvg);
  return {
    id,
    viewBox,
    mode,
    nodes,
    ...(svg !== undefined ? { svg } : {}),
    ...(bool(i.mono) !== undefined ? { mono: i.mono as boolean } : {}),
    ...(str(i.brandColor, 32) !== undefined ? { brandColor: i.brandColor as string } : {}),
  };
}

/** Table cells: at most MAX_TABLE_ROWS × MAX_TABLE_COLS strings, every row as long as the first. */
function cells(v: unknown): string[][] | undefined {
  if (!Array.isArray(v) || !v.length || v.length > MAX_TABLE_ROWS) return undefined;
  const cols = Array.isArray(v[0]) ? v[0].length : 0;
  if (!cols || cols > MAX_TABLE_COLS) return undefined;
  const out: string[][] = [];
  for (const r of v) {
    if (!Array.isArray(r) || r.length !== cols || !r.every((c) => typeof c === 'string' && c.length <= LIMITS.cell)) return undefined;
    out.push(r as string[]);
  }
  return out;
}

/** Formatting on parts of a text `len` long; anything malformed leaves the text unformatted. */
export function marks(v: unknown, len: number): Mark[] | undefined {
  if (v === undefined || !Array.isArray(v) || v.length > LIMITS.marks) return undefined;
  const out: Mark[] = [];
  for (const raw of v) {
    if (!raw || typeof raw !== 'object') return undefined;
    const m = raw as Raw;
    const from = num(m.from, 0, len);
    const to = num(m.to, 0, len);
    if (from === undefined || to === undefined || !Number.isInteger(from) || !Number.isInteger(to) || to <= from) return undefined;
    const mark: Mark = { from, to };
    for (const k of ['b', 'i', 'u', 's'] as const) if (m[k] === true) mark[k] = true;
    for (const k of ['color', 'hl'] as const) if (typeof m[k] === 'string' && MARK_COLOR.test(m[k] as string)) mark[k] = m[k] as string;
    if (isMarkHref(m.href)) mark.href = m.href;
    out.push(mark);
  }
  return normalize(out, len);
}

/** Each cell's marks, shaped like `rows`; undefined when none are usable. */
function cellMarks(v: unknown, rows: string[][]): CellMarks | undefined {
  if (!Array.isArray(v)) return undefined;
  return tidyMarks(rows.map((r, ri) => r.map((c, ci) => {
    const row = v[ri];
    return (Array.isArray(row) ? marks(row[ci] ?? undefined, c.length) : undefined) ?? null;
  })));
}

/** A table's header rows and vertical alignment, from known values only. */
function tableLook(d: Raw, rows: string[][]): TableLook {
  if (d.header !== true) return { ...valigns(d, rows) };
  const n = num(d.headerRows, 2, MAX_HEADER_ROWS);
  return { header: true, ...(n !== undefined && Number.isInteger(n) ? { headerRows: n } : {}), ...valigns(d, rows) };
}

function valigns(d: Raw, rows: string[][]): Pick<TableLook, 'valign' | 'cellValign'> {
  const v = oneOf<VAlign>(d.valign, VALIGNS);
  const grid: CellVAligns | undefined = Array.isArray(d.cellValign)
    ? rows.map((r, ri) => r.map((_, ci) => {
        const row = (d.cellValign as unknown[])[ri];
        return (Array.isArray(row) ? oneOf<VAlign>(row[ci], VALIGNS) : undefined) ?? null;
      }))
    : undefined;
  const any = grid?.some((r) => r.some((c) => c));
  return { ...(v && v !== 'top' ? { valign: v } : {}), ...(any ? { cellValign: grid } : {}) };
}

/** A note's or text box's lists and tables. Anything malformed drops them all: the element still has its plain `text`. */
export function richBlocks(v: unknown): RichBlock[] | undefined {
  if (!Array.isArray(v) || !v.length || v.length > LIMITS.blocks) return undefined;
  const out: RichBlock[] = [];
  for (const raw of v) {
    if (!raw || typeof raw !== 'object') return undefined;
    const b = raw as Raw;
    if (b.t === 'p') {
      const text = str(b.text, LIMITS.text);
      if (text === undefined) return undefined;
      const list = oneOf<'bullet' | 'ordered'>(b.list, LISTS);
      const level = num(b.level, 0, MAX_LEVEL);
      const m = marks(b.marks, text.length);
      out.push({ t: 'p', text, ...(list ? { list } : {}), ...(level ? { level: Math.round(level) } : {}), ...(m ? { marks: m } : {}) });
    } else if (b.t === 'table') {
      const rows = cells(b.rows);
      if (!rows) return undefined;
      const m = cellMarks(b.marks, rows);
      out.push({ t: 'table', rows, ...tableLook(b, rows), ...(m ? { marks: m } : {}) });
    } else return undefined;
  }
  return out;
}

/** A table shape's cells and sizes; null when they don't fit together. */
export function tableData(v: unknown): TableData | undefined {
  if (!v || typeof v !== 'object') return undefined;
  const d = v as Raw;
  const rows = cells(d.rows);
  const weights = (w: unknown, n: number) => (Array.isArray(w) && w.length === n && w.every((x) => num(x, 0.0001, 1e6) !== undefined) ? (w as number[]) : undefined);
  if (!rows) return undefined;
  const cols = weights(d.cols, rows[0].length) ?? rows[0].map(() => 1);
  const heights = weights(d.heights, rows.length) ?? rows.map(() => 1);
  const m = cellMarks(d.marks, rows);
  return { rows, cols, heights, ...tableLook(d, rows), ...(m ? { marks: m } : {}) };
}

/** A legend's items and layout, each item rebuilt from known fields; items that can't be shown are left out. */
export function legendData(v: unknown): LegendData | undefined {
  if (!v || typeof v !== 'object') return undefined;
  const d = v as Raw;
  if (!Array.isArray(d.items)) return undefined;
  const items: LegendItem[] = [];
  for (const r of d.items.slice(0, LEGEND_LIMITS.items)) {
    if (!r || typeof r !== 'object') continue;
    const i = r as Raw;
    const id = str(i.id, 64);
    const marker = oneOf<LegendMarker>(i.marker, new Set(MARKERS));
    const name = str(i.name, LEGEND_LIMITS.name);
    if (!id || !ID.test(id) || !marker || name === undefined) continue;
    const item: LegendItem = { id, marker, name };
    const desc = str(i.desc, LEGEND_LIMITS.desc);
    if (desc) item.desc = desc;
    const fill = str(i.fill, 64);
    if (fill) item.fill = fill;
    const stroke = str(i.stroke, 64);
    if (stroke) item.stroke = stroke;
    const dash = oneOf<'solid' | 'dashed' | 'dotted'>(i.dash, STROKE);
    if (dash) item.dash = dash;
    if (i.head === true) item.head = true;
    const ic = icon(i.icon);
    if (ic) item.icon = ic;
    items.push(item);
  }
  const title = str(d.title, LEGEND_LIMITS.title);
  return {
    items,
    ...(title ? { title } : {}),
    layout: d.layout === 'horizontal' ? 'horizontal' : 'vertical',
    detail: d.detail === 'detailed' ? 'detailed' : 'compact',
    boxed: d.boxed !== false,
  };
}

/** Rebuilds a remote element from known fields, or returns null when it can't be shown. */
export function sanitizeElement(id: string, raw: Raw): XElement | null {
  if (!ID.test(id)) return null;
  const type = oneOf<ElementType>(raw.type, TYPES as Set<string>);
  if (!type) return null;
  const el = createElement(type, { id, version: 1 });
  const set = <K extends keyof XElement>(k: K, v: XElement[K] | undefined) => {
    if (v !== undefined) el[k] = v;
  };
  set('x', num(raw.x));
  set('y', num(raw.y));
  set('width', num(raw.width, 0));
  set('height', num(raw.height, 0));
  set('angle', num(raw.angle, -100, 100));
  set('strokeColor', str(raw.strokeColor, 64));
  set('backgroundColor', str(raw.backgroundColor, 64));
  set('fillStyle', oneOf(raw.fillStyle, FILL));
  set('strokeWidth', num(raw.strokeWidth, 0, 100));
  set('strokeStyle', oneOf(raw.strokeStyle, STROKE));
  set('roughness', num(raw.roughness, 0, 10));
  set('opacity', num(raw.opacity, 0, 100));
  set('roundness', bool(raw.roundness));
  set('seed', num(raw.seed, 0, 2 ** 32));
  set('locked', bool(raw.locked));
  if (Array.isArray(raw.groupIds) && raw.groupIds.length <= LIMITS.groupIds && raw.groupIds.every((g) => typeof g === 'string' && ID.test(g))) el.groupIds = raw.groupIds as string[];
  set('text', str(raw.text, LIMITS.text));
  set('fontSize', num(raw.fontSize, 1, 2000));
  set('fontFamily', oneOf(raw.fontFamily, FONT));
  set('textAlign', oneOf(raw.textAlign, ALIGN));
  set('verticalAlign', oneOf(raw.verticalAlign, VALIGN));
  set('bold', bool(raw.bold));
  set('italic', bool(raw.italic));
  set('underline', bool(raw.underline));
  set('strikethrough', bool(raw.strikethrough));
  set('textColor', str(raw.textColor, 64));
  if (raw.rich !== undefined) set('rich', richBlocks(raw.rich));
  if (type === 'table') {
    const data = tableData(raw.table);
    if (data) el.table = data;
  }
  if (type === 'legend') {
    // a legend with nothing usable is empty, not the sample a new one starts with
    el.legend = legendData(raw.legend) ?? { items: [], layout: 'vertical', detail: 'compact', boxed: true };
    el.text = legendToPlain(el.legend);
  }
  set('points', points(raw.points));
  if (Array.isArray(raw.pressures) && raw.pressures.length <= LIMITS.points && raw.pressures.every((p) => num(p, 0, 1) !== undefined)) el.pressures = raw.pressures as number[];
  set('startBinding', binding(raw.startBinding));
  set('endBinding', binding(raw.endBinding));
  set('startArrowhead', oneOf(raw.startArrowhead, HEADS));
  set('endArrowhead', oneOf(raw.endArrowhead, HEADS));
  set('routing', oneOf(raw.routing, ROUTING));
  set('icon', icon(raw.icon));
  set('useBrandColor', bool(raw.useBrandColor));
  const image = str(raw.imageData, LIMITS.imageData);
  if (image && /^data:image\/(png|jpeg|gif|webp|svg\+xml);base64,/i.test(image)) el.imageData = image;
  set('name', str(raw.name));
  set('link', str(raw.link, LIMITS.link));
  if (raw.meta && typeof raw.meta === 'object') {
    // the template or diagram part an element came from (parts/detect.ts, parts/place.ts)
    const m = raw.meta as Raw;
    for (const k of ['template', 'part'] as const) if (typeof m[k] === 'string' && ID.test(m[k] as string)) el.meta = { ...el.meta, [k]: m[k] };
  }
  if (raw.meta && typeof raw.meta === 'object' && (raw.meta as Raw).source === 'code') {
    // generated from code: which diagram, and on one of its elements that diagram's code (dsl/diagrams.ts)
    const m = raw.meta as Raw;
    el.meta = { ...el.meta, source: 'code' };
    if (typeof m.diagram === 'string' && ID.test(m.diagram)) {
      el.meta.diagram = m.diagram;
      const code = str(m.code, LIMITS.code);
      if (code !== undefined) el.meta.code = code;
    }
  }
  // lines need at least one point to be drawn
  if ((type === 'arrow' || type === 'line' || type === 'freedraw') && !el.points?.length) el.points = [[0, 0]];
  return el;
}

/** Board-level settings that travel with the room. */
export function sanitizeMeta(raw: Raw): { boardName?: string; code?: string; themeId?: string; canvas?: CanvasStyle } {
  const out: { boardName?: string; code?: string; themeId?: string; canvas?: CanvasStyle } = {};
  const name = str(raw.name, 200);
  if (name !== undefined && name.trim()) out.boardName = name;
  const code = str(raw.code, LIMITS.code);
  if (code !== undefined) out.code = code;
  const theme = str(raw.themeId, 100);
  if (theme !== undefined) out.themeId = theme;
  const c = raw.canvas as Raw | undefined;
  if (c && typeof c === 'object') {
    const background = str(c.background, 64);
    const pattern = oneOf<CanvasStyle['pattern']>(c.pattern, PATTERNS);
    if (background !== undefined && pattern) out.canvas = { background, pattern };
  }
  return out;
}

/** A participant's display name: plain text, one line, at most 40 characters. */
export const cleanName = (v: unknown) =>
  typeof v === 'string'
    ? [...v.slice(0, LIMITS.name * 2)]
        .map((c) => (c.charCodeAt(0) < 32 || c.charCodeAt(0) === 127 ? ' ' : c))
        .join('')
        .trim()
        .slice(0, LIMITS.name)
    : '';

/** A participant's colour: only #rgb / #rrggbb. */
export const cleanColor = (v: unknown, fallback = '#868e96') => (typeof v === 'string' && /^#[0-9a-f]{3}([0-9a-f]{3})?$/i.test(v) ? v : fallback);
