/**
 * End-to-end encryption for live sessions. The room key is created in the browser and travels only
 * in the link's fragment, which browsers never send to a server. Everything sent to the relay is
 * AES-GCM ciphertext with a fresh random IV.
 *
 *   edit link   #room=<id>,<key>,<write>    write: a secret whose hash is the room ID (roomIdForWrite)
 *   view link   #room=<id>,<key>            can read the board and show a cursor, not change anything
 *
 * The relay lets a connection change the board only when it proves it holds `write`.
 */
import { roomIdForWrite } from './protocol';

const PREFIX = '#room=';
const ROOM_LINK = /^#room=([A-Za-z0-9_-]{16,40}),([A-Za-z0-9_-]{22})(?:,([A-Za-z0-9_-]{22}))?$/;

export function toBase64Url(bytes: Uint8Array): string {
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function fromBase64Url(s: string): Uint8Array {
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/** 16 random bytes as base64url (22 characters): room keys and write secrets. */
const secret = () => toBase64Url(crypto.getRandomValues(new Uint8Array(16)));

/** A new 128-bit room key, as the base64url text that goes in the link. */
export const newRoomKey = secret;

export interface RoomRef {
  id: string;
  /** base64url AES-128 key */
  key: string;
  /** The write secret, on edit links only. Without it the room is view-only for this person. */
  write?: string;
}

/** A new room you can edit: a key, a write secret, and the ID derived from that secret. */
export async function newRoom(): Promise<RoomRef & { write: string }> {
  const write = secret();
  return { id: await roomIdForWrite(write), key: secret(), write };
}

/** Reads `#room=<id>,<key>[,<write>]` from a location hash. */
export function parseRoomHash(hash: string): RoomRef | null {
  const m = ROOM_LINK.exec(hash);
  if (!m) return null;
  return m[3] ? { id: m[1], key: m[2], write: m[3] } : { id: m[1], key: m[2] };
}

/** False when an edit link's write secret doesn't belong to its room (a mistyped or tampered link). */
export const roomLinkValid = async (room: RoomRef) => !room.write || (await roomIdForWrite(room.write)) === room.id;

export const hasRoomHash = (hash = location.hash) => hash.startsWith(PREFIX);

/** The link to a room: an edit link when `room` has the write secret and `view` isn't set. */
export const roomLink = (room: RoomRef, view = false) =>
  `${location.origin}${location.pathname}${PREFIX}${room.id},${room.key}${room.write && !view ? `,${room.write}` : ''}`;

/** The room's keys: one for AES-GCM, and the join token the relay checks. */
export interface RoomKeys {
  aes: CryptoKey;
  /** hex HMAC-SHA-256(key, "slate-room-auth:" + id); proves knowledge of the key without revealing it */
  auth: string;
}

export async function importRoomKeys(room: RoomRef): Promise<RoomKeys> {
  const raw = fromBase64Url(room.key);
  if (raw.length !== 16) throw new Error('bad room key');
  const aes = await crypto.subtle.importKey('raw', raw as BufferSource, { name: 'AES-GCM' }, false, ['encrypt', 'decrypt']);
  const hmac = await crypto.subtle.importKey('raw', raw as BufferSource, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', hmac, new TextEncoder().encode(`slate-room-auth:${room.id}`));
  const auth = [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, '0')).join('');
  return { aes, auth };
}

/** [12-byte IV][ciphertext + tag] */
export async function encrypt(key: CryptoKey, data: Uint8Array): Promise<Uint8Array> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, data as BufferSource));
  const out = new Uint8Array(12 + ct.length);
  out.set(iv);
  out.set(ct, 12);
  return out;
}

/** Throws when the data was not encrypted with this key or was changed on the way. */
export async function decrypt(key: CryptoKey, data: Uint8Array): Promise<Uint8Array> {
  if (data.length < 12 + 16) throw new Error('ciphertext too short');
  const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: data.subarray(0, 12) as BufferSource }, key, data.subarray(12) as BufferSource);
  return new Uint8Array(pt);
}
