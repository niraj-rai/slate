/**
 * Import from Excalidraw: live-collaboration room links (#room=id,key), share links
 * (#json=id,key), .excalidraw files and Excalidraw clipboard data.
 *
 * Room and share-link scenes are stored end-to-end encrypted on excalidraw.com's backends;
 * the key is the part after the comma in the link's #fragment. We fetch the encrypted data
 * and decrypt it here in the browser — the key itself is never sent anywhere.
 */
import type { Arrowhead, CanvasStyle, FillStyle, FontFamily, StrokeStyle, TextAlign, VerticalAlign, XElement } from '../types';
import { createElement, fitTextElement } from './element';
import { t } from '../i18n';

// public configuration of excalidraw.com (from its open-source app, excalidraw-app/.env.production)
const FIRESTORE_DOC = 'https://firestore.googleapis.com/v1/projects/excalidraw-room-persistence/databases/(default)/documents/scenes/';
const FIREBASE_API_KEY = 'AIzaSyAd15pYlMci_xIp9ko6wkEsDzAAA0Dn0RU';
const STORAGE = 'https://firebasestorage.googleapis.com/v0/b/excalidraw-room-persistence.appspot.com/o/';
const SHARE_BACKEND = 'https://json.excalidraw.com/api/v2/';

/** An element as Excalidraw stores it (only the fields we read). */
type ExElement = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
type ExFiles = Record<string, { dataURL?: string; mimeType?: string }>;

export interface ExcalidrawScene {
  elements: ExElement[];
  files: ExFiles;
  name?: string;
  background?: string;
}

export type ExcalidrawLink = { kind: 'room' | 'json'; id: string; key: string };

/** Recognises excalidraw.com room links (#room=…) and share links (#json=…). */
export function parseExcalidrawLink(input: string): ExcalidrawLink | null {
  const m = input.trim().match(/#(room|json)=([A-Za-z0-9_-]+),([A-Za-z0-9_-]+)/);
  return m ? { kind: m[1] as 'room' | 'json', id: m[2], key: m[3] } : null;
}

// ---------------------------------------------------------------------------------------------
// decryption & decoding (formats from excalidraw's packages/excalidraw/data/{encryption,encode}.ts)

const IV_BYTES = 12;

function base64ToBytes(b64: string): Uint8Array<ArrayBuffer> {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function decrypt(iv: Uint8Array<ArrayBuffer>, data: Uint8Array<ArrayBuffer>, key: string): Promise<Uint8Array<ArrayBuffer>> {
  const cryptoKey = await crypto.subtle.importKey(
    'jwk',
    { alg: 'A128GCM', ext: true, k: key, key_ops: ['encrypt', 'decrypt'], kty: 'oct' },
    { name: 'AES-GCM', length: 128 },
    false,
    ['decrypt'],
  );
  return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, cryptoKey, data));
}

/** zlib inflate (pako's default format) with the browser's built-in DecompressionStream. */
async function inflate(data: Uint8Array<ArrayBuffer>): Promise<Uint8Array<ArrayBuffer>> {
  const stream = new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

/** Splits Excalidraw's concatenated buffers: [version u32][len u32][chunk]… */
function splitBuffers(buf: Uint8Array<ArrayBuffer>): Uint8Array<ArrayBuffer>[] {
  const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  const chunks: Uint8Array<ArrayBuffer>[] = [];
  let cursor = 4; // skip the version
  while (cursor < buf.byteLength) {
    const size = view.getUint32(cursor);
    cursor += 4;
    chunks.push(buf.slice(cursor, cursor + size));
    cursor += size;
  }
  return chunks;
}

/** Excalidraw's compressData() format: [encodingInfo, iv, encrypted([metadata, data])]. */
async function decompressData(buf: Uint8Array<ArrayBuffer>, key: string): Promise<{ metadata: unknown; data: Uint8Array<ArrayBuffer> }> {
  const [encoding, iv, payload] = splitBuffers(buf);
  const info = JSON.parse(new TextDecoder().decode(encoding)) as { compression?: string };
  let plain = await decrypt(iv, payload, key);
  if (info.compression) plain = await inflate(plain);
  const [metadata, data] = splitBuffers(plain);
  return { metadata: JSON.parse(new TextDecoder().decode(metadata)), data };
}

const decodeJSON = (bytes: Uint8Array) => JSON.parse(new TextDecoder().decode(bytes));

// ---------------------------------------------------------------------------------------------
// fetching

async function loadRoom(id: string, key: string): Promise<ExcalidrawScene> {
  const res = await fetch(`${FIRESTORE_DOC}${encodeURIComponent(id)}?key=${FIREBASE_API_KEY}`);
  if (res.status === 404) throw new Error(t('dialogs.excalidrawNoRoomDrawing'));
  if (!res.ok) throw new Error(t('dialogs.excalidrawServerError', { status: res.status }));
  const doc = (await res.json()) as { fields?: { iv?: { bytesValue: string }; ciphertext?: { bytesValue: string } } };
  const iv = doc.fields?.iv?.bytesValue;
  const ciphertext = doc.fields?.ciphertext?.bytesValue;
  if (!iv || !ciphertext) throw new Error(t('dialogs.excalidrawRoomEmpty'));
  const elements = decodeJSON(await decrypt(base64ToBytes(iv), base64ToBytes(ciphertext), key).catch(wrongKey)) as ExElement[];
  return { elements, files: await loadFiles(`files/rooms/${id}`, key, elements), name: 'Excalidraw room' };
}

async function loadShareLink(id: string, key: string): Promise<ExcalidrawScene> {
  const res = await fetch(`${SHARE_BACKEND}${encodeURIComponent(id)}`);
  if (res.status === 404) throw new Error(t('dialogs.excalidrawLinkNotFound'));
  if (!res.ok) throw new Error(t('dialogs.excalidrawServerError', { status: res.status }));
  const buf = new Uint8Array(await res.arrayBuffer());
  let data: { elements?: ExElement[]; appState?: { name?: string; viewBackgroundColor?: string } };
  try {
    data = decodeJSON((await decompressData(buf, key)).data);
  } catch {
    // older links: [iv][encrypted json], or a fixed all-zero iv
    data = decodeJSON(
      await decrypt(buf.slice(0, IV_BYTES), buf.slice(IV_BYTES), key)
        .catch(() => decrypt(new Uint8Array(IV_BYTES), buf, key))
        .catch(wrongKey),
    );
  }
  const elements = data.elements ?? [];
  return {
    elements,
    files: await loadFiles(`files/shareLinks/${id}`, key, elements),
    name: data.appState?.name,
    background: data.appState?.viewBackgroundColor,
  };
}

function wrongKey(): never {
  throw new Error(t('dialogs.excalidrawDecryptFailed'));
}

/** Images live next to the scene, each encrypted with the same key. Missing ones are skipped. */
async function loadFiles(prefix: string, key: string, elements: ExElement[]): Promise<ExFiles> {
  const ids = [...new Set(elements.filter((e) => e.type === 'image' && !e.isDeleted && e.fileId).map((e) => e.fileId as string))];
  const files: ExFiles = {};
  await Promise.all(
    ids.map(async (fileId) => {
      try {
        const res = await fetch(`${STORAGE}${encodeURIComponent(`${prefix}/${fileId}`)}?alt=media`);
        if (!res.ok) return;
        const { data, metadata } = await decompressData(new Uint8Array(await res.arrayBuffer()), key);
        files[fileId] = { dataURL: new TextDecoder().decode(data), mimeType: (metadata as { mimeType?: string } | null)?.mimeType };
      } catch {
        /* image unavailable */
      }
    }),
  );
  return files;
}

/** Loads the scene behind an excalidraw.com room or share link. */
export function loadExcalidrawLink(link: ExcalidrawLink): Promise<ExcalidrawScene> {
  return link.kind === 'room' ? loadRoom(link.id, link.key) : loadShareLink(link.id, link.key);
}

/** Reads a .excalidraw file or Excalidraw clipboard JSON; null if it isn't one. */
export function parseExcalidrawJSON(text: string): ExcalidrawScene | null {
  try {
    const data = JSON.parse(text);
    if ((data?.type === 'excalidraw' || data?.type === 'excalidraw/clipboard') && Array.isArray(data.elements)) {
      return { elements: data.elements, files: data.files ?? {}, name: data.appState?.name, background: data.appState?.viewBackgroundColor };
    }
  } catch {
    /* not json */
  }
  return null;
}

// ---------------------------------------------------------------------------------------------
// conversion

const FONTS: Record<number, FontFamily> = { 1: 'hand', 2: 'sans', 3: 'mono', 5: 'hand', 6: 'sans', 7: 'sans', 8: 'mono', 9: 'sans', 10: 'sans' };
const HEADS: Record<string, Arrowhead> = {
  arrow: 'arrow',
  bar: 'bar',
  dot: 'dot',
  circle: 'dot',
  circle_outline: 'dot',
  triangle: 'triangle',
  triangle_outline: 'triangle-outline',
  diamond: 'diamond',
  diamond_outline: 'diamond-outline',
  crowfoot_one: 'crowfoot',
  crowfoot_many: 'crowfoot',
  crowfoot_one_or_many: 'crowfoot',
};
const FILLS: Record<string, FillStyle> = { solid: 'solid', hachure: 'hachure', 'cross-hatch': 'cross-hatch', zigzag: 'hachure', 'zigzag-line': 'hachure', dots: 'cross-hatch' };
const STROKES: Record<string, StrokeStyle> = { solid: 'solid', dashed: 'dashed', dotted: 'dotted' };
const ALIGNS: Record<string, TextAlign> = { left: 'left', center: 'center', right: 'right' };
const VALIGNS: Record<string, VerticalAlign> = { top: 'top', middle: 'middle', bottom: 'bottom' };

const num = (v: unknown, fallback: number) => (typeof v === 'number' && Number.isFinite(v) ? v : fallback);

function textProps(t: ExElement): Partial<XElement> {
  return {
    fontSize: num(t.fontSize, 20),
    fontFamily: FONTS[t.fontFamily] ?? 'hand',
    textAlign: ALIGNS[t.textAlign] ?? 'center',
    verticalAlign: VALIGNS[t.verticalAlign] ?? 'middle',
  };
}

/** Converts Excalidraw elements to Slate elements (ids, groups and bindings are kept). */
export function convertExcalidraw(scene: ExcalidrawScene): XElement[] {
  const live = scene.elements.filter((e) => e && !e.isDeleted);
  const ids = new Set(live.map((e) => e.id as string));
  // text bound to a shape or arrow becomes that element's label
  const labels = new Map<string, ExElement>();
  for (const e of live) if (e.type === 'text' && e.containerId && ids.has(e.containerId)) labels.set(e.containerId, e);

  const out: XElement[] = [];
  for (const e of live) {
    if (e.type === 'text' && labels.get(e.containerId) === e) continue;
    const label = labels.get(e.id);
    const common: Partial<XElement> = {
      id: e.id,
      x: num(e.x, 0),
      y: num(e.y, 0),
      width: Math.abs(num(e.width, 0)),
      height: Math.abs(num(e.height, 0)),
      angle: num(e.angle, 0),
      strokeColor: e.strokeColor ?? '#1e1e1e',
      backgroundColor: e.backgroundColor ?? 'transparent',
      fillStyle: FILLS[e.fillStyle] ?? 'solid',
      strokeWidth: num(e.strokeWidth, 2),
      strokeStyle: STROKES[e.strokeStyle] ?? 'solid',
      roughness: num(e.roughness, 1),
      opacity: num(e.opacity, 100),
      roundness: !!e.roundness,
      seed: num(e.seed, 1),
      locked: !!e.locked,
      groupIds: Array.isArray(e.groupIds) ? e.groupIds : [],
      ...(e.link ? { link: e.link } : {}),
      ...(label ? { text: label.originalText ?? label.text ?? '', ...textProps(label) } : {}),
    };

    switch (e.type) {
      case 'rectangle':
      case 'diamond':
      case 'ellipse':
        out.push(createElement(e.type, common));
        break;
      case 'stickynote':
        out.push(createElement('sticky', { verticalAlign: 'top', textAlign: 'left', ...common }));
        break;
      case 'text': {
        const el = fitTextElement(createElement('text', { ...common, text: e.text ?? '', ...textProps(e), verticalAlign: 'top' }));
        // keep the text anchored where Excalidraw had it (our fonts measure a little differently)
        const shift = el.textAlign === 'center' ? (common.width! - el.width) / 2 : el.textAlign === 'right' ? common.width! - el.width : 0;
        out.push({ ...el, x: el.x + shift });
        break;
      }
      case 'arrow':
      case 'line': {
        const points = (Array.isArray(e.points) && e.points.length ? e.points : [[0, 0]]) as [number, number][];
        // Excalidraw's fixedPoint (fractions of the shape's box) becomes a connection point
        const bind = (b: { elementId?: string; fixedPoint?: [number, number] | null } | null) => {
          if (!b?.elementId || !ids.has(b.elementId)) return null;
          const fp = b.fixedPoint;
          const clamp = (v: number) => Math.min(1, Math.max(0, v));
          return Array.isArray(fp) && fp.length === 2 ? { elementId: b.elementId, anchor: [clamp(fp[0]), clamp(fp[1])] as [number, number] } : { elementId: b.elementId };
        };
        out.push(
          createElement(e.type, {
            ...common,
            points: points.map(([px, py]) => [px, py] as [number, number]),
            startBinding: bind(e.startBinding),
            endBinding: bind(e.endBinding),
            startArrowhead: HEADS[e.startArrowhead] ?? 'none',
            endArrowhead: HEADS[e.endArrowhead] ?? 'none',
            routing: e.elbowed ? 'elbow' : e.roundness && points.length > 2 ? 'curved' : 'straight',
          }),
        );
        break;
      }
      case 'freedraw': {
        const points = (Array.isArray(e.points) && e.points.length ? e.points : [[0, 0]]) as [number, number][];
        out.push(createElement('freedraw', { ...common, points, pressures: e.simulatePressure === false && Array.isArray(e.pressures) ? e.pressures : [] }));
        break;
      }
      case 'frame':
      case 'magicframe':
        out.push(createElement('frame', { ...common, name: e.name ?? 'Frame' }));
        break;
      case 'image': {
        const dataURL = scene.files[e.fileId]?.dataURL;
        out.push(
          dataURL
            ? createElement('image', { ...common, imageData: dataURL, strokeColor: 'transparent' })
            : createElement('rectangle', { ...common, text: 'Image not available', strokeStyle: 'dashed', fontFamily: 'sans', fontSize: 14 }),
        );
        break;
      }
      case 'embeddable':
      case 'iframe':
        out.push(createElement('rectangle', { ...common, text: e.link ?? 'Embed', fontFamily: 'sans', fontSize: 14 }));
        break;
      default:
        break; // selection, laser trails and unknown types
    }
  }
  return out;
}

/** The canvas to use for an imported board: Excalidraw's background colour, plain. */
export function importedCanvas(scene: ExcalidrawScene): CanvasStyle | undefined {
  return scene.background ? { background: scene.background, pattern: 'none' } : undefined;
}
