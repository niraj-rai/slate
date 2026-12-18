import type { XDrawFile } from '../types';
import { isBoardFile } from './boardFile';
import { inflateLimited } from './inflate';

/**
 * Pictures that carry their board: an exported SVG or PNG with the board kept inside, so it can be
 * opened again and edited after it has been through a note app, a chat or an email that keeps only
 * pictures (Evernote, OneNote, Bear, Apple Notes…). See docs/note-app-plugins.md.
 *
 * - SVG: `<metadata id="canvas-board" data-encoding="deflate-raw;base64">…</metadata>`, first thing
 *   inside `<svg>`. Viewers ignore it.
 * - PNG: a `tEXt` chunk with the keyword `canvas-board`, before `IEND`. Viewers ignore it, and so
 *   does every program that copies the file as it is. (A re-encoded copy, such as one pasted
 *   through the clipboard, loses it.)
 *
 * Either way the board is the board file's JSON, deflated and base64-encoded.
 */
export const SOURCE_KEY = 'canvas-board';
const ENCODING = 'deflate-raw;base64';

function toBase64(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

function fromBase64(s: string): Uint8Array {
  const bin = atob(s.replace(/\s+/g, ''));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function pack(file: XDrawFile): Promise<string> {
  const json = new TextEncoder().encode(JSON.stringify(file));
  const out = new Response(new Blob([json as BlobPart]).stream().pipeThrough(new CompressionStream('deflate-raw')));
  return toBase64(new Uint8Array(await out.arrayBuffer()));
}

async function unpack(payload: string): Promise<XDrawFile | null> {
  try {
    const data = JSON.parse(new TextDecoder().decode(await inflateLimited(fromBase64(payload))));
    return isBoardFile(data) ? data : null;
  } catch {
    return null;
  }
}

// ---- SVG

/** The SVG with the board kept inside it. */
export async function withSvgSource(svg: string, file: XDrawFile): Promise<string> {
  const open = /<svg\b[^>]*>/.exec(svg);
  if (!open) return svg;
  const at = open.index + open[0].length;
  return `${svg.slice(0, at)}<metadata id="${SOURCE_KEY}" data-encoding="${ENCODING}">${await pack(file)}</metadata>${svg.slice(at)}`;
}

/** The board kept in an SVG's text, or null. */
export async function readSvgSource(svg: string): Promise<XDrawFile | null> {
  const m = new RegExp(`<metadata\\s+id="${SOURCE_KEY}"\\s+data-encoding="${ENCODING}">([A-Za-z0-9+/=\\s]+)</metadata>`).exec(svg);
  return m ? unpack(m[1]) : null;
}

// ---- PNG

const PNG_SIGNATURE = [137, 80, 78, 71, 13, 10, 26, 10];

let crcTable: Uint32Array | null = null;
function crc32(bytes: Uint8Array): number {
  if (!crcTable) {
    crcTable = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      crcTable[n] = c >>> 0;
    }
  }
  let c = 0xffffffff;
  for (const b of bytes) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

const isPng = (b: Uint8Array) => b.length > 20 && PNG_SIGNATURE.every((v, i) => b[i] === v);
const latin1 = (s: string) => Uint8Array.from(s, (ch) => ch.charCodeAt(0) & 0xff);

/** A PNG chunk: length, type, data, CRC of type and data. */
function chunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, data.length);
  out.set(latin1(type), 4);
  out.set(data, 8);
  view.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)));
  return out;
}

/** Each chunk's type, and where its data is. */
function* chunks(b: Uint8Array): Generator<{ type: string; start: number; data: Uint8Array }> {
  const view = new DataView(b.buffer, b.byteOffset, b.byteLength);
  let p = 8;
  while (p + 12 <= b.length) {
    const len = view.getUint32(p);
    if (p + 12 + len > b.length) return;
    yield { type: String.fromCharCode(...b.subarray(p + 4, p + 8)), start: p, data: b.subarray(p + 8, p + 8 + len) };
    p += 12 + len;
  }
}

/** The PNG's bytes with the board kept inside, before its end; any board it already kept is replaced. */
export async function withPngSource(png: Uint8Array, file: XDrawFile): Promise<Uint8Array> {
  if (!isPng(png)) return png;
  const parts: Uint8Array[] = [png.subarray(0, 8)];
  const text = chunk('tEXt', latin1(`${SOURCE_KEY}\0${await pack(file)}`));
  let ended = false;
  for (const c of chunks(png)) {
    const whole = png.subarray(c.start, c.start + 12 + c.data.length);
    if (c.type === 'tEXt' && keyword(c.data) === SOURCE_KEY) continue;
    if (c.type === 'IEND') {
      parts.push(text);
      ended = true;
    }
    parts.push(whole);
  }
  if (!ended) return png;
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

function keyword(data: Uint8Array): string {
  const zero = data.indexOf(0);
  return zero < 0 ? '' : String.fromCharCode(...data.subarray(0, zero));
}

/** The board kept in a PNG's bytes, or null. */
export async function readPngSource(png: Uint8Array): Promise<XDrawFile | null> {
  if (!isPng(png)) return null;
  for (const c of chunks(png)) {
    if (c.type === 'tEXt' && keyword(c.data) === SOURCE_KEY) return unpack(new TextDecoder('latin1').decode(c.data.subarray(c.data.indexOf(0) + 1)));
    if (c.type === 'IEND') break;
  }
  return null;
}

// ---- files

/** The board kept in a picture file (SVG or PNG), or null for any other file. */
export async function readImageSource(file: Blob & { name?: string }): Promise<XDrawFile | null> {
  const name = file.name ?? '';
  if (file.type === 'image/svg+xml' || /\.svg$/i.test(name)) return readSvgSource(await file.text());
  if (file.type === 'image/png' || /\.png$/i.test(name)) return readPngSource(new Uint8Array(await file.arrayBuffer()));
  return null;
}
