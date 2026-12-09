import { afterEach, describe, expect, it, vi } from 'vitest';
import { convertExcalidraw, loadExcalidrawLink, parseExcalidrawJSON, parseExcalidrawLink, type ExcalidrawScene } from './excalidraw';

// a small scene in Excalidraw's own element format
const ELEMENTS = [
  { id: 'r1', type: 'rectangle', x: 0, y: 0, width: 200, height: 100, angle: 0, strokeColor: '#e03131', backgroundColor: 'transparent', fillStyle: 'solid', strokeWidth: 2, strokeStyle: 'solid', roughness: 1, opacity: 100, roundness: { type: 3 }, seed: 1, groupIds: [], boundElements: [{ type: 'text', id: 't1' }] },
  { id: 't1', type: 'text', x: 50, y: 40, width: 100, height: 25, text: 'Sponsor Bank', originalText: 'Sponsor Bank', fontSize: 20, fontFamily: 5, textAlign: 'center', verticalAlign: 'middle', containerId: 'r1', strokeColor: '#e03131' },
  { id: 'r2', type: 'ellipse', x: 400, y: 0, width: 160, height: 100, strokeColor: '#1e1e1e', backgroundColor: '#a5d8ff', fillStyle: 'hachure', roundness: null },
  { id: 'a1', type: 'arrow', x: 200, y: 50, width: 200, height: 0, points: [[0, 0], [200, 0]], startBinding: { elementId: 'r1', fixedPoint: [1, 0.5001] }, endBinding: { elementId: 'r2', fixedPoint: [-0.02, 0.5] }, startArrowhead: null, endArrowhead: 'triangle_outline', elbowed: true },
  { id: 't2', type: 'text', x: 0, y: 200, width: 120, height: 25, text: 'free text', fontSize: 16, fontFamily: 3, textAlign: 'left', verticalAlign: 'top', containerId: null },
  { id: 's1', type: 'stickynote', x: 600, y: 0, width: 200, height: 200, backgroundColor: '#ffdf6b', boundElements: [{ type: 'text', id: 't3' }] },
  { id: 't3', type: 'text', text: 'note', originalText: 'note', containerId: 's1', fontSize: 20, fontFamily: 5 },
  { id: 'gone', type: 'freedraw', x: 0, y: 0, points: [[0, 0]], isDeleted: true },
  { id: 'img', type: 'image', x: 0, y: 300, width: 50, height: 50, fileId: 'f1' },
];

const scene = (files = {}): ExcalidrawScene => ({ elements: ELEMENTS, files });

describe('links', () => {
  it('recognises room and share links', () => {
    expect(parseExcalidrawLink('https://excalidraw.com/#room=abc123,keyKEY-_')).toEqual({ kind: 'room', id: 'abc123', key: 'keyKEY-_' });
    expect(parseExcalidrawLink('https://excalidraw.com/#json=5712,abcd')).toEqual({ kind: 'json', id: '5712', key: 'abcd' });
    expect(parseExcalidrawLink('https://excalidraw.com/')).toBeNull();
  });

  it('reads .excalidraw files and clipboard data, and nothing else', () => {
    expect(parseExcalidrawJSON(JSON.stringify({ type: 'excalidraw', elements: [], appState: { viewBackgroundColor: '#fff' } }))).toMatchObject({ elements: [], background: '#fff' });
    expect(parseExcalidrawJSON(JSON.stringify({ type: 'excalidraw/clipboard', elements: [] }))).not.toBeNull();
    expect(parseExcalidrawJSON(JSON.stringify({ type: 'slate', elements: [] }))).toBeNull();
    expect(parseExcalidrawJSON('not json')).toBeNull();
  });
});

describe('conversion', () => {
  const out = convertExcalidraw(scene({ f1: { dataURL: 'data:image/png;base64,AAAA' } }));
  const byId = new Map(out.map((e) => [e.id, e]));

  it('drops deleted elements and merges bound text into its container', () => {
    expect(byId.has('gone')).toBe(false);
    expect(byId.has('t1')).toBe(false);
    expect(byId.get('r1')).toMatchObject({ type: 'rectangle', text: 'Sponsor Bank', fontFamily: 'hand', roundness: true, strokeColor: '#e03131' });
    expect(byId.get('s1')).toMatchObject({ type: 'sticky', text: 'note', backgroundColor: '#ffdf6b' });
  });

  it('keeps free text with its font', () => {
    expect(byId.get('t2')).toMatchObject({ type: 'text', text: 'free text', fontFamily: 'mono' });
  });

  it('maps fills, arrowheads, elbows and fixed connection points', () => {
    expect(byId.get('r2')).toMatchObject({ type: 'ellipse', fillStyle: 'hachure', roundness: false });
    const a = byId.get('a1')!;
    expect(a).toMatchObject({ type: 'arrow', routing: 'elbow', startArrowhead: 'none', endArrowhead: 'triangle-outline' });
    expect(a.startBinding).toEqual({ elementId: 'r1', anchor: [1, 0.5001] });
    expect(a.endBinding).toEqual({ elementId: 'r2', anchor: [0, 0.5] }); // clamped into the box
  });

  it('embeds images, or leaves a placeholder when the file is missing', () => {
    expect(byId.get('img')).toMatchObject({ type: 'image', imageData: 'data:image/png;base64,AAAA' });
    const missing = convertExcalidraw(scene()).find((e) => e.id === 'img');
    expect(missing).toMatchObject({ type: 'rectangle', text: 'Image not available' });
  });
});

// ---------------------------------------------------------------------------------------------
// end-to-end: encrypt like excalidraw.com does, serve it from a fake fetch, import it

const b64 = (bytes: Uint8Array) => Buffer.from(bytes).toString('base64');

async function newKey() {
  const key = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 128 }, true, ['encrypt', 'decrypt']);
  return { key, k: (await crypto.subtle.exportKey('jwk', key)).k! };
}

async function encrypt(key: CryptoKey, data: Uint8Array<ArrayBuffer>) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  return { iv, cipher: new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, data)) };
}

/** Excalidraw's concatBuffers: [version u32][len u32][chunk]… */
function concat(...chunks: Uint8Array[]) {
  const out = new Uint8Array(4 + chunks.reduce((n, c) => n + 4 + c.length, 0));
  const view = new DataView(out.buffer);
  view.setUint32(0, 1);
  let at = 4;
  for (const c of chunks) {
    view.setUint32(at, c.length);
    out.set(c, at + 4);
    at += 4 + c.length;
  }
  return out;
}

async function deflate(data: Uint8Array<ArrayBuffer>) {
  const stream = new Blob([data]).stream().pipeThrough(new CompressionStream('deflate'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

const enc = (v: unknown) => new TextEncoder().encode(typeof v === 'string' ? v : JSON.stringify(v));

describe('loading links', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('decrypts a live-collaboration room', async () => {
    const { key, k } = await newKey();
    const { iv, cipher } = await encrypt(key, enc(ELEMENTS));
    const fetch = vi.fn(async (_url: string) => new Response(JSON.stringify({ fields: { iv: { bytesValue: b64(iv) }, ciphertext: { bytesValue: b64(cipher) } } })));
    vi.stubGlobal('fetch', fetch);
    const loaded = await loadExcalidrawLink({ kind: 'room', id: 'room1', key: k });
    expect(loaded.elements).toHaveLength(ELEMENTS.length);
    expect(String(fetch.mock.calls[0][0])).toContain('/documents/scenes/room1');
    // the key never leaves the browser
    for (const call of fetch.mock.calls) expect(String(call[0])).not.toContain(k);
  });

  it('decrypts and inflates a share link', async () => {
    const { key, k } = await newKey();
    const payload = concat(enc('null'), enc({ type: 'excalidraw', elements: ELEMENTS, appState: { name: 'My board', viewBackgroundColor: '#fafafa' } }));
    const { iv, cipher } = await encrypt(key, await deflate(payload));
    const body = concat(enc({ version: 2, compression: 'pako@1', encryption: 'AES-GCM' }), iv, cipher);
    vi.stubGlobal('fetch', vi.fn(async () => new Response(body)));
    const loaded = await loadExcalidrawLink({ kind: 'json', id: '42', key: k });
    expect(loaded).toMatchObject({ name: 'My board', background: '#fafafa' });
    expect(loaded.elements).toHaveLength(ELEMENTS.length);
  });

  it('explains a wrong key and an empty room', async () => {
    const { key } = await newKey();
    const { k: other } = await newKey();
    const { iv, cipher } = await encrypt(key, enc(ELEMENTS));
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ fields: { iv: { bytesValue: b64(iv) }, ciphertext: { bytesValue: b64(cipher) } } }))));
    await expect(loadExcalidrawLink({ kind: 'room', id: 'r', key: other })).rejects.toThrow(/decrypt/i);
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 404 })));
    await expect(loadExcalidrawLink({ kind: 'room', id: 'r', key: other })).rejects.toThrow(/no saved drawing/i);
  });
});
