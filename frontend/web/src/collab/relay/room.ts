/**
 * The relay's room logic, independent of where it runs: the Cloudflare Durable Object
 * (collab-server/src/worker.ts) and the Node dev relay (collab-server/dev.ts) both wrap it.
 *
 * The relay never sees board content. It keeps an append-only log of encrypted Yjs updates, each
 * numbered with a sequence number, plus at most one encrypted snapshot that clients upload to
 * replace the older part of the log. New connections get the snapshot and the log after it.
 *
 * Imports carry a .ts extension so Node can run this file directly (type stripping).
 */
import {
  C_AUTH,
  C_AWARENESS,
  C_SNAPSHOT,
  C_UPDATE,
  CHUNK,
  type ErrorCode,
  MAX_AUTH_FRAME,
  MAX_FRAME,
  MAX_MESSAGE,
  ROOM_BYTES,
  Reassembler,
  ReassemblyError,
  S_ACK,
  S_AWARENESS,
  S_AWARENESS_VIEW,
  S_LEFT,
  S_SNAPSHOT,
  S_SYNCED,
  S_UPDATE,
  errorFrame,
  frame,
  parse,
  readAuth,
  roomIdForWrite,
  split,
} from '../protocol.ts';

/** Storage for one room. Synchronous, like the Durable Object SQLite API. */
export interface RoomStore {
  getMeta(key: string): string | null;
  setMeta(key: string, value: string): void;
  /** Appends one batch of updates (already encoded with encodeBatch). */
  appendBatch(firstSeq: number, lastSeq: number, data: Uint8Array): void;
  /** All stored batches, oldest first. */
  readBatches(): { first: number; last: number; data: Uint8Array }[];
  /** Deletes batches whose last seq is ≤ seq. */
  deleteBatchesUpTo(seq: number): void;
  getSnapshot(): { upTo: number; data: Uint8Array } | null;
  setSnapshot(upTo: number, data: Uint8Array): void;
  /** Bytes stored for the room (snapshot + batches). */
  bytes(): number;
}

/** One WebSocket connection, as the room sees it. */
export interface Conn {
  send(data: Uint8Array): void;
  close(code: number, reason: string): void;
  /** Per-connection state; `clientId` and `authed` survive Durable Object hibernation. */
  state: ConnState;
}

export interface ConnState {
  clientId: number | null;
  /** Set once the connection's first frame carried the room's join token. */
  authed: boolean;
  /** Set when that frame also carried the room's write secret (an edit link); otherwise it may only watch. */
  write: boolean;
  /** Set while that token is being checked; frames arriving meanwhile are dropped. */
  authing?: boolean;
  /** When the socket opened (ms); one that hasn't joined within LIMITS.authMs is closed. */
  openedAt: number;
  tokens: number;
  refilled: number;
  strikes: number;
  reasm?: Reassembler;
}

export const LIMITS = {
  /** People connected to one room at once. */
  peers: 50,
  /** Encrypted board data stored per room. */
  roomBytes: ROOM_BYTES,
  /** Largest message after reassembly. */
  message: MAX_MESSAGE,
  /** Open sockets per room, joined or not. */
  sockets: 100,
  /** Sockets that haven't joined yet; more are turned away until some join or time out. */
  pending: 20,
  /** A socket must send its join token within this time, or it is closed. */
  authMs: 10_000,
  /** Frames per second per connection (chunks of large messages count too). */
  rate: 50,
  burst: 400,
  /** Stored updates are written in batches at most this often. */
  flushMs: 2000,
  /**
   * Bytes of chunked messages being put together across the whole room at once. A Durable Object
   * has about 128 MB, so many people sending large messages at the same time are told to wait.
   */
  assembling: 32 * 1024 * 1024,
};

export const newConnState = (now: number): ConnState => ({ clientId: null, authed: false, write: false, openedAt: now, tokens: LIMITS.burst, refilled: now, strikes: 0 });

/** Encodes updates as [u32 seq][u32 length][bytes]…, one row in storage. */
export function encodeBatch(items: { seq: number; data: Uint8Array }[]): Uint8Array {
  const size = items.reduce((n, i) => n + 8 + i.data.length, 0);
  const out = new Uint8Array(size);
  const v = new DataView(out.buffer);
  let at = 0;
  for (const i of items) {
    v.setUint32(at, i.seq);
    v.setUint32(at + 4, i.data.length);
    out.set(i.data, at + 8);
    at += 8 + i.data.length;
  }
  return out;
}

export function decodeBatch(data: Uint8Array): { seq: number; data: Uint8Array }[] {
  const v = new DataView(data.buffer, data.byteOffset, data.byteLength);
  const out: { seq: number; data: Uint8Array }[] = [];
  let at = 0;
  while (at + 8 <= data.length) {
    const seq = v.getUint32(at);
    const len = v.getUint32(at + 4);
    out.push({ seq, data: data.subarray(at + 8, at + 8 + len) });
    at += 8 + len;
  }
  return out;
}

/**
 * Decides whether a room takes one more socket. Sockets that haven't joined within LIMITS.authMs
 * are returned in `evict` (close them first), so idle connections can't fill a room and lock
 * people out. Unjoined sockets have their own, smaller cap; when it is reached the oldest of them
 * makes way, so someone who knows a room's ID can't keep the people invited to it out.
 */
export function admit(all: Conn[], now: number): { evict: Conn[]; ok: boolean } {
  const evict = all.filter((c) => !c.state.authed && now - c.state.openedAt >= LIMITS.authMs);
  const waiting = all.filter((c) => !c.state.authed && !evict.includes(c)).sort((a, b) => a.state.openedAt - b.state.openedAt);
  evict.push(...waiting.slice(0, Math.max(0, waiting.length - LIMITS.pending + 1)));
  const live = all.filter((c) => !evict.includes(c));
  return { evict, ok: live.length < LIMITS.sockets };
}

/** Hex SHA-256, used to store a hash of the join token rather than the token itself. */
export async function sha256Hex(text: string): Promise<string> {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export class Room {
  private readonly store: RoomStore;
  private readonly now: () => number;
  private readonly schedule: (fn: () => void, ms: number) => void;
  private seq: number;
  private pending: { seq: number; data: Uint8Array }[] = [];
  private pendingBytes = 0;
  private flushQueued = false;
  private msgId = 1;
  /** Bytes stored, kept in memory so checking the room's size doesn't read every row. */
  private stored: number;
  /** The room's ID, which is derived from its write secret (see roomIdForWrite). */
  private id: string | null;

  constructor(store: RoomStore, opts: { id?: string; now?: () => number; schedule?: (fn: () => void, ms: number) => void } = {}) {
    this.store = store;
    this.id = opts.id ?? store.getMeta('id');
    this.now = opts.now ?? Date.now;
    this.schedule = opts.schedule ?? ((fn, ms) => void setTimeout(fn, ms));
    const batches = store.readBatches();
    this.seq = Math.max(batches.at(-1)?.last ?? 0, store.getSnapshot()?.upTo ?? 0);
    this.stored = store.bytes();
  }

  /** Tells the room its ID (the Durable Object learns it from the request); stored once. */
  setId(id: string) {
    if (this.id === id) return;
    this.id = id;
    this.store.setMeta('id', id);
  }

  /** True when the write secret belongs to this room: its hash is the room's ID. */
  async canWrite(write: string): Promise<boolean> {
    return !!this.id && (await roomIdForWrite(write)) === this.id;
  }

  /** Checks the join token. The first token seen claims the room; later ones must match it. */
  async authorize(token: string): Promise<boolean> {
    const hash = await sha256Hex(token);
    const stored = this.store.getMeta('auth');
    if (stored === null) {
      this.store.setMeta('auth', hash);
      this.store.setMeta('created', String(this.now()));
      return true;
    }
    return stored === hash;
  }

  /** Sends the snapshot, the stored log and the not-yet-stored updates, then SYNCED. Called once a connection is authorised. */
  private open(conn: Conn, peers: number) {
    if (peers > LIMITS.peers) {
      conn.send(errorFrame('busy'));
      conn.close(1013, 'room is full');
      return;
    }
    const snap = this.store.getSnapshot();
    if (snap) this.sendTo(conn, frame(S_SNAPSHOT, snap.upTo, snap.data));
    const from = snap?.upTo ?? 0;
    for (const b of this.store.readBatches()) for (const u of decodeBatch(b.data)) if (u.seq > from) this.sendTo(conn, frame(S_UPDATE, u.seq, u.data));
    for (const u of this.pending) if (u.seq > from) this.sendTo(conn, frame(S_UPDATE, u.seq, u.data));
    conn.send(frame(S_SYNCED, this.seq));
    this.touch();
  }

  /** Records when the room was last used, for deleting idle rooms. Written on join and leave only. */
  touch() {
    this.store.setMeta('active', String(this.now()));
  }

  /** When the room was last used (ms), or 0. */
  lastActive() {
    return Number(this.store.getMeta('active') ?? 0);
  }

  /**
   * Handles one incoming WebSocket frame. `all` are the room's other open connections.
   * A connection's first frame must be AUTH with the join token; until then nothing else is
   * accepted and nothing is sent to it. For authorised connections this runs synchronously.
   */
  async message(conn: Conn, raw: Uint8Array, all: Conn[]): Promise<void> {
    // before joining: one small, whole AUTH frame and nothing else, so nothing is ever held in
    // memory for a connection that hasn't proved it holds the room key
    if (!conn.state.authed) {
      if (conn.state.authing) return;
      if (raw.length > MAX_AUTH_FRAME || raw[0] !== C_AUTH) return this.deny(conn);
      const auth = readAuth(raw.subarray(1));
      if (!auth) return this.deny(conn);
      conn.state.authing = true;
      // a wrong write secret is refused outright rather than quietly joining as a viewer
      const ok = (auth.write === null || (await this.canWrite(auth.write))) && (await this.authorize(auth.token));
      conn.state.authing = false;
      if (!ok) return this.deny(conn);
      conn.state.authed = true;
      conn.state.write = auth.write !== null;
      this.open(conn, all.filter((o) => o.state.authed).length + 1);
      return;
    }
    conn.state.reasm ??= new Reassembler(LIMITS.message);
    if (raw.length > MAX_FRAME) {
      // clients split messages into frames of at most MAX_FRAME
      const type = conn.state.reasm.fail(raw);
      if (type !== null) this.reject(conn, 'too-large', type);
      return;
    }
    if (raw[0] === CHUNK && this.assembling(conn, all) + raw.length > LIMITS.assembling) {
      // too much being put together in this room at once: this message waits (no strike: it isn't the sender's fault)
      const type = conn.state.reasm.fail(raw);
      if (type !== null) this.reject(conn, 'busy', type, false);
      return;
    }
    if (!this.allow(conn)) {
      // refuse the whole message once, even if it arrives in many chunks
      const type = conn.state.reasm.fail(raw);
      if (type !== null) this.reject(conn, 'rate', type);
      return;
    }
    let data: Uint8Array | null;
    try {
      data = conn.state.reasm.push(raw);
    } catch (e) {
      return this.reject(conn, e instanceof ReassemblyError ? e.code : 'bad-frame', e instanceof ReassemblyError ? e.type : 0);
    }
    if (!data) return;
    const msg = parse(data);
    if (!msg) return this.reject(conn, 'bad-frame', data[0] ?? 0);
    // only authorised connections hear anything
    const others = all.filter((o) => o.state.authed);
    switch (msg.type) {
      case C_AUTH:
        return; // already authorised
      case C_UPDATE: {
        if (!conn.state.write) return this.reject(conn, 'read-only', C_UPDATE);
        if (!msg.payload.length) return this.reject(conn, 'bad-frame', C_UPDATE);
        if (this.stored + this.pendingBytes + msg.payload.length > LIMITS.roomBytes) return this.reject(conn, 'room-full', C_UPDATE);
        const seq = ++this.seq;
        this.pending.push({ seq, data: msg.payload });
        this.pendingBytes += msg.payload.length + 8;
        const out = frame(S_UPDATE, seq, msg.payload);
        for (const o of others) this.sendTo(o, out);
        conn.send(frame(S_ACK, seq));
        this.queueFlush();
        return;
      }
      case C_AWARENESS: {
        conn.state.clientId = msg.header;
        // others ignore what a view-only person says they are editing or have selected
        const out = frame(conn.state.write ? S_AWARENESS : S_AWARENESS_VIEW, msg.header, msg.payload);
        for (const o of others) this.sendTo(o, out);
        return;
      }
      case C_SNAPSHOT: {
        if (!conn.state.write) return this.reject(conn, 'read-only', C_SNAPSHOT);
        const upTo = msg.header;
        const current = this.store.getSnapshot()?.upTo ?? 0;
        // a snapshot can't cover updates that don't exist yet, and an older one never replaces a newer one
        if (upTo > this.seq || upTo <= current || !msg.payload.length) return;
        if (msg.payload.length > LIMITS.roomBytes) return this.reject(conn, 'room-full', C_SNAPSHOT);
        this.flush();
        this.store.setSnapshot(upTo, msg.payload);
        this.store.deleteBatchesUpTo(upTo);
        this.stored = this.store.bytes();
        return;
      }
      default:
        return this.reject(conn, 'bad-frame', msg.type);
    }
  }

  /** A connection closed: tell the others to drop its cursor, and store pending updates if it was the last. */
  close(conn: Conn, all: Conn[]) {
    const others = all.filter((o) => o.state.authed);
    if (conn.state.authed && conn.state.clientId !== null) {
      const out = frame(S_LEFT, conn.state.clientId);
      for (const o of others) o.send(out);
    }
    if (!others.length) {
      this.flush();
      this.touch();
    }
  }

  /** Writes pending updates to storage as one batch. */
  flush() {
    if (!this.pending.length) return;
    const items = this.pending;
    this.pending = [];
    this.pendingBytes = 0;
    const data = encodeBatch(items);
    // one row per flush: the sequence number is recovered from the batches when the room wakes up
    this.store.appendBatch(items[0].seq, items[items.length - 1].seq, data);
    this.stored += data.length;
  }

  private queueFlush() {
    if (this.flushQueued) return;
    this.flushQueued = true;
    this.schedule(() => {
      this.flushQueued = false;
      this.flush();
    }, LIMITS.flushMs);
  }

  private sendTo(conn: Conn, data: Uint8Array) {
    const parts = split(data, this.msgId++);
    for (const p of parts) conn.send(p);
  }

  /** Token bucket per connection; repeated flooding closes the connection. */
  private allow(conn: Conn): boolean {
    const s = conn.state;
    const now = this.now();
    s.tokens = Math.min(LIMITS.burst, s.tokens + ((now - s.refilled) / 1000) * LIMITS.rate);
    s.refilled = now;
    if (s.tokens >= 1) {
      s.tokens -= 1;
      return true;
    }
    return false;
  }

  /** Wrong or missing join token: say so and hang up. */
  private deny(conn: Conn) {
    conn.send(errorFrame('auth'));
    conn.close(1008, 'auth');
  }

  /** Refuses one message; `type` tells the client which kind (its UPDATE queue relies on one reply per update). */
  private reject(conn: Conn, code: ErrorCode, type: number, strike = true) {
    conn.send(errorFrame(code, type));
    if (strike && ++conn.state.strikes >= 5) conn.close(1008, code);
  }

  /** Bytes of chunked messages being put together in the room right now. */
  private assembling(conn: Conn, all: Conn[]) {
    let n = conn.state.reasm?.buffered ?? 0;
    for (const o of all) n += o.state.reasm?.buffered ?? 0;
    return n;
  }
}

/** An in-memory RoomStore, for tests and the dev relay. */
export class MemoryRoomStore implements RoomStore {
  meta = new Map<string, string>();
  batches: { first: number; last: number; data: Uint8Array }[] = [];
  snapshot: { upTo: number; data: Uint8Array } | null = null;
  getMeta(key: string) {
    return this.meta.get(key) ?? null;
  }
  setMeta(key: string, value: string) {
    this.meta.set(key, value);
  }
  appendBatch(first: number, last: number, data: Uint8Array) {
    this.batches.push({ first, last, data: data.slice() });
  }
  readBatches() {
    return this.batches;
  }
  deleteBatchesUpTo(seq: number) {
    this.batches = this.batches.filter((b) => b.last > seq);
  }
  getSnapshot() {
    return this.snapshot;
  }
  setSnapshot(upTo: number, data: Uint8Array) {
    this.snapshot = { upTo, data: data.slice() };
  }
  bytes() {
    return (this.snapshot?.data.length ?? 0) + this.batches.reduce((n, b) => n + b.data.length, 0);
  }
}
