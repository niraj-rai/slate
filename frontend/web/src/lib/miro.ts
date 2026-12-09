/**
 * Import from Miro through its REST API v2, straight from the browser (api.miro.com allows
 * cross-origin requests). The user supplies their own access token — Miro's OAuth code
 * exchange needs a client secret, so there is no sign-in flow without a server. The token is
 * sent only to api.miro.com and kept, if the user asks, only in this browser's localStorage.
 *
 * Board backups (.rtb) and Miro's clipboard format are proprietary and undocumented, so they
 * aren't read.
 */
import type { Arrowhead, FontFamily, Point, StrokeStyle, TextAlign, VerticalAlign, XElement } from '../types';
import { createElement, fitTextElement, normalizeLinear } from './element';
import { updateBoundArrows } from './geometry';
import { t } from '../i18n';

const API = 'https://api.miro.com/v2';
const TOKEN_KEY = 'slate:miro-token';

export function loadMiroToken(): string {
  try {
    return localStorage.getItem(TOKEN_KEY) ?? '';
  } catch {
    return '';
  }
}

/** Remembers the token in this browser only, or forgets it when `remember` is false. */
export function saveMiroToken(token: string, remember: boolean) {
  try {
    if (remember && token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    // storage unavailable (private mode): keep the token in memory only
  }
}

/** Board id from a board link (miro.com/app/board/uXjV…=/) or a bare id. */
export function parseMiroBoardId(input: string): string | null {
  const s = input.trim();
  const m = s.match(/miro\.com\/app\/board\/([^/?#\s]+)/i);
  if (m) return decodeURIComponent(m[1]);
  return /^[A-Za-z0-9_\-=]{8,}$/.test(s) ? s : null;
}

export interface MiroItem {
  id: string;
  type: string;
  data?: Record<string, unknown>;
  style?: Record<string, string | undefined>;
  position?: { x?: number; y?: number; origin?: string; relativeTo?: string };
  geometry?: { width?: number; height?: number; rotation?: number };
  parent?: { id?: string } | null;
}

export interface MiroConnector {
  id: string;
  shape?: 'straight' | 'elbowed' | 'curved';
  startItem?: { id?: string; position?: { x?: string; y?: string } };
  endItem?: { id?: string; position?: { x?: string; y?: string } };
  style?: Record<string, string | undefined>;
  captions?: { content?: string }[];
}

export interface MiroBoard {
  name: string;
  items: MiroItem[];
  connectors: MiroConnector[];
  /** Image items as data URLs, by item id (images Miro wouldn't hand over are missing). */
  images: Record<string, string>;
}

class MiroError extends Error {}

async function call<T>(path: string, token: string): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path.startsWith('http') ? path : `${API}${path}`, { headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' } });
  } catch {
    throw new MiroError(t('dialogs.miroUnreachable'));
  }
  if (res.ok) return res.json() as Promise<T>;
  if (res.status === 401) throw new MiroError(t('dialogs.miroTokenRejected'));
  if (res.status === 403) throw new MiroError(t('dialogs.miroForbidden'));
  if (res.status === 404) throw new MiroError(t('dialogs.miroNotFound'));
  if (res.status === 429) throw new MiroError(t('dialogs.miroRateLimited'));
  throw new MiroError(t('dialogs.miroServerError', { status: res.status }));
}

async function paged<T>(path: string, token: string, onPage?: (n: number) => void): Promise<T[]> {
  const out: T[] = [];
  let cursor = '';
  for (let page = 0; page < 400; page++) {
    const sep = path.includes('?') ? '&' : '?';
    const res = await call<{ data?: T[]; cursor?: string }>(`${path}${sep}limit=50${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`, token);
    out.push(...(res.data ?? []));
    onPage?.(out.length);
    if (!res.cursor) break;
    cursor = res.cursor;
  }
  return out;
}

/** Downloads an image item: the API hands out a short-lived URL, which is read as a data URL. */
async function loadImage(item: MiroItem, token: string): Promise<string | null> {
  const url = typeof item.data?.imageUrl === 'string' ? item.data.imageUrl : '';
  if (!url.startsWith(API)) return null;
  try {
    const u = new URL(url);
    u.searchParams.set('redirect', 'false');
    const meta = await call<{ url?: string }>(u.toString(), token);
    if (!meta.url) return null;
    const blob = await (await fetch(meta.url)).blob();
    if (!blob.type.startsWith('image/')) return null;
    return await new Promise<string>((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(r.result as string);
      r.onerror = () => reject(r.error);
      r.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

/** Reads a whole board: its items, connectors and (where Miro allows) images. */
export async function fetchMiroBoard(boardId: string, token: string, progress?: (msg: string) => void): Promise<MiroBoard> {
  const id = encodeURIComponent(boardId);
  const info = await call<{ name?: string }>(`/boards/${id}`, token);
  const items = await paged<MiroItem>(`/boards/${id}/items`, token, (n) => progress?.(`Reading items… ${n}`));
  const connectors = await paged<MiroConnector>(`/boards/${id}/connectors`, token, (n) => progress?.(`Reading connectors… ${n}`));
  const images: Record<string, string> = {};
  const imageItems = items.filter((i) => i.type === 'image');
  for (let i = 0; i < imageItems.length; i += 4) {
    progress?.(`Downloading images… ${i}/${imageItems.length}`);
    await Promise.all(
      imageItems.slice(i, i + 4).map(async (it) => {
        const data = await loadImage(it, token);
        if (data) images[it.id] = data;
      }),
    );
  }
  return { name: info.name?.trim() || 'Miro board', items, connectors, images };
}

// ---------------------------------------------------------------------------------------------
// conversion

/** Miro's sticky note palette. */
const STICKY: Record<string, string> = {
  gray: '#e6e6e6',
  light_yellow: '#fff9b1',
  yellow: '#f5d128',
  orange: '#ff9d48',
  light_green: '#d5f692',
  green: '#c9df56',
  dark_green: '#93d275',
  cyan: '#67c6c0',
  light_pink: '#ffcee0',
  pink: '#ea94bb',
  violet: '#be88c7',
  red: '#f16c7f',
  light_blue: '#a6ccf5',
  blue: '#6cd8fa',
  dark_blue: '#9ea9ff',
  black: '#000000',
};

const CAPS: Record<string, Arrowhead> = {
  none: 'none',
  stealth: 'arrow',
  rounded_stealth: 'arrow',
  arrow: 'arrow',
  triangle: 'triangle-outline',
  filled_triangle: 'triangle',
  diamond: 'diamond-outline',
  filled_diamond: 'diamond',
  oval: 'dot',
  filled_oval: 'dot',
  erd_one: 'bar',
  erd_only_one: 'bar',
  erd_zero_or_one: 'bar',
  erd_many: 'crowfoot',
  erd_one_or_many: 'crowfoot',
  erd_zero_or_many: 'crowfoot',
};

/** Miro content is HTML (<p>, <br>, <strong>…); keep the text and line breaks. */
export function htmlText(html: unknown): string {
  if (typeof html !== 'string' || !html) return '';
  if (!/<[a-z][\s\S]*>|&\w+;/i.test(html)) return html.trim();
  const withBreaks = html.replace(/<br\s*\/?>/gi, '\n').replace(/<\/(p|div|li|h\d)>/gi, '\n');
  const doc = new DOMParser().parseFromString(withBreaks, 'text/html');
  return (doc.body.textContent ?? '').replace(/ /g, ' ').replace(/\n{3,}/g, '\n\n').trim();
}

const num = (v: unknown, fallback: number) => {
  const n = typeof v === 'number' ? v : parseFloat(String(v ?? ''));
  return Number.isFinite(n) ? n : fallback;
};

function colour(v: string | undefined, fallback: string): string {
  if (!v) return fallback;
  if (v === 'transparent') return 'transparent';
  return /^#[0-9a-f]{3,8}$/i.test(v) ? v : (STICKY[v] ?? fallback);
}

function fontFamily(f: string | undefined): FontFamily {
  if (!f) return 'sans';
  if (/mono/.test(f)) return 'mono';
  if (/permanent_marker|caveat|bangers|lemon_tuesday|fredoka/.test(f)) return 'hand';
  return 'sans';
}

const align = (v: string | undefined): TextAlign => (v === 'left' ? 'left' : v === 'right' ? 'right' : 'center');
const valign = (v: string | undefined, fallback: VerticalAlign): VerticalAlign => (v === 'top' ? 'top' : v === 'bottom' ? 'bottom' : v === 'middle' ? 'middle' : fallback);
const strokeStyle = (v: string | undefined): StrokeStyle => (v === 'dashed' ? 'dashed' : v === 'dotted' ? 'dotted' : 'solid');

export interface MiroConversion {
  elements: XElement[];
  /** Item types that became placeholders, with counts (e.g. embeds, documents). */
  placeholders: Record<string, number>;
  /** Connectors that couldn't be placed (no start or end item). */
  skippedConnectors: number;
}

/** Converts a Miro board's items and connectors into editable elements. */
export function convertMiro(board: MiroBoard): MiroConversion {
  const byId = new Map(board.items.map((i) => [i.id, i]));
  const placeholders: Record<string, number> = {};

  // Miro positions are item centres, relative to the canvas or to the parent frame's top-left corner
  const centres = new Map<string, Point>();
  const size = (it: MiroItem): [number, number] => [num(it.geometry?.width, 200), num(it.geometry?.height, it.type === 'text' ? 0 : num(it.geometry?.width, 100))];
  const centre = (it: MiroItem, depth = 0): Point => {
    if (centres.has(it.id)) return centres.get(it.id)!;
    let c: Point = [num(it.position?.x, 0), num(it.position?.y, 0)];
    const parent = it.parent?.id ? byId.get(it.parent.id) : undefined;
    if (parent && it.position?.relativeTo === 'parent_top_left' && depth < 20) {
      const [px, py] = centre(parent, depth + 1);
      const [pw, ph] = size(parent);
      c = [px - pw / 2 + c[0], py - ph / 2 + c[1]];
    }
    centres.set(it.id, c);
    return c;
  };

  const frames: XElement[] = [];
  const rest: XElement[] = [];
  for (const it of board.items) {
    const [w, h] = size(it);
    const [cx, cy] = centre(it);
    const s = it.style ?? {};
    const d = it.data ?? {};
    const common: Partial<XElement> = {
      id: it.id,
      x: cx - w / 2,
      y: cy - h / 2,
      width: w,
      height: h,
      angle: (num(it.geometry?.rotation, 0) * Math.PI) / 180,
      roughness: 0,
      fillStyle: 'solid',
      fontFamily: fontFamily(s.fontFamily),
      fontSize: num(s.fontSize, 14),
      textAlign: align(s.textAlign),
      verticalAlign: valign(s.textAlignVertical, 'middle'),
    };
    switch (it.type) {
      case 'frame':
        frames.push(
          createElement('frame', {
            ...common,
            name: htmlText(d.title) || 'Frame',
            backgroundColor: colour(s.fillColor, 'transparent') === '#ffffff' ? 'transparent' : colour(s.fillColor, 'transparent'),
          }),
        );
        break;
      case 'sticky_note':
        rest.push(
          createElement('sticky', {
            ...common,
            text: htmlText(d.content),
            backgroundColor: colour(s.fillColor, STICKY.light_yellow),
            strokeColor: s.fillColor === 'black' ? '#ffffff' : '#1e1e1e',
            fontSize: 18,
            textAlign: align(s.textAlign),
            verticalAlign: valign(s.textAlignVertical, 'top'),
            meta: s.textAlignVertical === 'middle' ? { valign: 'middle' } : undefined,
          }),
        );
        break;
      case 'text': {
        const text = htmlText(d.content);
        if (!text) break;
        let el = fitTextElement(createElement('text', { ...common, text, strokeColor: colour(s.color, '#1a1a1a'), backgroundColor: 'transparent', verticalAlign: 'top' }));
        const dx = common.textAlign === 'center' ? (w - el.width) / 2 : common.textAlign === 'right' ? w - el.width : 0;
        el = { ...el, x: cx - w / 2 + dx, y: cy - el.height / 2 };
        rest.push(el);
        break;
      }
      case 'shape': {
        const shape = String(d.shape ?? 'rectangle');
        const fillOpacity = num(s.fillOpacity, 1);
        const borderOpacity = num(s.borderOpacity, 1);
        const borderWidth = num(s.borderWidth, 2);
        const props: Partial<XElement> = {
          ...common,
          text: htmlText(d.content),
          backgroundColor: fillOpacity === 0 ? 'transparent' : colour(s.fillColor, '#ffffff'),
          strokeColor: borderOpacity === 0 || borderWidth === 0 ? 'transparent' : colour(s.borderColor, '#1a1a1a'),
          strokeWidth: Math.max(1, Math.min(borderWidth, 16)),
          strokeStyle: strokeStyle(s.borderStyle),
          opacity: fillOpacity > 0 && fillOpacity < 1 ? Math.round(fillOpacity * 100) : 100,
          roundness: /round|terminator|alternate_process/.test(shape),
        };
        // the label keeps its own colour on borderless shapes
        if (props.strokeColor === 'transparent' && s.color) props.strokeColor = colour(s.color, '#1a1a1a');
        const type = /circle|ellipse|oval|flow_chart_connector/.test(shape)
          ? 'ellipse'
          : /rhombus|decision/.test(shape)
            ? 'diamond'
            : /can|cylinder|magnetic_disk|database/.test(shape)
              ? 'cylinder'
              : 'rectangle';
        if (type === 'rectangle' && !/rectangle|^flow_chart_(process|predefined_process|alternate_process|terminator)/.test(shape)) placeholders[`${shape.replace(/_/g, ' ')} shape`] = (placeholders[`${shape.replace(/_/g, ' ')} shape`] ?? 0) + 1;
        rest.push(createElement(type, props));
        break;
      }
      case 'card':
      case 'app_card': {
        const title = htmlText(d.title);
        const desc = htmlText(d.description);
        rest.push(
          createElement('rectangle', {
            ...common,
            text: [title, desc].filter(Boolean).join('\n\n'),
            backgroundColor: '#ffffff',
            strokeColor: colour(s.cardTheme, '#2d9bf0'),
            strokeWidth: 2,
            roundness: true,
            textAlign: 'left',
            verticalAlign: 'top',
          }),
        );
        break;
      }
      case 'image': {
        const img = board.images[it.id];
        if (img) {
          rest.push(createElement('image', { ...common, imageData: img, strokeColor: 'transparent', backgroundColor: 'transparent' }));
          break;
        }
        placeholders.image = (placeholders.image ?? 0) + 1;
        rest.push(placeholder(common, htmlText(d.title) || 'Image'));
        break;
      }
      default: {
        // documents, embeds, previews and newer widget types: a labelled placeholder in their place
        const label = htmlText(d.title) || htmlText(d.content) || (typeof d.url === 'string' ? d.url : '') || it.type.replace(/_/g, ' ');
        placeholders[it.type.replace(/_/g, ' ')] = (placeholders[it.type.replace(/_/g, ' ')] ?? 0) + 1;
        rest.push(placeholder(common, label, typeof d.url === 'string' ? d.url : undefined));
      }
    }
  }

  const placed = new Map([...frames, ...rest].map((e) => [e.id, e]));
  const arrows: XElement[] = [];
  let skippedConnectors = 0;
  for (const c of board.connectors) {
    const a = c.startItem?.id ? placed.get(c.startItem.id) : undefined;
    const b = c.endItem?.id ? placed.get(c.endItem.id) : undefined;
    if (!a || !b) {
      skippedConnectors++;
      continue;
    }
    const s = c.style ?? {};
    const mid = (e: XElement): Point => [e.x + e.width / 2, e.y + e.height / 2];
    const arrow = createElement('arrow', {
      id: c.id,
      strokeColor: colour(s.strokeColor, '#1a1a1a'),
      strokeWidth: Math.max(1, Math.min(num(s.strokeWidth, 1), 12)),
      strokeStyle: strokeStyle(s.strokeStyle),
      roughness: 0,
      backgroundColor: 'transparent',
      text: (c.captions ?? []).map((cap) => htmlText(cap.content)).filter(Boolean).join('\n'),
      fontSize: num(s.fontSize, 14),
      startArrowhead: CAPS[s.startStrokeCap ?? 'none'] ?? 'none',
      endArrowhead: CAPS[s.endStrokeCap ?? 'stealth'] ?? 'arrow',
      routing: c.shape === 'elbowed' ? 'elbow' : c.shape === 'straight' ? 'straight' : 'curved',
      startBinding: { elementId: a.id },
      endBinding: { elementId: b.id },
    });
    arrows.push({ ...arrow, ...normalizeLinear(arrow, [mid(a), mid(b)]) });
  }
  return { elements: updateBoundArrows([...frames, ...rest, ...arrows]), placeholders, skippedConnectors };
}

function placeholder(common: Partial<XElement>, label: string, link?: string): XElement {
  return createElement('rectangle', {
    ...common,
    text: label,
    link,
    backgroundColor: 'transparent',
    strokeColor: '#868e96',
    strokeStyle: 'dashed',
    roundness: true,
  });
}
