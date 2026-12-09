/**
 * One live session: the open board's Yjs document, kept in IndexedDB, synced through the relay,
 * bound to the store both ways, with presence (cursors, selections) and per-person undo.
 * Loaded on demand (it pulls in Yjs), when a board with a room opens.
 */
import * as Y from 'yjs';
import { IndexeddbPersistence } from 'y-indexeddb';
import { Awareness, applyAwarenessUpdate, encodeAwarenessUpdate, removeAwarenessStates } from 'y-protocols/awareness';
import { useStore } from '../store/store';
import { setHistoryDelegate } from '../store/store';
import type { Point } from '../types';
import { LOCAL, REMOTE, SEED, elementsOf, hasContent, metaOf, readElements, readMeta, writeElementsBatched, writeMeta, type BoardMetaState } from './doc';
import { decrypt, encrypt, importRoomKeys, type RoomKeys, type RoomRef } from './crypto';
import { awarenessClients, C_AWARENESS, C_SNAPSHOT, C_UPDATE, ROOM_BYTES, S_ACK, S_AWARENESS, S_AWARENESS_VIEW, S_ERROR, S_LEFT, S_SNAPSHOT, S_SYNCED, S_UPDATE, frame, parse, readError } from './protocol';
import { RelayClient, type RelayStatus } from './relay';
import { useLive, type Participant } from './state';
import { ID, LIMITS, cleanColor, cleanName } from './validate';
import { t } from '../i18n';
import { readLaserPresence, type LaserPresence } from '../lib/laser';

const AWARENESS_MS = 100;
/** Stored updates after which a client uploads a compact snapshot (randomised so peers don't all do it). */
const SNAPSHOT_AFTER = () => 400 + Math.floor(Math.random() * 200);

/** The world point at the centre of the screen and the zoom, which is what following someone mirrors. */
const viewOf = (v: { x: number; y: number; zoom: number }) => ({
  cx: Math.round(((window.innerWidth / 2 - v.x) / v.zoom) * 10) / 10,
  cy: Math.round(((window.innerHeight / 2 - v.y) / v.zoom) * 10) / 10,
  zoom: Math.round(v.zoom * 1000) / 1000,
});

const metaState = (s: BoardMetaState): BoardMetaState => ({ boardName: s.boardName, code: s.code, themeId: s.themeId, canvas: s.canvas });

export interface SessionOptions {
  boardId: string;
  room: RoomRef;
  relay: string;
  /** Put the current board into the room (starting a session from an existing board). */
  seed: boolean;
  user: { name: string; color: string };
}

export class LiveSession {
  readonly doc = new Y.Doc();
  readonly awareness = new Awareness(this.doc);
  private readonly opts: SessionOptions;
  /** Joined with a view-only link: nothing is sent but presence, and local changes are undone. */
  private readonly readOnly: boolean;
  private keys!: RoomKeys;
  private persistence: IndexeddbPersistence | null = null;
  private relay: RelayClient | null = null;
  private undo!: Y.UndoManager;
  private unsubscribe: (() => void) | null = null;
  /** Set while remote changes are written to the store, so they aren't sent back. */
  private applying = false;
  private pendingIds = new Set<string>();
  private pendingMeta = false;
  /** Re-read every element (view-only: undo a local change). */
  private pendingAll = false;
  /** Client IDs whose presence came from a view-only connection. */
  private readonly viewers = new Set<number>();
  private flushQueued = false;
  /** Frames are decrypted one after another, in order. */
  private inbox: Promise<void> = Promise.resolve();
  /** What the relay holds, rebuilt during catch-up to work out what it is missing. */
  private catchup: Y.Doc | null = null;
  private lastSeq = 0;
  private sinceSnapshot = 0;
  /** Updates and snapshots go out one after another, in order (encryption is async). */
  private outbox: Promise<void> = Promise.resolve();
  /**
   * Updates sent and not yet acknowledged, oldest first: the relay answers each with ACK or ERROR,
   * in order. `epoch` says which compaction (see roomFull) the update was sent after.
   */
  private unacked: { update: Uint8Array; epoch: number }[] = [];
  /** How many times this connection compacted the room because it was full. */
  private epoch = 0;
  /** An update was accepted since the last compaction (so compacting helped). */
  private ackedSinceCompaction = true;
  /** The person was told the room is full; not again until an update gets through. */
  private fullNotified = false;
  /** A compacting snapshot is queued and not sent yet. */
  private compacting = false;
  /** Put the board into the room after the next catch-up (starting a session from this board). */
  private needsSeed = false;
  /** Elements whose image was too large to share, already mentioned to the person. */
  private toldTooLarge = new Set<string>();
  private snapshotAfter = SNAPSHOT_AFTER();
  private synced = false;
  private awarenessTimer: ReturnType<typeof setTimeout> | undefined;
  private awarenessSentAt = 0;
  private destroyed = false;
  /** Other people last seen, to announce arrivals and departures. */
  private known = new Map<number, string>();
  /** No join/leave notices until then: right after connecting, everyone already there "arrives". */
  private quietUntil = 0;

  constructor(opts: SessionOptions) {
    this.opts = opts;
    this.readOnly = !opts.room.write;
  }

  async start() {
    this.keys = await importRoomKeys(this.opts.room);
    if (typeof indexedDB !== 'undefined') {
      this.persistence = new IndexeddbPersistence(`slate-room:${this.opts.room.id}`, this.doc);
      await this.persistence.whenSynced;
    }
    if (this.destroyed) return;

    if (hasContent(this.doc)) this.applyAll();
    // a board being shared goes into the room once connected, in pieces small enough to send
    this.needsSeed = this.opts.seed && !this.readOnly;

    this.bindStore();
    this.bindUndo();
    this.bindPresence();

    this.doc.on('update', (update: Uint8Array, origin: unknown) => {
      // only edits made here (and undo/redo of them) go to the relay; loaded or received ones are already known
      if (origin !== LOCAL && origin !== SEED && !(origin instanceof Y.UndoManager)) return;
      if (this.synced && !this.readOnly) void this.sendUpdate(update);
    });

    this.relay = new RelayClient(this.opts.relay, this.opts.room.id, this.keys.auth, this.opts.room.write, {
      open: () => {
        this.synced = false;
        this.catchup = new Y.Doc();
        this.lastSeq = 0;
        this.sinceSnapshot = 0;
        // anything unacknowledged or refused is covered by the catch-up diff after SYNCED
        this.unacked = [];
        this.epoch = 0;
        this.ackedSinceCompaction = true;
        this.compacting = false;
      },
      status: (s) => this.relayStatus(s),
      frame: (data) => {
        this.inbox = this.inbox.then(() => this.receive(data)).catch(() => {});
      },
    });
  }

  destroy() {
    this.destroyed = true;
    clearTimeout(this.awarenessTimer);
    this.unsubscribe?.();
    setHistoryDelegate(null);
    useStore.setState({ liveHistory: null, past: [], future: [] });
    // tell the others this cursor is gone, then leave
    this.awareness.setLocalState(null);
    this.relay?.close();
    this.awareness.destroy();
    this.undo?.destroy();
    void this.persistence?.destroy();
    this.doc.destroy();
  }

  /** Pointer position in world coordinates, or null when it leaves the canvas. */
  setPointer(p: Point | null) {
    const cur = this.awareness.getLocalState()?.cursor as Point | null | undefined;
    if (cur === p || (cur && p && cur[0] === p[0] && cur[1] === p[1])) return;
    this.awareness.setLocalStateField('cursor', p ? [Math.round(p[0] * 10) / 10, Math.round(p[1] * 10) / 10] : null);
  }

  /** This person's laser: colour, duration and the stroke being drawn. */
  setLaser(laser: LaserPresence) {
    this.awareness.setLocalStateField('laser', laser);
  }

  setUser(user: { name: string; color: string }) {
    this.awareness.setLocalStateField('user', user);
  }

  // ── store ⇄ document ────────────────────────────────────────────────────────────────

  /**
   * Puts the board's elements that the room doesn't have yet into it, in updates of about
   * BATCH_BYTES each, so a board with several large images never becomes one message too big to send.
   */
  private seed() {
    const s = useStore.getState();
    const map = elementsOf(this.doc);
    if (!metaOf(this.doc).size) this.doc.transact(() => writeMeta(this.doc, null, metaState(s)), SEED);
    // elements already in the room keep their place; the others follow in the board's order
    const present = s.elements.filter((e) => map.has(e.id));
    this.imagesLeftOut(writeElementsBatched(this.doc, present, s.elements, SEED));
  }

  /** Images too large for others to accept aren't shared: say so, once per element. */
  private imagesLeftOut(ids: string[]) {
    const fresh = ids.filter((id) => !this.toldTooLarge.has(id));
    if (!fresh.length) return;
    fresh.forEach((id) => this.toldTooLarge.add(id));
    const mb = (n: number) => `${(n / 1024 / 1024).toFixed(1)} MB`;
    const biggest = Math.max(...useStore.getState().elements.filter((e) => fresh.includes(e.id)).map((e) => e.imageData?.length ?? 0));
    useStore.getState().toast(t('live.imageTooLarge', { size: mb(biggest), limit: mb(LIMITS.imageData) }), 'error');
  }

  private applyAll() {
    const s = useStore.getState();
    this.writeStore(readElements(this.doc, s.elements, 'all'), true);
  }

  private bindStore() {
    const boardId = this.opts.boardId;
    this.unsubscribe = useStore.subscribe((s, prev) => {
      if (this.applying || s.boardId !== boardId || prev.boardId !== boardId) return;
      const els = s.elements !== prev.elements;
      const meta = s.boardName !== prev.boardName || s.code !== prev.code || s.themeId !== prev.themeId || s.canvas !== prev.canvas;
      // view-only: the store refuses changes already; anything that got past it is put back as the room has it
      if (this.readOnly) {
        if (els || meta) {
          this.pendingMeta = true;
          this.pendingAll = true;
          this.queueFlush();
        }
      } else {
        if (els) this.imagesLeftOut(writeElementsBatched(this.doc, prev.elements, s.elements, LOCAL));
        if (meta) this.doc.transact(() => writeMeta(this.doc, metaState(prev), metaState(s)), LOCAL);
        // a view-only person's selection and editing are ignored by others, so they aren't sent
        if (s.selectedIds !== prev.selectedIds) this.awareness.setLocalStateField('selection', s.selectedIds.slice(0, 500));
      }
      if (s.editingId !== prev.editingId && !this.readOnly) {
        // someone else is typing in this text: don't open a second editor on it (moving it is fine)
        const editor = s.editingId ? useLive.getState().people.find((p) => !p.self && p.editing === s.editingId) : undefined;
        if (editor) {
          useStore.setState({ editingId: prev.editingId });
          useStore.getState().toast(t('live.editingLocked', { name: editor.name }));
          return;
        }
        this.awareness.setLocalStateField('editing', s.editingId);
      }
      if (s.viewport !== prev.viewport) this.awareness.setLocalStateField('view', viewOf(s.viewport));
    });

    const elements = elementsOf(this.doc);
    elements.observeDeep((events, txn) => {
      if (txn.origin === LOCAL || txn.origin === SEED) return;
      for (const ev of events) {
        if (ev.target === elements) (ev as Y.YMapEvent<unknown>).keysChanged.forEach((id) => this.pendingIds.add(id));
        else if (typeof ev.path[0] === 'string') this.pendingIds.add(ev.path[0]);
      }
      this.queueFlush();
    });
    metaOf(this.doc).observe((_ev, txn) => {
      if (txn.origin === LOCAL || txn.origin === SEED) return;
      this.pendingMeta = true;
      this.queueFlush();
    });
  }

  private queueFlush() {
    if (this.flushQueued) return;
    this.flushQueued = true;
    queueMicrotask(() => {
      this.flushQueued = false;
      if (this.destroyed) return;
      const ids = this.pendingAll ? 'all' : this.pendingIds;
      const meta = this.pendingMeta;
      this.pendingIds = new Set();
      this.pendingMeta = false;
      this.pendingAll = false;
      const s = useStore.getState();
      if (s.boardId !== this.opts.boardId) return;
      this.writeStore(ids === 'all' || ids.size ? readElements(this.doc, s.elements, ids) : s.elements, meta);
    });
  }

  private writeStore(elements: ReturnType<typeof readElements>, withMeta: boolean) {
    const s = useStore.getState();
    const ids = new Set(elements.map((e) => e.id));
    const patch: Partial<ReturnType<typeof useStore.getState>> = { elements };
    if (s.selectedIds.some((id) => !ids.has(id))) patch.selectedIds = s.selectedIds.filter((id) => ids.has(id));
    if (s.editingId && !ids.has(s.editingId)) patch.editingId = null;
    if (withMeta) Object.assign(patch, readMeta(this.doc));
    this.applying = true;
    try {
      useStore.setState(patch);
    } finally {
      this.applying = false;
    }
  }

  // ── undo: each person undoes only their own changes ───────────────────────────────

  private bindUndo() {
    if (this.readOnly) {
      // nothing of yours to undo
      setHistoryDelegate({ record: () => {}, undo: () => {}, redo: () => {} });
      useStore.setState({ liveHistory: { undo: 0, redo: 0 }, past: [], future: [] });
      return;
    }
    this.undo = new Y.UndoManager([elementsOf(this.doc), metaOf(this.doc)], {
      trackedOrigins: new Set([LOCAL]),
      // one undo step lasts until the app calls record() before its next change
      captureTimeout: Number.MAX_SAFE_INTEGER,
    });
    const depth = () => useStore.setState({ liveHistory: { undo: this.undo.undoStack.length, redo: this.undo.redoStack.length } });
    this.undo.on('stack-item-added', depth);
    this.undo.on('stack-item-popped', depth);
    this.undo.on('stack-cleared', depth);
    depth();
    setHistoryDelegate({
      record: () => this.undo.stopCapturing(),
      undo: () => {
        this.undo.stopCapturing();
        this.undo.undo();
        useStore.setState({ editingId: null });
      },
      redo: () => {
        this.undo.redo();
        useStore.setState({ editingId: null });
      },
    });
  }

  // ── presence ──────────────────────────────────────────────────────────────────────

  private bindPresence() {
    const s = useStore.getState();
    const mine = !this.readOnly;
    this.awareness.setLocalState({ user: this.opts.user, cursor: null, selection: mine ? s.selectedIds.slice(0, 500) : [], editing: mine ? s.editingId : null, view: viewOf(s.viewport) });
    this.awareness.on('update', ({ added, updated, removed }: { added: number[]; updated: number[]; removed: number[] }, origin: unknown) => {
      if (origin === 'local') this.queueAwareness();
      if (added.length || updated.length || removed.length) this.publishPeople();
    });
    this.publishPeople();
  }

  private queueAwareness() {
    if (this.awarenessTimer) return;
    const wait = Math.max(0, AWARENESS_MS - (Date.now() - this.awarenessSentAt));
    this.awarenessTimer = setTimeout(() => {
      this.awarenessTimer = undefined;
      this.awarenessSentAt = Date.now();
      void this.sendAwareness();
    }, wait);
  }

  /** "Ben joined" / "Ben left" — except for the people already there when this screen (re)connected. */
  private announce(people: Participant[]) {
    const now = new Map(people.filter((p) => !p.self).map((p) => [p.clientId, p.name]));
    const quiet = Date.now() < this.quietUntil;
    if (!quiet) {
      for (const [id, name] of now) if (!this.known.has(id)) useStore.getState().toast(t('live.personJoined', { name }));
      for (const [id, name] of this.known) if (!now.has(id)) useStore.getState().toast(t('live.personLeft', { name }));
    }
    this.known = now;
  }

  private publishPeople() {
    const people: Participant[] = [];
    this.awareness.getStates().forEach((st, clientId) => {
      const u = (st?.user ?? {}) as Record<string, unknown>;
      const cur = st?.cursor;
      const cursor = Array.isArray(cur) && cur.length === 2 && cur.every((n) => typeof n === 'number' && Number.isFinite(n)) ? ([cur[0], cur[1]] as Point) : null;
      // view-only people can't change anything, so they don't hold a lock or show a selection
      const viewer = this.viewers.has(clientId);
      const selection = !viewer && Array.isArray(st?.selection) ? (st.selection as unknown[]).filter((id): id is string => typeof id === 'string' && ID.test(id)).slice(0, 500) : [];
      const editing = !viewer && typeof st?.editing === 'string' && ID.test(st.editing) ? st.editing : null;
      const v = st?.view as Record<string, unknown> | undefined;
      const view =
        v && [v.cx, v.cy, v.zoom].every((n) => typeof n === 'number' && Number.isFinite(n)) && (v.zoom as number) > 0 && (v.zoom as number) <= 100
          ? { cx: v.cx as number, cy: v.cy as number, zoom: v.zoom as number }
          : null;
      people.push({ clientId, name: cleanName(u.name) || t('live.guest'), color: cleanColor(u.color), cursor, selection, editing, view, laser: readLaserPresence(st?.laser), self: clientId === this.doc.clientID });
    });
    people.sort((a, b) => Number(b.self) - Number(a.self) || a.clientId - b.clientId);
    this.announce(people);
    const following = useLive.getState().following;
    useLive.setState({ people, ...(following !== null && !people.some((p) => p.clientId === following) ? { following: null } : {}) });
  }

  // ── relay ─────────────────────────────────────────────────────────────────────────

  private relayStatus(s: RelayStatus) {
    if (this.destroyed) return;
    if (s === 'open') return; // live once the catch-up has arrived
    if (s !== 'connecting') {
      // the others' cursors are stale while we're away
      const others = [...this.awareness.getStates().keys()].filter((id) => id !== this.doc.clientID);
      if (others.length) removeAwarenessStates(this.awareness, others, 'offline');
    }
    useLive.setState({ status: s === 'connecting' ? 'connecting' : s });
  }

  private enqueue(job: () => Promise<void>) {
    this.outbox = this.outbox.then(job).catch(() => {});
    return this.outbox;
  }

  private sendUpdate(update: Uint8Array) {
    return this.enqueue(() => this.pushUpdate(update));
  }

  /** Encrypts and sends one update now; call only from inside the outbox. */
  private async pushUpdate(update: Uint8Array) {
    const out = frame(C_UPDATE, null, await encrypt(this.keys.aes, update));
    if (!this.relay?.isOpen) return;
    this.unacked.push({ update, epoch: this.epoch });
    this.relay.send(out);
  }

  /**
   * The relay refused an update because the room holds its maximum. Its stored copy is mostly old
   * updates, so upload a compact snapshot (which replaces them) and send the refused update again.
   * Updates already on their way when that happened are refused too: they are just sent again.
   * Only if the room is still full after compacting is the person told; the next reconnect
   * re-sends whatever is missing.
   */
  private roomFull() {
    const refused = this.unacked.shift();
    if (!refused) return;
    // sent before the latest compaction, or one is on its way: send it again after that
    if (refused.epoch < this.epoch || this.compacting) return void this.sendUpdate(refused.update);
    if (this.lastSeq && (this.epoch === 0 || this.ackedSinceCompaction)) {
      this.compacting = true;
      void this.enqueue(async () => {
        // updates sent from here on come after the compaction
        this.epoch++;
        this.ackedSinceCompaction = false;
        this.compacting = false;
        await this.pushSnapshot();
      });
      void this.sendUpdate(refused.update);
      return;
    }
    this.notifyFull();
  }

  private notifyFull() {
    if (this.fullNotified) return;
    this.fullNotified = true;
    useStore.getState().toast(t('live.roomFull'), 'error');
  }

  /**
   * The relay refused an update. It answers every update exactly once, in order, so the refused
   * one is the oldest unacknowledged one.
   */
  private updateRefused(code: string) {
    if (code === 'room-full') return this.roomFull();
    const refused = this.unacked.shift();
    if (!refused) return;
    if (code === 'rate' || code === 'busy') {
      // sent too fast, or the relay is putting together a lot of large messages: try again shortly
      setTimeout(() => !this.destroyed && void this.sendUpdate(refused.update), 1000);
    } else if (code === 'too-large') {
      // can never fit; it stays on this device (and in the IndexedDB copy)
      const mb = (n: number) => `${(n / 1024 / 1024).toFixed(1)} MB`;
      useStore.getState().toast(t('live.tooLarge', { size: mb(refused.update.length), limit: mb(ROOM_BYTES) }), 'error');
    }
    // anything else (a malformed frame) is re-sent by the catch-up after the next reconnect
  }

  private async sendAwareness() {
    if (!this.synced || !this.relay?.isOpen) return;
    const update = encodeAwarenessUpdate(this.awareness, [this.doc.clientID]);
    this.relay.send(frame(C_AWARENESS, this.doc.clientID, await encrypt(this.keys.aes, update)));
  }

  private sendSnapshot() {
    return this.enqueue(() => this.pushSnapshot());
  }

  /** Uploads the whole board, replacing the relay's stored updates up to lastSeq; call only from inside the outbox. */
  private async pushSnapshot() {
    if (!this.lastSeq || this.readOnly) return;
    const upTo = this.lastSeq;
    this.sinceSnapshot = 0;
    this.snapshotAfter = SNAPSHOT_AFTER();
    const out = frame(C_SNAPSHOT, upTo, await encrypt(this.keys.aes, Y.encodeStateAsUpdate(this.doc)));
    this.relay?.send(out);
  }

  private async open(payload: Uint8Array): Promise<Uint8Array | null> {
    try {
      return await decrypt(this.keys.aes, payload);
    } catch {
      return null; // not from this room's key, or changed on the way
    }
  }

  private applyRemote(update: Uint8Array) {
    try {
      Y.applyUpdate(this.doc, update, REMOTE);
      if (this.catchup) Y.applyUpdate(this.catchup, update, REMOTE);
    } catch {
      /* malformed update: ignore it */
    }
  }

  private async receive(data: Uint8Array) {
    if (this.destroyed) return;
    const msg = parse(data);
    if (!msg) return;
    switch (msg.type) {
      case S_SNAPSHOT:
      case S_UPDATE: {
        const update = await this.open(msg.payload);
        if (update) this.applyRemote(update);
        if (msg.header > this.lastSeq) this.lastSeq = msg.header;
        this.sinceSnapshot++;
        if (this.synced && this.sinceSnapshot >= this.snapshotAfter) void this.sendSnapshot();
        return;
      }
      case S_ACK:
        if (msg.header > this.lastSeq) this.lastSeq = msg.header;
        this.unacked.shift();
        this.ackedSinceCompaction = true;
        this.fullNotified = false;
        if (++this.sinceSnapshot >= this.snapshotAfter) void this.sendSnapshot();
        return;
      case S_SYNCED: {
        this.lastSeq = msg.header;
        const server = this.catchup;
        this.catchup = null;
        this.synced = true;
        // send what the relay doesn't have yet: edits made offline, or a board just started
        this.quietUntil = Date.now() + 1500;
        if (!this.readOnly) {
          const missing = Y.encodeStateAsUpdate(this.doc, server ? Y.encodeStateVector(server) : undefined);
          if (missing.length > 2) void this.sendUpdate(missing);
          // the board being shared, or one whose room is empty (deleted after a long idle time): put it in
          const s = useStore.getState();
          if ((this.needsSeed || !hasContent(this.doc)) && s.boardId === this.opts.boardId && s.elements.length) this.seed();
          this.needsSeed = false;
        }
        server?.destroy();
        useLive.setState({ status: 'live' });
        void this.sendAwareness();
        if (!this.readOnly && this.sinceSnapshot >= 100) void this.sendSnapshot();
        return;
      }
      case S_AWARENESS:
      case S_AWARENESS_VIEW: {
        const update = await this.open(msg.payload);
        if (!update) return;
        // the relay says which presence comes from view-only links; it can't read it, so mark whoever it names
        try {
          for (const id of [msg.header, ...awarenessClients(update)]) {
            if (msg.type === S_AWARENESS_VIEW) this.viewers.add(id);
            else this.viewers.delete(id);
          }
        } catch {
          return;
        }
        // the relay doesn't keep presence, so someone new hasn't seen ours yet: send it again
        const newcomer = !this.awareness.getStates().has(msg.header);
        try {
          applyAwarenessUpdate(this.awareness, update, 'remote');
        } catch {
          /* ignore */
        }
        if (newcomer) this.queueAwareness();
        return;
      }
      case S_LEFT:
        if (msg.header === this.doc.clientID) return;
        this.viewers.delete(msg.header);
        removeAwarenessStates(this.awareness, [msg.header], 'remote');
        return;
      case S_ERROR: {
        const { type, code } = readError(msg.payload);
        if (type === C_UPDATE) return this.updateRefused(code);
        // a snapshot that can't be stored: the room can't be compacted
        if (type === C_SNAPSHOT) return void (code === 'room-full' || code === 'too-large' ? this.notifyFull() : undefined);
        if (code === 'busy' && type === 0) useStore.getState().toast(t('live.roomBusy'), 'error');
        return;
      }
    }
  }
}
