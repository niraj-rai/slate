import { describe, expect, it } from 'vitest';
import { LIMITS, MemoryRoomStore, Room, admit, decodeBatch, encodeBatch, newConnState, sha256Hex, type Conn } from './room';
import { C_AWARENESS, C_SNAPSHOT, C_UPDATE, MAX_FRAME, Reassembler, S_ACK, S_AWARENESS, S_AWARENESS_VIEW, S_ERROR, S_LEFT, S_SNAPSHOT, S_SYNCED, S_UPDATE, authFrame, frame, parse, readError, roomIdForWrite, split } from '../protocol';

const TOKEN = 'a'.repeat(64);
/** The edit links' write secret, and the room ID derived from it. */
const WRITE = 'w'.repeat(22);
const ROOM = await roomIdForWrite(WRITE);

/** A test connection that records what the room sends it, reassembling chunks. */
function conn(now = () => 0) {
  const sent: { type: number; header: number; payload: Uint8Array }[] = [];
  const reasm = new Reassembler();
  const c: Conn & { sent: typeof sent; closed?: [number, string] } = {
    state: newConnState(now()),
    sent,
    send(data) {
      const whole = reasm.push(data);
      if (whole) sent.push(parse(whole)!);
    },
    close(code, reason) {
      c.closed = [code, reason];
    },
  };
  return c;
}

const bytes = (...n: number[]) => new Uint8Array(n);
const types = (c: ReturnType<typeof conn>) => c.sent.map((m) => m.type);
const errors = (c: ReturnType<typeof conn>) => c.sent.filter((m) => m.type === S_ERROR).map((m) => readError(m.payload).code);
/** Error replies as "type:code", e.g. "1:rate" for a refused UPDATE. */
const replies = (c: ReturnType<typeof conn>) => c.sent.filter((m) => m.type === S_ERROR).map((m) => `${readError(m.payload).type}:${readError(m.payload).code}`);

/** A room whose flushes run when the test says so. */
function room(store = new MemoryRoomStore(), clock = { t: 0 }) {
  const queued: (() => void)[] = [];
  const r = new Room(store, { id: ROOM, now: () => clock.t, schedule: (fn) => queued.push(fn) });
  return { r, store, clock, runTimers: () => queued.splice(0).forEach((f) => f()) };
}

/** Connects with an edit link: the first frame carries the join token and the write secret. */
async function join(r: Room, c: Conn, others: Conn[] = [], token = TOKEN, write: string | null = WRITE) {
  await r.message(c, authFrame(token, write ?? undefined), others);
}

/** Connects with a view-only link: the join token alone. */
const watch = (r: Room, c: Conn, others: Conn[] = []) => join(r, c, others, TOKEN, null);

describe('relay room: joining', () => {
  it('needs the join token in the first frame before it sends or accepts anything', async () => {
    const { r } = room();
    const a = conn();
    await r.message(a, frame(C_UPDATE, null, bytes(1)), []);
    expect(errors(a)).toEqual(['auth']);
    expect(a.closed?.[0]).toBe(1008);
    expect(a.sent.some((m) => m.type === S_SYNCED)).toBe(false);
  });

  it('lets the first token claim the room and turns away other tokens, storing only a hash', async () => {
    const { r, store } = room();
    const a = conn();
    await join(r, a);
    expect(types(a)).toEqual([S_SYNCED]);
    const b = conn();
    await join(r, b, [a], 'b'.repeat(64));
    expect(errors(b)).toEqual(['auth']);
    expect(b.closed?.[0]).toBe(1008);
    const bad = conn();
    await join(r, bad, [a], 'not a token');
    expect(errors(bad)).toEqual(['auth']);
    expect(store.getMeta('auth')).toBe(await sha256Hex(TOKEN));
    expect([...store.meta.values()].join()).not.toContain(TOKEN);
  });

  it('sends nothing to connections that have not joined yet', async () => {
    const { r } = room();
    const a = conn();
    const waiting = conn();
    await join(r, a, [waiting]);
    await r.message(a, frame(C_UPDATE, null, bytes(1)), [waiting]);
    await r.message(a, frame(C_AWARENESS, 9, bytes(1)), [waiting]);
    r.close(a, [waiting]);
    expect(waiting.sent).toEqual([]);
  });

  it('turns away people over the room limit', async () => {
    const { r } = room();
    const crowd = Array.from({ length: LIMITS.peers }, () => {
      const c = conn();
      c.state.authed = true;
      return c;
    });
    const a = conn();
    await join(r, a, crowd);
    expect(errors(a)).toEqual(['busy']);
    expect(a.closed?.[0]).toBe(1013);
  });
});

describe('relay room: view-only links', () => {
  it('lets a view-only connection catch up and show its cursor, but refuses its updates and snapshots', async () => {
    const { r, store, runTimers } = room();
    const editor = conn();
    await join(r, editor);
    await r.message(editor, frame(C_UPDATE, null, bytes(1)), []);
    const viewer = conn();
    await watch(r, viewer, [editor]);
    expect(viewer.sent.map((m) => m.type)).toEqual([S_UPDATE, S_SYNCED]);

    await r.message(viewer, frame(C_UPDATE, null, bytes(6, 6)), [editor]);
    await r.message(viewer, frame(C_SNAPSHOT, 1, bytes(7)), [editor]);
    expect(replies(viewer)).toEqual([`${C_UPDATE}:read-only`, `${C_SNAPSHOT}:read-only`]);
    runTimers();
    expect(store.snapshot).toBeNull();
    expect(store.batches.flatMap((b) => decodeBatch(b.data).map((u) => [...u.data]))).toEqual([[1]]);
    // the editor heard nothing of it, but does see the viewer's cursor
    expect(editor.sent.filter((m) => m.type === S_UPDATE)).toEqual([]);
    await r.message(viewer, frame(C_AWARENESS, 77, bytes(5)), [editor]);
    // marked as coming from a view-only link, so nobody takes its "editing" for a lock
    expect(editor.sent.at(-1)).toEqual({ type: S_AWARENESS_VIEW, header: 77, payload: bytes(5) });
    await r.message(editor, frame(C_AWARENESS, 78, bytes(5)), [viewer]);
    expect(viewer.sent.at(-1)).toEqual({ type: S_AWARENESS, header: 78, payload: bytes(5) });
    // and the viewer still gets the editor's changes
    await r.message(editor, frame(C_UPDATE, null, bytes(2)), [viewer]);
    expect(viewer.sent.at(-1)).toEqual({ type: S_UPDATE, header: 2, payload: bytes(2) });
  });

  it('turns away a write secret that is not the room’s, instead of letting it watch', async () => {
    const { r } = room();
    const a = conn();
    await join(r, a, [], TOKEN, 'x'.repeat(22));
    expect(errors(a)).toEqual(['auth']);
    expect(a.closed?.[0]).toBe(1008);
  });

  it('checks write secrets against the ID it was told (the Durable Object case), also after a restart', async () => {
    const store = new MemoryRoomStore();
    const r = new Room(store);
    const before = conn();
    await join(r, before);
    expect(errors(before)).toEqual(['auth']); // no ID yet: nobody can prove they may write
    r.setId(ROOM);
    const again = new Room(store);
    const a = conn();
    await join(again, a);
    await again.message(a, frame(C_UPDATE, null, bytes(1)), []);
    expect(a.sent.map((m) => m.type)).toEqual([S_SYNCED, S_ACK]);
  });
});

describe('relay room: updates', () => {
  it('passes updates on, acknowledges them with a sequence number, and stores them in batches', async () => {
    const { r, store, runTimers } = room();
    const a = conn();
    const b = conn();
    await join(r, a);
    await join(r, b, [a]);
    await r.message(a, frame(C_UPDATE, null, bytes(1, 2, 3)), [b]);
    await r.message(a, frame(C_UPDATE, null, bytes(4)), [b]);
    expect(b.sent.slice(1)).toEqual([
      { type: S_UPDATE, header: 1, payload: bytes(1, 2, 3) },
      { type: S_UPDATE, header: 2, payload: bytes(4) },
    ]);
    expect(a.sent.slice(1).map((m) => [m.type, m.header])).toEqual([
      [S_ACK, 1],
      [S_ACK, 2],
    ]);
    // nothing written until the batch timer runs, then one row
    expect(store.batches).toHaveLength(0);
    runTimers();
    expect(store.batches).toHaveLength(1);
    expect(decodeBatch(store.batches[0].data).map((u) => u.seq)).toEqual([1, 2]);
  });

  it('catches up a new connection with the snapshot, stored and pending updates, then SYNCED', async () => {
    const { r, runTimers } = room();
    const a = conn();
    await join(r, a);
    await r.message(a, frame(C_UPDATE, null, bytes(1)), []);
    await r.message(a, frame(C_UPDATE, null, bytes(2)), []);
    runTimers();
    await r.message(a, frame(C_SNAPSHOT, 2, bytes(9, 9)), []);
    await r.message(a, frame(C_UPDATE, null, bytes(3)), []);
    runTimers();
    await r.message(a, frame(C_UPDATE, null, bytes(4)), []); // still pending
    const b = conn();
    await join(r, b, [a]);
    expect(b.sent.map((m) => [m.type, m.header, [...m.payload]])).toEqual([
      [S_SNAPSHOT, 2, [9, 9]],
      [S_UPDATE, 3, [3]],
      [S_UPDATE, 4, [4]],
      [S_SYNCED, 4, []],
    ]);
  });

  it('keeps the sequence across a restart (Durable Object eviction)', async () => {
    const { r, store, runTimers } = room();
    const a = conn();
    await join(r, a);
    for (let i = 0; i < 3; i++) await r.message(a, frame(C_UPDATE, null, bytes(i)), []);
    runTimers();
    const { r: again } = room(store);
    const b = conn();
    await join(again, b);
    await again.message(b, frame(C_UPDATE, null, bytes(7)), []);
    expect(b.sent.at(-1)).toEqual({ type: S_ACK, header: 4, payload: bytes() });
  });

  it('ignores snapshots that are older than the stored one or claim future updates', async () => {
    const { r, store } = room();
    const a = conn();
    await join(r, a);
    for (let i = 0; i < 5; i++) await r.message(a, frame(C_UPDATE, null, bytes(i)), []);
    await r.message(a, frame(C_SNAPSHOT, 9, bytes(1)), []);
    expect(store.snapshot).toBeNull();
    await r.message(a, frame(C_SNAPSHOT, 4, bytes(4)), []);
    await r.message(a, frame(C_SNAPSHOT, 3, bytes(3)), []);
    expect(store.snapshot?.upTo).toBe(4);
    expect(store.batches.every((b) => b.last > 4)).toBe(true);
  });

  it('passes presence on, and tells the others when someone leaves', async () => {
    const { r } = room();
    const a = conn();
    const b = conn();
    await join(r, a);
    await join(r, b, [a]);
    await r.message(a, frame(C_AWARENESS, 1234, bytes(5)), [b]);
    expect(b.sent.at(-1)).toEqual({ type: S_AWARENESS, header: 1234, payload: bytes(5) });
    r.close(a, [b]);
    expect(b.sent.at(-1)).toEqual({ type: S_LEFT, header: 1234, payload: bytes() });
  });

  it('splits and reassembles messages bigger than one frame', async () => {
    const { r } = room();
    const a = conn();
    const b = conn();
    await join(r, a);
    await join(r, b, [a]);
    const big = new Uint8Array(MAX_FRAME * 2 + 123).map((_, i) => i % 251);
    for (const part of split(frame(C_UPDATE, null, big), 7)) await r.message(a, part, [b]);
    const got = b.sent.at(-1)!;
    expect(got.type).toBe(S_UPDATE);
    expect(got.payload).toEqual(big);
  });
});

describe('relay room: limits', () => {
  it('rejects malformed frames and floods, and disconnects repeat offenders', async () => {
    const clock = { t: 0 };
    const { r } = room(new MemoryRoomStore(), clock);
    const a = conn(() => clock.t);
    await join(r, a);
    await r.message(a, bytes(200, 1, 2), []);
    expect(errors(a)).toEqual(['bad-frame']);


    const b = conn(() => clock.t);
    await join(r, b);
    for (let i = 0; i < LIMITS.burst + 10; i++) await r.message(b, frame(C_AWARENESS, 1, bytes(1)), []);
    expect(errors(b)).toContain('rate');
    expect(b.closed?.[0]).toBe(1008);
  });

  it('refuses updates once the room holds its maximum, and accepts them again after a compacting snapshot', async () => {
    const clock = { t: 0 };
    const { r, store, runTimers } = room(new MemoryRoomStore(), clock);
    const a = conn(() => clock.t);
    await join(r, a);
    const seven = new Uint8Array(7 * 1024 * 1024);
    const send = async (data: Uint8Array, id: number) => {
      clock.t += 10_000; // stay inside the rate limit
      for (const part of split(frame(C_UPDATE, null, data), id)) await r.message(a, part, []);
    };
    await send(seven, 1);
    await send(seven, 2);
    await send(seven, 3);
    runTimers();
    expect(a.sent.filter((m) => m.type === S_ACK)).toHaveLength(2);
    expect(errors(a)).toEqual(['room-full']);

    // the client's answer: a small snapshot covering everything so far replaces the stored updates…
    await r.message(a, frame(C_SNAPSHOT, 2, bytes(1, 2, 3)), []);
    expect(store.batches).toHaveLength(0);
    // …and the refused update goes through
    await send(seven, 4);
    expect(a.sent.at(-1)?.type).toBe(S_ACK);
  });
});

describe('relay room: one reply per message', () => {
  it('answers a chunked update that is too large with a single error naming it an UPDATE, then carries on', async () => {
    const saved = LIMITS.message;
    LIMITS.message = 600 * 1024;
    try {
      const { r } = room();
      const a = conn();
      await join(r, a);
      const big = new Uint8Array(MAX_FRAME * 4);
      for (const part of split(frame(C_UPDATE, null, big), 5)) await r.message(a, part, []);
      expect(replies(a)).toEqual([`${C_UPDATE}:too-large`]);
      await r.message(a, frame(C_UPDATE, null, bytes(1)), []);
      expect(a.sent.at(-1)?.type).toBe(S_ACK);
    } finally {
      LIMITS.message = saved;
    }
  });

  it('refuses a rate-limited chunked update once, not once per chunk', async () => {
    const clock = { t: 0 };
    const { r } = room(new MemoryRoomStore(), clock);
    const a = conn(() => clock.t);
    await join(r, a);
    a.state.tokens = 2; // two frames left: the third chunk is refused, and with it the whole message
    for (const part of split(frame(C_UPDATE, null, new Uint8Array(MAX_FRAME * 5)), 9)) await r.message(a, part, []);
    expect(replies(a)).toEqual([`${C_UPDATE}:rate`]);
    expect(a.sent.some((m) => m.type === S_ACK)).toBe(false);
    clock.t += 10_000;
    await r.message(a, frame(C_UPDATE, null, bytes(1)), []);
    expect(a.sent.at(-1)?.type).toBe(S_ACK);
  });

  it('names the message kind in rate errors for presence, so clients don’t mistake them for updates', async () => {
    const clock = { t: 0 };
    const { r } = room(new MemoryRoomStore(), clock);
    const a = conn(() => clock.t);
    await join(r, a);
    a.state.tokens = 0;
    await r.message(a, frame(C_AWARENESS, 1, bytes(1)), []);
    expect(replies(a)).toEqual([`${C_AWARENESS}:rate`]);
  });
});

describe('relay room: memory', () => {
  it('accepts only one small, whole AUTH frame before joining, and holds nothing for it', async () => {
    const { r } = room();
    const big = new Uint8Array(MAX_FRAME * 3);
    // the first chunk of a large message, from a socket that hasn't joined: refused, nothing kept
    const a = conn();
    await r.message(a, split(frame(C_UPDATE, null, big), 1)[0], []);
    expect(errors(a)).toEqual(['auth']);
    expect(a.closed?.[0]).toBe(1008);
    expect(a.state.reasm).toBeUndefined();
    // an AUTH frame split into chunks, or padded past the limit, is refused too
    const b = conn();
    await r.message(b, split(authFrame(TOKEN), 2, 40)[0], []);
    expect(errors(b)).toEqual(['auth']);
    const c = conn();
    await r.message(c, authFrame(TOKEN + ' '.repeat(100)), []);
    expect(errors(c)).toEqual(['auth']);
    expect(c.state.authed).toBe(false);
  });

  it('refuses frames bigger than clients send', async () => {
    const { r } = room();
    const a = conn();
    await join(r, a);
    await r.message(a, frame(C_UPDATE, null, new Uint8Array(MAX_FRAME + 1)), []);
    expect(replies(a)).toEqual([`${C_UPDATE}:too-large`]);
  });

  it('caps what the whole room puts together at once: a message over the cap waits, without a strike', async () => {
    const saved = LIMITS.assembling;
    LIMITS.assembling = 4 * MAX_FRAME;
    try {
      const clock = { t: 0 };
      const { r } = room(new MemoryRoomStore(), clock);
      const a = conn(() => clock.t);
      const b = conn(() => clock.t);
      await join(r, a);
      await join(r, b, [a]);
      const big = new Uint8Array(MAX_FRAME * 3).fill(7);
      const partsA = split(frame(C_UPDATE, null, big), 1);
      const partsB = split(frame(C_UPDATE, null, big), 1);
      // Ana's message is half put together…
      await r.message(a, partsA[0], [b]);
      await r.message(a, partsA[1], [b]);
      // …so Ben's doesn't fit next to it: refused once, as an UPDATE, and not counted against him
      for (const p of partsB) await r.message(b, p, [a]);
      expect(replies(b)).toEqual([`${C_UPDATE}:busy`]);
      expect(b.state.strikes).toBe(0);
      // Ana's goes through, and then Ben's fits
      for (const p of partsA.slice(2)) await r.message(a, p, [b]);
      expect(a.sent.at(-1)?.type).toBe(S_ACK);
      for (const p of partsB) await r.message(b, p, [a]);
      expect(b.sent.at(-1)?.type).toBe(S_ACK);
    } finally {
      LIMITS.assembling = saved;
    }
  });
});

describe('relay room: admitting sockets', () => {
  const pending = (openedAt: number) => {
    const c = conn();
    c.state.openedAt = openedAt;
    return c;
  };
  const joined = () => {
    const c = conn();
    c.state.authed = true;
    return c;
  };

  it('closes sockets that never sent their join token, so they can’t lock a room', () => {
    const idle = Array.from({ length: LIMITS.pending - 1 }, () => pending(0));
    expect(admit(idle, 1000)).toEqual({ evict: [], ok: true });
    const later = admit(idle, LIMITS.authMs + 1);
    expect(later.evict).toHaveLength(idle.length);
    expect(later.ok).toBe(true);
  });

  it('when the slots for sockets that haven’t joined are full, the oldest of them makes way for a newcomer', () => {
    const fresh = Array.from({ length: LIMITS.pending }, (_, i) => pending(i));
    expect(admit(fresh, 100)).toEqual({ evict: [fresh[0]], ok: true });
    const people = Array.from({ length: LIMITS.peers }, () => joined());
    expect(admit([...people, ...fresh], 100)).toEqual({ evict: [fresh[0]], ok: true });
    // people in the room are never pushed out
    expect(admit(Array.from({ length: LIMITS.sockets }, () => joined()), 1)).toEqual({ evict: [], ok: false });
  });
});

describe('batches', () => {
  it('round-trip', () => {
    const items = [
      { seq: 1, data: bytes(1, 2) },
      { seq: 2, data: bytes() },
      { seq: 300, data: bytes(3) },
    ];
    expect(decodeBatch(encodeBatch(items))).toEqual(items);
  });
});
