/**
 * Starts, joins and leaves live sessions, and connects them to board loading. Small and loaded
 * with the app; the session itself (Yjs, IndexedDB) is a separate chunk fetched on first use.
 */
import { createBoard, liveHooks, openBoard, setBoardRoom } from '../store/boards';
import { setViewOnlyNotice, useStore } from '../store/store';
import type { LiveRoom, Point } from '../types';
import { t } from '../i18n';
import { AVATAR_COLORS } from '../ui/profileData';
import { hasRoomHash, newRoom, parseRoomHash, roomLinkValid, type RoomRef } from './crypto';
import { liveAvailable, relayUrl, useLive } from './state';
import type { LiveSession } from './session';
import { takeRemoteLasers, useLaserTrail } from '../canvas/laserTrail';
import { laserPresence } from '../lib/laser';

let session: LiveSession | null = null;
/** Increases on every connect/disconnect, so a session that finishes loading late is dropped. */
let generation = 0;

const GUEST_KEY = 'slate:live-guest';

/** Name and colour shown to others: the profile's, or a remembered guest colour. */
function me(): { name: string; color: string } {
  const p = useStore.getState().profile;
  if (p?.name) return { name: p.name, color: p.avatarColor };
  let color = '';
  try {
    color = localStorage.getItem(GUEST_KEY) ?? '';
    if (!color) {
      color = AVATAR_COLORS[Math.floor(Math.random() * AVATAR_COLORS.length)];
      localStorage.setItem(GUEST_KEY, color);
    }
  } catch {
    color = AVATAR_COLORS[0];
  }
  return { name: '', color };
}

let sessionModule: Promise<typeof import('./session')> | null = null;
/** The session code (Yjs and friends), fetched once. */
function loadSession() {
  sessionModule ??= import('./session').catch((e) => {
    sessionModule = null;
    throw e;
  });
  return sessionModule;
}

async function connect(boardId: string, room: RoomRef, seed: boolean) {
  disconnect();
  if (!liveAvailable()) return;
  const gen = ++generation;
  const ref: RoomRef = room.write ? { id: room.id, key: room.key, write: room.write } : { id: room.id, key: room.key };
  // a view-only link: the board can't be changed here (the relay refuses changes from it anyway)
  useStore.setState({ viewOnly: !room.write });
  if (!room.write) useStore.getState().setTool('hand');
  useLive.setState({ status: 'connecting', boardId, room: ref, people: [], following: null });
  let LiveSession: typeof import('./session').LiveSession;
  try {
    ({ LiveSession } = await loadSession());
  } catch {
    // offline before the session code was ever loaded: try again when this board is next opened
    if (gen === generation) useLive.setState({ status: 'offline' });
    return;
  }
  if (gen !== generation) return;
  const s = new LiveSession({ boardId, room, relay: relayUrl(), seed, user: me() });
  session = s;
  try {
    await s.start();
    sendLaser();
  } catch {
    if (gen !== generation) return;
    disconnect();
    useStore.getState().toast(t('live.startFailed'), 'error');
  }
}

/** Leaves the current session (the board and its local copy stay). */
export function disconnect() {
  generation++;
  session?.destroy();
  session = null;
  useStore.setState({ viewOnly: false });
  useLive.setState({ status: 'off', boardId: null, room: null, people: [], following: null });
}

/** Shares the open board in a new room and returns it. */
export async function startLiveSession(): Promise<RoomRef | null> {
  const boardId = useStore.getState().boardId;
  if (!boardId || !liveAvailable()) return null;
  try {
    await loadSession();
  } catch {
    useStore.getState().toast(t('live.startFailed'), 'error');
    return null;
  }
  const room: LiveRoom = { ...(await newRoom()), joinedAt: Date.now() };
  await setBoardRoom(boardId, room);
  await connect(boardId, room, true);
  return room;
}

/** Ends this board's live session: the board becomes a normal local board again. */
export async function stopLiveSession() {
  const boardId = useLive.getState().boardId ?? useStore.getState().boardId;
  disconnect();
  if (boardId) await setBoardRoom(boardId, undefined);
}

/** Pointer position on the canvas, in world coordinates (null when it leaves). */
export function setLivePointer(p: Point | null) {
  session?.setPointer(p);
}

liveHooks.leaving = () => disconnect();

// the laser: what this person draws, and the colour and duration they chose, go to the others
// (only when a stroke grows, ends or is cleared: not on every frame of fading)
function sendLaser() {
  const { trail, strokes, points, clears } = useLaserTrail.getState();
  session?.setLaser(laserPresence(useStore.getState().laser, trail, strokes, points, clears));
}
useLaserTrail.subscribe((s, prev) => {
  const done = (x: typeof s) => x.trail[x.trail.length - 1]?.done ?? true;
  if (s.strokes !== prev.strokes || s.points !== prev.points || s.clears !== prev.clears || done(s) !== done(prev)) sendLaser();
});
useStore.subscribe((s, prev) => {
  if (s.laser !== prev.laser) sendLaser();
});
// the others' lasers, timed as their points arrive here
useLive.subscribe((s, prev) => {
  if (s.people !== prev.people) takeRemoteLasers(s.people.filter((p) => !p.self));
});

// something tried to change a board opened with a view-only link: say why nothing happened (not on every pointer move)
let noticeAt = 0;
setViewOnlyNotice(() => {
  if (Date.now() - noticeAt < 4000) return;
  noticeAt = Date.now();
  useStore.getState().toast(t('live.viewOnlyBlocked'));
});

liveHooks.opened = (boardId, room) => {
  if (room) void connect(boardId, room, false);
};

liveHooks.deleted = (meta) => {
  // the board's local copy of the room goes with it
  if (meta.room && typeof indexedDB !== 'undefined') indexedDB.deleteDatabase(`slate-room:${meta.room.id}`);
};

/** Opens the board for a `#room=` link (edit or view-only), creating a local board for it the first time. */
liveHooks.joinFromHash = async () => {
  if (!hasRoomHash()) return;
  const room = parseRoomHash(location.hash);
  // the key is in the board's details now; don't leave it in the address bar or history
  history.replaceState(null, '', location.pathname + location.search);
  const toast = useStore.getState().toast;
  if (!room || !(await roomLinkValid(room))) return toast(t('live.linkBroken'), 'error');
  if (!liveAvailable()) return toast(t('live.notAvailable'), 'error');
  const existing = useStore.getState().boards.find((b) => b.room?.id === room.id);
  if (existing?.room) {
    // an edit link for a board you could only view so far: you can edit it now
    const upgrade = !!room.write && !existing.room.write;
    if (upgrade) await setBoardRoom(existing.id, { ...existing.room, write: room.write });
    if (useStore.getState().boardId !== existing.id) await openBoard(existing.id);
    else if (upgrade) await connect(existing.id, { ...existing.room, write: room.write }, false);
    if (upgrade) toast(t('live.canEditNow'));
    return;
  }
  await createBoard(t('live.joinedBoardName'), [], '');
  const boardId = useStore.getState().boardId;
  if (!boardId) return;
  await setBoardRoom(boardId, { ...room, joinedAt: Date.now() });
  await connect(boardId, room, false);
  toast(t(room.write ? 'live.joined' : 'live.joinedViewOnly'));
};

// the profile name or colour changed: show it to the others
useStore.subscribe((s, prev) => {
  if (session && s.profile !== prev.profile) session.setUser(me());
});

// ── follow mode: this screen shows what someone else is looking at ─────────────────────

/** Set while the view is moved to match the person being followed, so it doesn't count as "you moved". */
let followMove = false;

/** Follows someone's view (their screen centre and zoom), or stops with null. */
export function followPerson(clientId: number | null) {
  useLive.setState({ following: clientId });
  if (clientId !== null) matchView();
}

function matchView() {
  const { following, people } = useLive.getState();
  const p = following === null ? undefined : people.find((x) => x.clientId === following);
  if (!p?.view) return;
  const { cx, cy, zoom } = p.view;
  const viewport = { zoom, x: window.innerWidth / 2 - cx * zoom, y: window.innerHeight / 2 - cy * zoom };
  const v = useStore.getState().viewport;
  if (Math.abs(v.x - viewport.x) < 0.5 && Math.abs(v.y - viewport.y) < 0.5 && v.zoom === viewport.zoom) return;
  followMove = true;
  try {
    useStore.getState().setViewport(viewport);
  } finally {
    followMove = false;
  }
}

// their view moved (or they left, which clears `following` in the session)
useLive.subscribe((s, prev) => {
  if (s.following !== null && (s.people !== prev.people || s.following !== prev.following)) matchView();
});

// panning or zooming yourself, leaving the session or switching boards ends following
useStore.subscribe((s, prev) => {
  if (useLive.getState().following === null) return;
  if ((s.viewport !== prev.viewport && !followMove) || s.boardId !== prev.boardId) followPerson(null);
});
useLive.subscribe((s) => {
  if (s.following !== null && s.status === 'off') followPerson(null);
});

if (typeof window !== 'undefined')
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && useLive.getState().following !== null) followPerson(null);
  });
