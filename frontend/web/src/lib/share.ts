import type { XDrawFile } from '../types';
import { inflateLimited } from './inflate';

/**
 * Serverless sharing: the board is deflate-compressed and base64url-encoded into the URL
 * fragment (#share=…). Fragments are never sent to a web server, so the board stays between
 * the sender and the recipient. Opening the link imports a copy into the recipient's browser.
 */
const PREFIX = '#share=';
/** Practical limit for links in chat apps and browsers. */
export const MAX_LINK_CHARS = 1_500_000;

async function streamBytes(data: Uint8Array, stream: CompressionStream | DecompressionStream): Promise<Uint8Array> {
  const out = new Response(new Blob([data as BlobPart]).stream().pipeThrough(stream));
  return new Uint8Array(await out.arrayBuffer());
}

function toBase64Url(bytes: Uint8Array): string {
  let bin = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) bin += String.fromCharCode(...bytes.subarray(i, i + chunk));
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(s: string): Uint8Array {
  const b64 = s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4);
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export async function encodeShareLink(file: XDrawFile): Promise<string> {
  const json = new TextEncoder().encode(JSON.stringify(file));
  const packed = await streamBytes(json, new CompressionStream('deflate-raw'));
  return `${location.origin}${location.pathname}${PREFIX}${toBase64Url(packed)}`;
}

export async function decodeShareHash(hash: string): Promise<XDrawFile | null> {
  if (!hash.startsWith(PREFIX)) return null;
  try {
    const bytes = await inflateLimited(fromBase64Url(hash.slice(PREFIX.length)));
    const data = JSON.parse(new TextDecoder().decode(bytes));
    return data?.type === 'slate' && Array.isArray(data.elements) ? (data as XDrawFile) : null;
  } catch {
    return null;
  }
}

export const hasShareHash = () => location.hash.startsWith(PREFIX);
