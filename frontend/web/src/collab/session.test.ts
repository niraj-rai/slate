import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as Y from 'yjs';
import { useStore } from '../store/store';
import { createElement, mutate } from '../lib/element';
import { LiveSession } from './session';
import { Awareness, encodeAwarenessUpdate } from 'y-protocols/awareness';
import { decrypt, encrypt, importRoomKeys, newRoom } from './crypto';
import { C_AUTH, C_AWARENESS, C_SNAPSHOT, authFrame, awarenessClients, frame, parse } from './protocol';
import { LIMITS, MemoryRoomStore, Room, decodeBatch, newConnState, type Conn } from './relay/room';
import { readElements } from './doc';
import { useLive } from './state';

/**
 * A stand-in for the browser's WebSocket, wired to in-memory relay rooms, so a real LiveSession
 * talks to the real room logic without a network.
 */
class FakeSocket {
  static OPEN = 1;
  static rooms = new Map<string, { room: Room; store: MemoryRoomStore; sockets: Set<FakeSocket> }>();
  static urls: string[] = [];
  readyState = 0;
  binaryType = 'arraybuffer';
  onopen: (() => void) | null = null;
  onmessage: ((ev: { data: ArrayBuffer }) => void) | null = null;
  onclose: (() => void) | null = null;
  /** Frame types this socket sent, in order. */
  sent: number[] = [];
  firstFrame: Uint8Array | null = null;
  readonly conn: Conn;
  private readonly entry: { room: Room; store: MemoryRoomStore; sockets: Set<FakeSocket> };

  constructor(url: string) {
    FakeSocket.urls.push(url);
    const path = new URL(url).pathname;
    let entry = FakeSocket.rooms.get(path);
    if (!entry) {
      const store = new MemoryRoomStore();
      entry = { store, room: new Room(store, { id: path.split('/').pop(), schedule: (fn) => setTimeout(fn, 0) }), sockets: new Set() };
      FakeSocket.rooms.set(path, entry);
    }
    this.entry = entry;
    this.conn = {
      state: newConnState(Date.now()),
      send: (data) => {
        const copy = data.slice().buffer;
        setTimeout(() => this.readyState === 1 && this.onmessage?.({ data: copy }), 0);
      },
      close: () => this.close(),
    };
    setTimeout(() => {
      this.readyState = 1;
      entry.sockets.add(this);
      this.onopen?.();
    }, 0);
  }

  send(data: Uint8Array) {
    const bytes = new Uint8Array(data);
    this.firstFrame ??= bytes;
    this.sent.push(bytes[0]);
    const others = [...this.entry.sockets].filter((s) => s !== this).map((s) => s.conn);
    void this.entry.room.message(this.conn, bytes, others);
  }

  close() {
    if (this.readyState === 3) return;
    this.readyState = 3;
    this.entry.sockets.delete(this);
    this.entry.room.close(this.conn, [...this.entry.sockets].map((s) => s.conn));
    setTimeout(() => this.onclose?.(), 0);
  }
}

const realWebSocket = globalThis.WebSocket;
const saved = { ...LIMITS };
let session: LiveSession | null = null;

beforeEach(() => {
  FakeSocket.rooms.clear();
  FakeSocket.urls = [];
  (globalThis as unknown as { WebSocket: unknown }).WebSocket = FakeSocket;
  useStore.setState({ boardId: 'b1', boardName: 'Secret plan 42', elements: [], past: [], future: [], selectedIds: [], editingId: null, viewOnly: false });
});

afterEach(() => {
  session?.destroy();
  session = null;
  (globalThis as unknown as { WebSocket: unknown }).WebSocket = realWebSocket;
  Object.assign(LIMITS, saved);
});

/** An image element whose data URL is about `mb` megabytes. */
const image = (id: string, mb: number) =>
  createElement('image', { id, width: 100, height: 100, imageData: `data:image/png;base64,${'A'.repeat(Math.round(mb * 1024 * 1024))}` });

async function start(elements = [createElement('rectangle', { id: 'r1', width: 10, height: 10 })]) {
  useStore.setState({ elements });
  const room = await newRoom();
  session = new LiveSession({ boardId: 'b1', room, relay: 'ws://relay.test', seed: true, user: { name: 'Ana', color: '#c2255c' } });
  await session.start();
  await vi.waitFor(() => expect(useLive.getState().status).toBe('live'));
  return room;
}

/** What the relay holds for the room, decrypted: snapshot plus stored and pending updates. */
async function relayCopy(room: { id: string; key: string }) {
  const { store, room: r } = FakeSocket.rooms.get(`/rooms/${room.id}`)!;
  r.flush();
  const { aes } = await importRoomKeys(room);
  const doc = new Y.Doc();
  if (store.snapshot) Y.applyUpdate(doc, await decrypt(aes, store.snapshot.data));
  for (const b of store.batches) for (const u of decodeBatch(b.data)) Y.applyUpdate(doc, await decrypt(aes, u.data));
  return readElements(doc, [], 'all');
}

describe('live session with the relay', () => {
  it('sends the join token in its first frame, never in the URL', async () => {
    const room = await start();
    const { auth } = await importRoomKeys(room);
    expect(FakeSocket.urls).toEqual([`ws://relay.test/rooms/${room.id}`]);
    expect(FakeSocket.urls[0]).not.toContain(auth);
    const socket = [...FakeSocket.rooms.get(`/rooms/${room.id}`)!.sockets][0];
    const first = parse(socket.firstFrame!)!;
    expect(first.type).toBe(C_AUTH);
    expect(new TextDecoder().decode(first.payload)).toBe(`${auth},${room.write}`);
    // and the board reached the relay, encrypted
    await vi.waitFor(async () => expect((await relayCopy(room)).map((e) => e.id)).toEqual(['r1']));
  });

  it('gets a full room going again: uploads a compact snapshot and re-sends what was refused', async () => {
    LIMITS.roomBytes = 6000;
    const room = await start();
    const toast = vi.spyOn(useStore.getState(), 'toast');
    // many small moves of one shape: each is stored as its own update until the room is full
    for (let i = 1; i <= 150; i++) {
      const [el] = useStore.getState().elements;
      useStore.setState({ elements: [mutate(el, { x: i })] });
      await new Promise((r) => setTimeout(r, 0));
    }
    const socket = [...FakeSocket.rooms.get(`/rooms/${room.id}`)!.sockets][0];
    await vi.waitFor(async () => {
      expect(socket.sent).toContain(C_SNAPSHOT);
      const copy = await relayCopy(room);
      expect(copy[0].x).toBe(150);
    });
    expect(toast).not.toHaveBeenCalled();
  });

  it('shares a board with several large images, sending them as separate updates under the message limit', async () => {
    // a message limit of 4 MB, and three images of 2.5 MB: one update with all of them would be refused
    LIMITS.message = 4 * 1024 * 1024;
    const toast = vi.spyOn(useStore.getState(), 'toast');
    const room = await start([image('i1', 2.5), image('i2', 2.5), createElement('rectangle', { id: 'r1' }), image('i3', 2.5)]);
    await vi.waitFor(async () => expect((await relayCopy(room)).map((e) => e.id)).toEqual(['i1', 'i2', 'r1', 'i3']), { timeout: 5000 });
    expect(toast).not.toHaveBeenCalled();
  });

  it('leaves out an image too large to share, says so, and keeps syncing everything else', async () => {
    const room = await start();
    const toast = vi.spyOn(useStore.getState(), 'toast');
    // over the 6 MB others accept: others get the frame without the picture
    useStore.setState({ elements: [...useStore.getState().elements, image('big', 6.5)] });
    await vi.waitFor(() => expect(toast).toHaveBeenCalledWith(expect.stringContaining('This image is too large to share live (6.5 MB'), 'error'));
    const [rect, big] = useStore.getState().elements;
    useStore.setState({ elements: [mutate(rect, { x: 42 }), big] });
    await vi.waitFor(async () => {
      const copy = await relayCopy(room);
      expect(copy.find((e) => e.id === 'r1')?.x).toBe(42);
      expect(copy.find((e) => e.id === 'big')).toMatchObject({ type: 'image' });
      expect(copy.find((e) => e.id === 'big')?.imageData).toBeUndefined();
    });
    // still on this device
    expect(useStore.getState().elements[1].imageData?.length).toBeGreaterThan(6 * 1024 * 1024);
    expect(toast).toHaveBeenCalledTimes(1);
  });

  it('splits one change with several large images into updates the relay accepts', async () => {
    LIMITS.message = 4 * 1024 * 1024;
    const room = await start();
    const toast = vi.spyOn(useStore.getState(), 'toast');
    useStore.setState({ elements: [...useStore.getState().elements, image('p1', 2.5), image('p2', 2.5), image('p3', 2.5)] });
    await vi.waitFor(async () => expect((await relayCopy(room)).map((e) => e.id)).toEqual(['r1', 'p1', 'p2', 'p3']), { timeout: 5000 });
    expect(toast).not.toHaveBeenCalled();
    // and it is still one undo step
    useStore.getState().undo();
    await vi.waitFor(async () => expect((await relayCopy(room)).map((e) => e.id)).toEqual(['r1']));
  });

  it('sends updates the relay refused as too fast again, so none is lost', async () => {
    const room = await start();
    await vi.waitFor(async () => expect((await relayCopy(room)).map((e) => e.id)).toEqual(['r1']));
    // the relay now takes about one frame a second
    LIMITS.rate = 1;
    const socket = [...FakeSocket.rooms.get(`/rooms/${room.id}`)!.sockets][0];
    socket.conn.state.tokens = 3;
    for (let i = 1; i <= 6; i++) {
      const [el] = useStore.getState().elements;
      useStore.setState({ elements: [mutate(el, { x: i, y: i * 10 })] });
      await new Promise((r) => setTimeout(r, 0));
    }
    LIMITS.rate = saved.rate;
    await vi.waitFor(async () => expect((await relayCopy(room))[0]).toMatchObject({ x: 6, y: 60 }), { timeout: 8000, interval: 200 });
  });

  it('with a view-only link: shows the board, sends only presence, and puts back local changes', async () => {
    const room = await start();
    session!.destroy();
    session = null;
    // someone else, on their own (empty) board, opens the view-only link
    useStore.setState({ elements: [], viewOnly: true });
    session = new LiveSession({ boardId: 'b1', room: { id: room.id, key: room.key }, relay: 'ws://relay.test', seed: true, user: { name: 'Ben', color: '#1971c2' } });
    await session.start();
    await vi.waitFor(() => expect(useStore.getState().elements.map((e) => e.id)).toEqual(['r1']));

    // the store's actions refuse changes…
    useStore.getState().deleteElements(['r1']);
    useStore.getState().addElements([createElement('ellipse', { id: 'e1', width: 5, height: 5 })]);
    expect(useStore.getState().elements.map((e) => e.id)).toEqual(['r1']);
    // …and anything that gets past them is put back as the room has it
    useStore.setState({ elements: [mutate(useStore.getState().elements[0], { x: 999 })] });
    await vi.waitFor(() => expect(useStore.getState().elements[0].x).not.toBe(999));

    useStore.getState().select(['r1']);
    const socket = [...FakeSocket.rooms.get(`/rooms/${room.id}`)!.sockets][0];
    await vi.waitFor(() => expect(socket.sent).toContain(C_AWARENESS));
    expect(new Set(socket.sent)).toEqual(new Set([C_AUTH, C_AWARENESS]));
    expect((await relayCopy(room)).map((e) => [e.id, e.x])).toEqual([['r1', 0]]);
  });

  it('ignores what a view-only person says they are editing or have selected', async () => {
    const room = await start();
    const { aes, auth } = await importRoomKeys(room);
    const entry = FakeSocket.rooms.get(`/rooms/${room.id}`)!;
    const mine = [...entry.sockets][0].conn;
    /** Someone else in the room, typing in r1, joined with or without the write secret. */
    async function peer(clientId: number, write?: string) {
      const conn: Conn = { state: newConnState(Date.now()), send: () => {}, close: () => {} };
      await entry.room.message(conn, authFrame(auth, write), [mine]);
      const doc = new Y.Doc();
      doc.clientID = clientId;
      const aw = new Awareness(doc);
      aw.setLocalState({ user: { name: write ? 'Cam' : 'Dee', color: '#2f9e44' }, cursor: null, selection: ['r1'], editing: 'r1', view: null });
      const update = encodeAwarenessUpdate(aw, [clientId]);
      expect(awarenessClients(update)).toEqual([clientId]);
      await entry.room.message(conn, frame(C_AWARENESS, clientId, await encrypt(aes, update)), [mine]);
    }
    await peer(501);
    await vi.waitFor(() => expect(useLive.getState().people.find((p) => p.clientId === 501)).toMatchObject({ name: 'Dee', editing: null, selection: [] }));
    // so its "editing" doesn't lock the text for people who can edit
    useStore.setState({ editingId: 'r1' });
    expect(useStore.getState().editingId).toBe('r1');
    useStore.setState({ editingId: null });

    await peer(502, room.write);
    await vi.waitFor(() => expect(useLive.getState().people.find((p) => p.clientId === 502)).toMatchObject({ name: 'Cam', editing: 'r1', selection: ['r1'] }));
    useStore.setState({ editingId: 'r1' });
    expect(useStore.getState().editingId).toBeNull();
  });
});
