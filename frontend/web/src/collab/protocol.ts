/**
 * Wire protocol between the app and the collaboration relay. Shared by the browser client, the
 * Cloudflare Worker and the Node dev relay, so it uses nothing but typed arrays.
 *
 * Every frame is binary: one type byte, a small plain header, then an encrypted payload the relay
 * can't read. Frames larger than MAX_FRAME are split into CHUNK frames and put back together on
 * the other side.
 *
 *   client → relay   AUTH       [4][ascii token[,write]]      must be the first frame; nothing else is accepted before it.
 *                                                                 `write` (edit links only) lets the connection change the board
 *                    UPDATE     [1][payload]                  a Yjs update: stored and passed on
 *                    AWARENESS  [2][u32 clientId][payload]    cursor/selection: passed on only
 *                    SNAPSHOT   [3][u32 upToSeq][payload]     whole board, replaces stored updates ≤ upToSeq
 *   relay → client   UPDATE     [17][u32 seq][payload]
 *                    AWARENESS  [18][u32 clientId][payload]
 *                    VIEWER     [24][u32 clientId][payload]    AWARENESS from a view-only connection
 *                    SNAPSHOT   [19][u32 upToSeq][payload]    sent first when joining
 *                    SYNCED     [20][u32 seq]                 catch-up finished; seq of the last stored update
 *                    LEFT       [21][u32 clientId]            a connection closed: drop its cursor
 *                    ACK        [22][u32 seq]                 the seq given to your own UPDATE
 *                    ERROR      [23][type][utf-8 code]        type: the kind of client message refused (0: the connection)
 *   both ways        CHUNK      [9][u32 msgId][u16 index][u16 count][bytes]
 *
 * Every UPDATE gets exactly one reply, ACK or ERROR, in order, even when it was sent in chunks:
 * the client keeps a queue of unacknowledged updates that relies on this.
 */

export const C_UPDATE = 1;
export const C_AWARENESS = 2;
export const C_SNAPSHOT = 3;
/** The join token travels in this first frame, never in the URL, so it can't end up in request logs. */
export const C_AUTH = 4;
export const S_UPDATE = 17;
export const S_AWARENESS = 18;
export const S_SNAPSHOT = 19;
export const S_SYNCED = 20;
export const S_LEFT = 21;
export const S_ACK = 22;
export const S_ERROR = 23;
/** Presence from a view-only connection: it can't be editing anything, so its `editing` and selection are ignored. */
export const S_AWARENESS_VIEW = 24;
export const CHUNK = 9;

/** Largest single WebSocket frame either side sends; the relay refuses bigger ones. */
export const MAX_FRAME = 256 * 1024;
/** Largest first frame (AUTH) the relay accepts before a connection has joined. */
export const MAX_AUTH_FRAME = 128;
/** Encrypted board data a room may hold (snapshot plus stored updates). */
export const ROOM_BYTES = 20 * 1024 * 1024;
/**
 * Largest message after reassembly. A snapshot can't be split, so this is a little more than a
 * whole room; one change that big would not fit in the room anyway.
 */
export const MAX_MESSAGE = ROOM_BYTES + 1024 * 1024;
/** Clients split bulk writes (starting a session from a board) into updates of about this size. */
export const BATCH_BYTES = 2 * 1024 * 1024;

/** `read-only`: an update or snapshot from a view-only connection. */
export type ErrorCode = 'auth' | 'room-full' | 'too-large' | 'rate' | 'bad-frame' | 'busy' | 'read-only';

/** A frame with a type byte and a u32 header, followed by the payload. */
export function frame(type: number, header: number | null, payload?: Uint8Array): Uint8Array {
  const head = header === null ? 1 : 5;
  const out = new Uint8Array(head + (payload?.length ?? 0));
  out[0] = type;
  if (header !== null) new DataView(out.buffer).setUint32(1, header >>> 0);
  if (payload) out.set(payload, head);
  return out;
}

/** The first frame a client sends: its join token, and the write secret for edit links. */
export const authFrame = (token: string, write?: string) => {
  const text = new TextEncoder().encode(write ? `${token},${write}` : token);
  const out = new Uint8Array(1 + text.length);
  out[0] = C_AUTH;
  out.set(text, 1);
  return out;
};

/** An ERROR reply; `type` is the kind of client message it answers (C_UPDATE…), or 0 for the connection itself. */
export const errorFrame = (code: ErrorCode, type = 0) => {
  const text = new TextEncoder().encode(code);
  const out = new Uint8Array(2 + text.length);
  out[0] = S_ERROR;
  out[1] = type;
  out.set(text, 2);
  return out;
};

/** Reads an ERROR frame's payload (as returned by parse): which message kind it answers, and why. */
export const readError = (payload: Uint8Array) => ({ type: payload[0] ?? 0, code: new TextDecoder().decode(payload.subarray(1)) });

export interface Parsed {
  type: number;
  /** The u32 header for types that have one. */
  header: number;
  payload: Uint8Array;
}

const WITH_HEADER = new Set([C_AWARENESS, C_SNAPSHOT, S_UPDATE, S_AWARENESS, S_AWARENESS_VIEW, S_SNAPSHOT, S_SYNCED, S_LEFT, S_ACK]);

/** Splits a (reassembled) frame into its parts, or null when it is malformed. */
export function parse(data: Uint8Array): Parsed | null {
  if (data.length < 1) return null;
  const type = data[0];
  if (WITH_HEADER.has(type)) {
    if (data.length < 5) return null;
    const header = new DataView(data.buffer, data.byteOffset, data.byteLength).getUint32(1);
    return { type, header, payload: data.subarray(5) };
  }
  if (type === C_UPDATE || type === C_AUTH || type === S_ERROR) return { type, header: 0, payload: data.subarray(1) };
  return null;
}

/** Splits a frame into CHUNK frames when it is larger than MAX_FRAME; otherwise returns it as is. */
/** The client IDs whose states a Yjs awareness update carries: [varuint count]([varuint id][varuint clock][varstring state])*. */
export function awarenessClients(update: Uint8Array): number[] {
  let pos = 0;
  const uint = () => {
    let n = 0;
    for (let mult = 1; ; mult *= 128) {
      if (pos >= update.length) throw new Error('truncated');
      const b = update[pos++];
      n += (b & 0x7f) * mult;
      if (b < 0x80) return n;
    }
  };
  const ids: number[] = [];
  for (let count = uint(); count > 0; count--) {
    ids.push(uint());
    uint();
    pos += uint();
  }
  return ids;
}

export function split(data: Uint8Array, msgId: number, max = MAX_FRAME): Uint8Array[] {
  if (data.length <= max) return [data];
  const body = max - 9;
  const count = Math.ceil(data.length / body);
  if (count > 0xffff) throw new Error('message too large');
  const out: Uint8Array[] = [];
  for (let i = 0; i < count; i++) {
    const part = data.subarray(i * body, (i + 1) * body);
    const f = new Uint8Array(9 + part.length);
    const v = new DataView(f.buffer);
    f[0] = CHUNK;
    v.setUint32(1, msgId >>> 0);
    v.setUint16(5, i);
    v.setUint16(7, count);
    f.set(part, 9);
    out.push(f);
  }
  return out;
}

/** A message that could not be put back together; reported once per message. */
export class ReassemblyError extends Error {
  readonly code: 'too-large' | 'bad-frame';
  /** The kind of message it was (its first byte), or 0 when unknown. */
  readonly type: number;
  constructor(code: 'too-large' | 'bad-frame', type: number) {
    super(code);
    this.code = code;
    this.type = type;
  }
}

/**
 * Puts CHUNK frames back together. Chunks of one message arrive in order on one connection, so
 * only one message is assembled at a time. A message that fails (out of order, over the limit,
 * or refused by the caller with fail()) is reported once; its remaining chunks are dropped quietly.
 */
export class Reassembler {
  private id = -1;
  private next = 0;
  private count = 0;
  private type = 0;
  private parts: Uint8Array[] = [];
  private size = 0;
  /** A failed message whose remaining chunks are ignored. */
  private failed = -1;
  private readonly limit: number;
  constructor(limit = MAX_MESSAGE) {
    this.limit = limit;
  }

  /** Bytes held for the message being put together (0 between messages). */
  get buffered() {
    return this.size;
  }

  /** Returns a whole frame, or null while more chunks are needed (or the rest of a failed one arrives). */
  push(data: Uint8Array): Uint8Array | null {
    if (data[0] !== CHUNK) return data;
    if (data.length < 10) throw new ReassemblyError('bad-frame', 0);
    const { id, index, count } = chunkHeader(data);
    if (id === this.failed) {
      if (index >= count - 1) this.failed = -1;
      return null;
    }
    if (index === 0) {
      this.reset();
      this.id = id;
      this.count = count;
      this.type = data[9];
    }
    if (id !== this.id || index !== this.next || count !== this.count || count < 2) {
      const type = id === this.id ? this.type : index === 0 ? data[9] : 0;
      this.giveUp(id, index, count);
      throw new ReassemblyError('bad-frame', type);
    }
    const part = data.subarray(9);
    this.size += part.length;
    if (this.size > this.limit) {
      const type = this.type;
      this.giveUp(id, index, count);
      throw new ReassemblyError('too-large', type);
    }
    this.parts.push(part);
    this.next++;
    if (this.next < this.count) return null;
    const out = new Uint8Array(this.size);
    let at = 0;
    for (const p of this.parts) {
      out.set(p, at);
      at += p.length;
    }
    this.reset();
    return out;
  }

  /**
   * The caller refuses the message this frame belongs to (for example, rate limited). Returns its
   * type the first time, so the caller replies once, and null for later chunks of the same message.
   */
  fail(data: Uint8Array): number | null {
    if (data[0] !== CHUNK) return data[0] ?? 0;
    if (data.length < 10) return 0;
    const { id, index, count } = chunkHeader(data);
    if (id === this.failed) {
      if (index >= count - 1) this.failed = -1;
      return null;
    }
    const type = index === 0 ? data[9] : id === this.id ? this.type : 0;
    this.giveUp(id, index, count);
    return type;
  }

  /** Abandons the message being assembled, ignoring its remaining chunks. */
  private giveUp(id: number, index: number, count: number) {
    this.reset();
    this.failed = index < count - 1 ? id : -1;
  }

  private reset() {
    this.id = -1;
    this.next = 0;
    this.count = 0;
    this.type = 0;
    this.parts = [];
    this.size = 0;
  }
}

function chunkHeader(data: Uint8Array) {
  const v = new DataView(data.buffer, data.byteOffset, data.byteLength);
  return { id: v.getUint32(1), index: v.getUint16(5), count: v.getUint16(7) };
}

/** Room IDs are base64url strings; the relay rejects anything else. */
export const ROOM_ID = /^[A-Za-z0-9_-]{16,40}$/;
/** The join token: hex HMAC-SHA-256. */
export const AUTH_TOKEN = /^[0-9a-f]{64}$/;
/** The write secret in edit links: 16 random bytes, base64url. */
export const WRITE_SECRET = /^[A-Za-z0-9_-]{22}$/;

/** Splits an AUTH payload into the join token and the write secret (absent for view-only links). */
export function readAuth(payload: Uint8Array): { token: string; write: string | null } | null {
  const [token, write, ...rest] = new TextDecoder().decode(payload).split(',');
  if (rest.length || !AUTH_TOKEN.test(token) || (write !== undefined && !WRITE_SECRET.test(write))) return null;
  return { token, write: write ?? null };
}

/**
 * The room ID for a write secret: the first 15 bytes of SHA-256("slate-room-write:" + secret),
 * base64url. A room's ID commits to its write secret, so the relay can check that a connection may
 * edit without storing anything, and a view link (which has the ID but not the secret) can't edit.
 */
export async function roomIdForWrite(write: string): Promise<string> {
  const d = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`slate-room-write:${write}`)));
  let bin = '';
  for (const b of d.subarray(0, 15)) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
