/**
 * Import from draw.io / diagrams.net: .drawio and .xml files, editable .drawio.svg / .drawio.png
 * exports, pasted diagram XML, and diagrams.net links that carry the diagram (#R…) or point at a
 * file (#U…). Every page becomes its own board.
 */
import { inflateLimited } from './inflate';
import type { Arrowhead, FontFamily, IconData, Point, XElement } from '../types';
import { createElement, fitTextElement, normalizeLinear } from './element';
import { updateBoundArrows } from './geometry';
import { findCloudIcon, loadIcons, type CloudProvider } from '../icons/registry';
import { t } from '../i18n';

export interface DrawioPage {
  name: string;
  elements: XElement[];
}

// ---------------------------------------------------------------------------------------------
// reading the file

/** draw.io compresses page XML as base64(deflate-raw(encodeURIComponent(xml))). */
async function inflatePage(data: string): Promise<string> {
  const bytes = Uint8Array.from(atob(data.trim()), (c) => c.charCodeAt(0));
  const text = new TextDecoder().decode(await inflateLimited(bytes));
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
}

const parseXml = (xml: string) => new DOMParser().parseFromString(xml, 'text/xml');

/** True when the text looks like draw.io XML (an <mxfile> or a bare <mxGraphModel>). */
export function isDrawioXml(text: string): boolean {
  const t = text.trimStart();
  return t.startsWith('<mxfile') || t.startsWith('<mxGraphModel') || (t.startsWith('<?xml') && /<(mxfile|mxGraphModel)[\s>]/.test(t.slice(0, 500)));
}

/** Pulls the diagram XML out of an editable .drawio.svg (content attribute) or .drawio.png (text chunk). */
async function embeddedXml(file: File): Promise<string | null> {
  if (file.type === 'image/svg+xml' || /\.svg$/i.test(file.name)) {
    const svg = new DOMParser().parseFromString(await file.text(), 'image/svg+xml');
    return svg.documentElement.getAttribute('content');
  }
  if (file.type === 'image/png' || /\.png$/i.test(file.name)) {
    const buf = new Uint8Array(await file.arrayBuffer());
    const view = new DataView(buf.buffer);
    let p = 8; // PNG signature
    while (p + 8 < buf.length) {
      const len = view.getUint32(p);
      const type = String.fromCharCode(...buf.slice(p + 4, p + 8));
      const data = buf.slice(p + 8, p + 8 + len);
      const zero = data.indexOf(0);
      const keyword = new TextDecoder('latin1').decode(data.slice(0, zero));
      if (keyword === 'mxfile' && (type === 'tEXt' || type === 'zTXt')) {
        let raw = data.slice(zero + 1);
        if (type === 'zTXt') {
          raw = await inflateLimited(raw.slice(1), 'deflate');
        }
        const text = new TextDecoder('latin1').decode(raw);
        try {
          return decodeURIComponent(text);
        } catch {
          return text;
        }
      }
      p += 12 + len;
    }
  }
  return null;
}

/** Reads a dropped/opened file; null if it holds no draw.io diagram. */
export async function readDrawioFile(file: File): Promise<string | null> {
  if (/\.(drawio|xml|dio)$/i.test(file.name)) {
    const text = await file.text();
    return isDrawioXml(text) ? text : null;
  }
  const xml = await embeddedXml(file);
  return xml && isDrawioXml(xml) ? xml : null;
}

/** diagrams.net / draw.io links: #R<compressed diagram> or #U<url of a .drawio file>. */
export function parseDrawioLink(input: string): { kind: 'data' | 'url'; value: string } | null {
  const t = input.trim();
  if (!/^https?:\/\/([\w-]+\.)*(diagrams\.net|draw\.io)\//i.test(t)) return null;
  const hash = t.slice(t.indexOf('#') + 1);
  if (t.includes('#') && hash.startsWith('R')) return { kind: 'data', value: decodeURIComponent(hash.slice(1)) };
  if (t.includes('#') && hash.startsWith('U')) return { kind: 'url', value: decodeURIComponent(hash.slice(1)) };
  return null;
}

/** Turns a diagrams.net link into diagram XML. */
export async function loadDrawioLink(link: { kind: 'data' | 'url'; value: string }): Promise<string> {
  if (link.kind === 'data') return inflatePage(link.value);
  let res: Response;
  try {
    res = await fetch(link.value);
  } catch {
    throw new Error(t('dialogs.drawioDownloadBlocked'));
  }
  if (!res.ok) throw new Error(t('dialogs.drawioDownloadFailed', { status: res.status }));
  const text = await res.text();
  if (!isDrawioXml(text)) throw new Error(t('dialogs.drawioNotDiagram'));
  return text;
}

/** All pages of a draw.io document as raw <mxGraphModel> elements. */
async function pageModels(xml: string): Promise<{ name: string; model: Element }[]> {
  const doc = parseXml(xml);
  if (doc.querySelector('parsererror')) throw new Error(t('dialogs.drawioInvalidXml'));
  const root = doc.documentElement;
  if (root.nodeName === 'mxGraphModel') return [{ name: 'Page-1', model: root }];
  const pages: { name: string; model: Element }[] = [];
  const diagrams = Array.from(root.getElementsByTagName('diagram'));
  for (const [i, d] of diagrams.entries()) {
    const name = d.getAttribute('name') || `Page-${i + 1}`;
    let model = d.getElementsByTagName('mxGraphModel')[0];
    if (!model && d.textContent?.trim()) model = parseXml(await inflatePage(d.textContent)).documentElement;
    if (model?.nodeName === 'mxGraphModel') pages.push({ name, model });
  }
  return pages;
}

// ---------------------------------------------------------------------------------------------
// conversion

type Style = Record<string, string>;

function parseStyle(s: string | null): Style {
  const out: Style = {};
  for (const part of (s ?? '').split(';')) {
    if (!part) continue;
    const i = part.indexOf('=');
    if (i < 0) out[part] = '1'; // bare names: "ellipse", "text", "rhombus", "group", "swimlane"…
    else out[part.slice(0, i)] = part.slice(i + 1);
  }
  return out;
}

const color = (v: string | undefined, fallback: string) => (!v ? fallback : v === 'none' ? 'transparent' : v === 'default' ? fallback : v);

/** Cell labels may be HTML; keep the text and line breaks. */
function labelText(value: string | null, style: Style): string {
  if (!value) return '';
  if (style.html !== '1' && !/<[a-z][\s\S]*>/i.test(value)) return value.trim();
  const html = value.replace(/<br\s*\/?>/gi, '\n').replace(/<\/(div|p|li|h\d)>/gi, '\n');
  const doc = new DOMParser().parseFromString(html, 'text/html');
  return (doc.body.textContent ?? '').replace(/ /g, ' ').replace(/\n{3,}/g, '\n\n').trim();
}

function font(style: Style): FontFamily {
  const f = (style.fontFamily ?? '').toLowerCase();
  if (/courier|mono|consol/.test(f)) return 'mono';
  if (/comic|architects|hand|virgil|kalam/.test(f) || style.sketch === '1') return 'hand';
  return 'sans';
}

const HEADS: Record<string, Arrowhead> = {
  classic: 'triangle',
  classicThin: 'triangle',
  block: 'triangle',
  blockThin: 'triangle',
  open: 'arrow',
  openThin: 'arrow',
  openAsync: 'arrow',
  async: 'arrow',
  diamond: 'diamond',
  diamondThin: 'diamond',
  oval: 'dot',
  circle: 'dot',
  circlePlus: 'dot',
  dash: 'bar',
  cross: 'bar',
  ERmany: 'crowfoot',
  ERoneToMany: 'crowfoot',
  ERzeroToMany: 'crowfoot',
  ERmandOne: 'bar',
  ERone: 'bar',
  ERzeroToOne: 'bar',
};

function arrowhead(name: string | undefined, fill: string | undefined, fallback: Arrowhead): Arrowhead {
  if (name === undefined) return fallback;
  if (name === 'none' || name === '') return 'none';
  const head = HEADS[name] ?? 'arrow';
  if (fill === '0' && head === 'triangle') return 'triangle-outline';
  if (fill === '0' && head === 'diamond') return 'diamond-outline';
  return head;
}

/** Best-effort match of draw.io's cloud stencils (AWS, Azure, GCP) to our icon library. */
function stencilIcon(style: Style): IconData | null {
  const found: [CloudProvider, string][] = [];
  const provider = (s: string): CloudProvider => (s.startsWith('azure') ? 'azure' : s.startsWith('gcp') ? 'gcp' : 'aws');
  for (const v of [style.resIcon, style.shape, style.prIcon]) {
    const m = v?.match(/^mxgraph\.(aws\d*|azure\d*|gcp\d*)\.(.+)$/i);
    if (m && m[2] !== 'resourceIcon' && m[2] !== 'productIcon') found.push([provider(m[1].toLowerCase()), m[2]]);
  }
  const img = style.image?.match(/img\/lib\/(azure\d*|aws\d*|gcp\d*)\/(?:[^/]+\/)*([^/]+)\.svg$/i);
  if (img) found.push([provider(img[1].toLowerCase()), img[2].replace(/^\d+-icon-service-/, '')]);
  for (const [p, raw] of found) {
    const words = raw.toLowerCase().split(/[_\s-]+/).filter(Boolean);
    const trimmed = words.filter((w) => !['azure', 'aws', 'amazon', 'google', 'cloud', 'instance', 'resource', 'service', 'services'].includes(w));
    const singular = trimmed.map((w) => w.replace(/s$/, ''));
    // most specific first: full name, without vendor words, singular, then the last word alone
    for (const q of [words, trimmed, singular, trimmed.slice(-1)]) {
      const icon = q.length ? findCloudIcon(p, q.join('-')) : null;
      if (icon) return icon;
    }
  }
  return null;
}

/** A draw.io connection constraint (fractions of the shape's box) as a binding anchor. */
function anchorOf(x: string | undefined, y: string | undefined): { anchor?: Point } {
  const ax = parseFloat(x ?? '');
  const ay = parseFloat(y ?? '');
  return Number.isFinite(ax) && Number.isFinite(ay) ? { anchor: [Math.min(1, Math.max(0, ax)), Math.min(1, Math.max(0, ay))] } : {};
}

interface Cell {
  id: string;
  parent: string;
  value: string | null;
  style: Style;
  vertex: boolean;
  edge: boolean;
  source: string | null;
  target: string | null;
  geo: Element | null;
}

function readCells(model: Element): Cell[] {
  const cells: Cell[] = [];
  const root = model.getElementsByTagName('root')[0];
  if (!root) return cells;
  for (const node of Array.from(root.children)) {
    // UserObject / object wrap an mxCell and hold the label
    const cellEl = node.nodeName === 'mxCell' ? node : node.getElementsByTagName('mxCell')[0];
    if (!cellEl) continue;
    const id = node.getAttribute('id') ?? cellEl.getAttribute('id') ?? '';
    cells.push({
      id,
      parent: cellEl.getAttribute('parent') ?? '',
      value: node.nodeName === 'mxCell' ? cellEl.getAttribute('value') : node.getAttribute('label'),
      style: parseStyle(cellEl.getAttribute('style')),
      vertex: cellEl.getAttribute('vertex') === '1',
      edge: cellEl.getAttribute('edge') === '1',
      source: cellEl.getAttribute('source'),
      target: cellEl.getAttribute('target'),
      geo: Array.from(cellEl.children).find((c) => c.getAttribute('as') === 'geometry') ?? null,
    });
  }
  return cells;
}

const attrNum = (el: Element | null | undefined, name: string, fallback = 0) => {
  const v = parseFloat(el?.getAttribute(name) ?? '');
  return Number.isFinite(v) ? v : fallback;
};

function convertPage(model: Element): XElement[] {
  const cells = readCells(model);
  const byId = new Map(cells.map((c) => [c.id, c]));
  // layers are the root's children; everything else hangs off a layer, a group or a container
  const rootId = cells.find((c) => !c.parent)?.id;
  const isLayer = (c: Cell | undefined) => !!c && c.parent === rootId && !c.vertex && !c.edge;

  // absolute position of a cell's origin (children are relative to their parent vertex)
  const originCache = new Map<string, Point>();
  const origin = (id: string): Point => {
    const c = byId.get(id);
    if (!c || !c.vertex) return [0, 0];
    if (originCache.has(id)) return originCache.get(id)!;
    const [px, py] = origin(c.parent);
    const o: Point = [px + attrNum(c.geo, 'x'), py + attrNum(c.geo, 'y')];
    originCache.set(id, o);
    return o;
  };
  // vertices whose style is "group" are invisible: their children share a group id
  const groupsOf = (c: Cell): string[] => {
    const out: string[] = [];
    let p = byId.get(c.parent);
    while (p && !isLayer(p)) {
      if (p.style.group === '1') out.push(p.id);
      p = byId.get(p.parent);
    }
    return out;
  };

  // labels of edges can be separate child cells
  const edgeLabels = new Map<string, string[]>();
  for (const c of cells) {
    const parent = byId.get(c.parent);
    if (c.vertex && parent?.edge && c.value) edgeLabels.set(parent.id, [...(edgeLabels.get(parent.id) ?? []), labelText(c.value, c.style)]);
  }

  const out: XElement[] = [];
  const shapeIds = new Set<string>();

  for (const c of cells) {
    if (!c.vertex || c.style.group === '1' || byId.get(c.parent)?.edge) continue;
    const s = c.style;
    const [x, y] = origin(c.id);
    const width = attrNum(c.geo, 'width', 120);
    const height = attrNum(c.geo, 'height', 60);
    const text = labelText(c.value, s);
    const shape = s.shape ?? '';
    const common: Partial<XElement> = {
      id: c.id,
      x,
      y,
      width,
      height,
      angle: ((parseFloat(s.rotation ?? '0') || 0) * Math.PI) / 180,
      strokeColor: color(s.strokeColor, '#000000'),
      backgroundColor: color(s.fillColor, s.fillColor === undefined && s.text !== '1' ? '#ffffff' : 'transparent'),
      fillStyle: s.fillStyle === 'hachure' ? 'hachure' : s.fillStyle === 'cross-hatch' ? 'cross-hatch' : 'solid',
      strokeWidth: parseFloat(s.strokeWidth ?? '1') || 1,
      strokeStyle: s.dashed === '1' ? (s.dashPattern?.startsWith('1 ') ? 'dotted' : 'dashed') : 'solid',
      roughness: s.sketch === '1' ? 1 : 0,
      opacity: s.opacity ? parseFloat(s.opacity) : 100,
      roundness: s.rounded === '1',
      groupIds: groupsOf(c),
      text,
      fontSize: parseFloat(s.fontSize ?? '12') || 12,
      fontFamily: font(s),
      textAlign: s.align === 'left' ? 'left' : s.align === 'right' ? 'right' : 'center',
      verticalAlign: s.verticalAlign === 'top' ? 'top' : s.verticalAlign === 'bottom' ? 'bottom' : 'middle',
      ...(c.value && /<a\s[^>]*href="([^"]+)"/i.test(c.value) ? { link: c.value.match(/<a\s[^>]*href="([^"]+)"/i)![1] } : {}),
    };
    // a label's own colour wins for text-only cells
    const fontColor = s.fontColor && s.fontColor !== 'default' ? s.fontColor : undefined;

    let el: XElement;
    if (s.text === '1' || shape === 'text' || (s.strokeColor === 'none' && s.fillColor === 'none' && text && !shape)) {
      el = fitTextElement(createElement('text', { ...common, strokeColor: fontColor ?? '#000000', backgroundColor: 'transparent', verticalAlign: 'top' }));
      // keep the text centred in the box draw.io gave it
      const dx = common.textAlign === 'center' ? (width - el.width) / 2 : common.textAlign === 'right' ? width - el.width : 0;
      const dy = common.verticalAlign === 'middle' ? (height - el.height) / 2 : common.verticalAlign === 'bottom' ? height - el.height : 0;
      el = { ...el, x: x + dx, y: y + dy };
    } else if (s.ellipse === '1' || shape === 'ellipse' || shape === 'doubleEllipse' || shape.endsWith('.ellipse')) {
      el = createElement('ellipse', common);
    } else if (s.rhombus === '1' || shape === 'rhombus' || shape === 'mxgraph.flowchart.decision') {
      el = createElement('diamond', common);
    } else if (/^mxgraph\.flowchart\.(terminator|start_[12]|on-page_reference|off-page_reference)$/.test(shape)) {
      el = createElement('ellipse', common);
    } else if (/cylinder|datastore|database|stored_data|direct_data|sequential_data/i.test(shape)) {
      el = createElement('cylinder', common);
    } else if (shape === 'note' || shape === 'note2') {
      el = createElement('sticky', { ...common, backgroundColor: common.backgroundColor === '#ffffff' ? '#fff3bf' : common.backgroundColor, textAlign: 'left', verticalAlign: 'top' });
    } else if (s.swimlane === '1' || shape === 'swimlane' || s.container === '1') {
      el = createElement('rectangle', { ...common, verticalAlign: 'top', backgroundColor: s.swimlaneFillColor ? color(s.swimlaneFillColor, 'transparent') : common.backgroundColor });
    } else {
      const icon = stencilIcon(s);
      const image = !icon && s.image && /^(data:image|https?:)/.test(s.image) ? s.image.replace(/^data:image\/(\w+),(?!.*base64)/, 'data:image/$1;base64,') : null;
      // flowchart and basic stencils are boxes at heart; only unknown pictorial stencils get a placeholder
      const stencil = s.image !== undefined || (/^mxgraph\./.test(shape) && !/^mxgraph\.(flowchart|basic|bootstrap|mockup)\./.test(shape));
      if (icon) {
        el = createElement('icon', { ...common, icon, useBrandColor: true, backgroundColor: 'transparent', strokeColor: fontColor ?? '#232f3e' });
      } else if (image) {
        el = createElement('image', { ...common, imageData: image, strokeColor: 'transparent' });
      } else if (stencil) {
        // a draw.io stencil we have no icon for: a neutral placeholder that keeps its label
        el = createElement('rectangle', { ...common, backgroundColor: 'transparent', strokeColor: '#868e96', strokeStyle: 'dashed', roundness: true });
      } else {
        el = createElement('rectangle', common);
      }
    }
    // a shape with strokeColor=none keeps no outline; its label keeps draw.io's font colour
    if (fontColor && el.type !== 'text' && el.type !== 'icon' && common.strokeColor === 'transparent') el = { ...el, textColor: fontColor };
    out.push(el);
    shapeIds.add(c.id);
  }

  for (const c of cells) {
    if (!c.edge) continue;
    const s = c.style;
    const offset = origin(c.parent);
    const pt = (name: string): Point | null => {
      const p = c.geo ? Array.from(c.geo.children).find((n) => n.getAttribute('as') === name) : null;
      return p ? [offset[0] + attrNum(p, 'x'), offset[1] + attrNum(p, 'y')] : null;
    };
    const waypoints: Point[] = Array.from(c.geo?.getElementsByTagName('Array')[0]?.getElementsByTagName('mxPoint') ?? []).map((p) => [
      offset[0] + attrNum(p, 'x'),
      offset[1] + attrNum(p, 'y'),
    ]);
    const centre = (id: string | null): Point | null => {
      const el = id ? out.find((e) => e.id === id) : undefined;
      return el ? [el.x + el.width / 2, el.y + el.height / 2] : null;
    };
    const start = centre(c.source) ?? pt('sourcePoint');
    const end = centre(c.target) ?? pt('targetPoint');
    if (!start || !end) continue;
    const label = [labelText(c.value, s), ...(edgeLabels.get(c.id) ?? [])].filter(Boolean).join('\n');
    const arrow = createElement('arrow', {
      id: c.id,
      strokeColor: color(s.strokeColor, '#000000'),
      strokeWidth: parseFloat(s.strokeWidth ?? '1') || 1,
      strokeStyle: s.dashed === '1' ? (s.dashPattern?.startsWith('1 ') ? 'dotted' : 'dashed') : 'solid',
      roughness: s.sketch === '1' ? 1 : 0,
      opacity: s.opacity ? parseFloat(s.opacity) : 100,
      roundness: true,
      backgroundColor: 'transparent',
      groupIds: groupsOf(c),
      text: label,
      fontSize: parseFloat(s.fontSize ?? '11') || 11,
      fontFamily: font(s),
      startArrowhead: arrowhead(s.startArrow, s.startFill, 'none'),
      endArrowhead: arrowhead(s.endArrow, s.endFill, 'triangle'),
      routing: /orthogonal|elbow|entityRelation/i.test(s.edgeStyle ?? '') ? 'elbow' : s.curved === '1' ? 'curved' : 'straight',
      // exitX/exitY and entryX/entryY are draw.io's fixed connection points
      startBinding: c.source && shapeIds.has(c.source) ? { elementId: c.source, ...anchorOf(s.exitX, s.exitY) } : null,
      endBinding: c.target && shapeIds.has(c.target) ? { elementId: c.target, ...anchorOf(s.entryX, s.entryY) } : null,
    });
    out.push({ ...arrow, ...normalizeLinear(arrow, [start, ...waypoints, end]) });
  }

  // clip bound arrows to their shapes' borders
  return updateBoundArrows(out);
}

/** Converts draw.io XML into one element list per page (empty pages are skipped). */
export async function convertDrawio(xml: string): Promise<DrawioPage[]> {
  await loadIcons();
  const pages = await pageModels(xml);
  return pages.map((p) => ({ name: p.name, elements: convertPage(p.model) })).filter((p) => p.elements.length);
}
