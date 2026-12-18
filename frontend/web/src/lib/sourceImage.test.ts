import { describe, expect, it } from 'vitest';
import { crc32 } from 'node:zlib';
import { readImageSource, readPngSource, readSvgSource, withPngSource, withSvgSource } from './sourceImage';
import type { XDrawFile } from '../types';

const board = { type: 'canvas-board', version: 1, name: 'Plan', elements: [{ id: 'a', type: 'rectangle' }], code: 'Web > API' } as unknown as XDrawFile;
// a 1×1 PNG
const PNG = Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='), (c) => c.charCodeAt(0));
const SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10" viewBox="0 0 10 10"><rect width="10" height="10"/></svg>';

/** The PNG's chunks, each checked against its CRC. */
function chunks(b: Uint8Array) {
  const view = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const out: { type: string; ok: boolean }[] = [];
  for (let p = 8; p < b.length; ) {
    const len = view.getUint32(p);
    const type = String.fromCharCode(...b.subarray(p + 4, p + 8));
    out.push({ type, ok: crc32(b.subarray(p + 4, p + 8 + len)) === view.getUint32(p + 8 + len) });
    p += 12 + len;
  }
  return out;
}

describe('pictures that carry their board', () => {
  it('keeps the board in an SVG’s metadata, where viewers ignore it', async () => {
    const svg = await withSvgSource(SVG, board);
    expect(svg).toMatch(/^<svg [^>]*><metadata id="canvas-board" data-encoding="deflate-raw;base64">[A-Za-z0-9+/=]+<\/metadata><rect/);
    expect(new DOMParser().parseFromString(svg, 'image/svg+xml').querySelector('parsererror')).toBeNull();
    expect(await readSvgSource(svg)).toEqual(board);
  });

  it('keeps the board in a PNG text chunk before its end, the file still valid', async () => {
    const png = await withPngSource(PNG, board);
    const list = chunks(png);
    expect(list.map((c) => c.type)).toEqual(['IHDR', 'IDAT', 'tEXt', 'IEND']);
    expect(list.every((c) => c.ok)).toBe(true);
    expect(await readPngSource(png)).toEqual(board);
  });

  it('replaces the board a PNG already kept', async () => {
    const twice = await withPngSource(await withPngSource(PNG, board), { ...board, name: 'Second' });
    expect(chunks(twice).filter((c) => c.type === 'tEXt')).toHaveLength(1);
    expect((await readPngSource(twice))?.name).toBe('Second');
  });

  it('finds nothing in plain pictures, other files or broken data', async () => {
    expect(await readPngSource(PNG)).toBeNull();
    expect(await readSvgSource(SVG)).toBeNull();
    expect(await readSvgSource('<svg><metadata id="canvas-board" data-encoding="deflate-raw;base64">AAAA</metadata></svg>')).toBeNull();
    expect(await readPngSource(new TextEncoder().encode('not a png at all, really'))).toBeNull();
    expect(await withPngSource(new Uint8Array([1, 2, 3]), board)).toEqual(new Uint8Array([1, 2, 3]));
  });

  it('reads a dropped or opened file by its type or name', async () => {
    const svg = new File([await withSvgSource(SVG, board)], 'plan.svg', { type: 'image/svg+xml' });
    const png = new File([(await withPngSource(PNG, board)) as BlobPart], 'plan.png', { type: '' });
    expect((await readImageSource(svg))?.name).toBe('Plan');
    expect((await readImageSource(png))?.name).toBe('Plan');
    expect(await readImageSource(new File(['{}'], 'plan.json', { type: 'application/json' }))).toBeNull();
  });
});
