import { startAiAnswers } from '../platform/aiConnections';
import { storage, StorageQuotaError } from '../storage/storage';
import type { BoardData, BoardMeta, LibraryItem, XElement } from '../types';
import { newId } from '../lib/element';
import { DEFAULT_STYLE } from '../lib/constants';
import { DEFAULT_PRESENTATION, useStore } from './store';
import { SAMPLE_CODE } from '../dsl/samples';
import { DEFAULT_CANVAS, DEFAULT_THEME, findTheme } from '../themes/themes';
import { DEFAULT_APP_THEME } from '../themes/appThemes';
import { deleteFromCloud, forgetCloudBoards, keepNewBoard, linkOf, noteLocalChange, prepareOpen, refreshBoards, startCloudSync, syncWaiting, unsyncedCount } from './cloudSync';
import { joinLink, linkContent, linkInAddress, openLink, startOrganisationSettings } from '../platform/sharing';
import { useLinkView } from './linkView';
import { noteSettingChange, prefsOf, startSettingsSync } from './settingsSync';
import { signOut, useSession } from '../platform/session';
import { forgetWorkspaces } from '../platform/workspaces';
import { decodeShareHash, hasShareHash } from '../lib/share';
import { bridgeRequested } from '../lib/bridge';
import type { CanvasStyle, CloudLink, LiveRoom, PresentationSettings, Profile, Theme } from '../types';
import { t } from '../i18n';
import { cleanLaser } from '../lib/laser';
import { createSaveSchedule } from './saveSchedule';
import { isNewer, keepUnsaved, takeUnsaved, type Unsaved } from './unsavedBackup';

const TAB_ID = newId();
const channel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('slate') : null;

interface SyncMessage {
  from: string;
  boardId: string;
  elements: XElement[];
  name: string;
}

let suppressSave = false;
const saves = createSaveSchedule(() => void saveNow());

/** Interaction flag set by the canvas so incoming cross-tab updates don't clobber an in-progress drag. */
export const interaction = { active: false };

/**
 * Set by the live-session controller (collab/controller.ts), which builds on this module and so
 * can't be imported by it.
 */
export const liveHooks: {
  /** Before the open board is replaced by another. */
  leaving?: () => void;
  /** After a board opened; `room` is set for boards in a live session. */
  opened?: (boardId: string, room: LiveRoom | undefined) => void;
  /** A board was deleted. */
  deleted?: (meta: BoardMeta) => void;
  /** Handles a `#room=` link in the address bar, on load or when pasted into an open tab. */
  joinFromHash?: () => Promise<void>;
} = {};

/** True when the board is in a live session: those sync through the session, not across tabs. */
const isLiveBoard = (boardId: string | null) => !!boardId && !!useStore.getState().boards.find((b) => b.id === boardId)?.room;

/** This browser's boards and, when signed in, the person's boards on Canvas cloud. */
async function refreshBoardList() {
  await refreshBoards();
}

export async function openBoard(id: string) {
  liveHooks.leaving?.();
  await flushSave();
  // a board from Canvas cloud: downloaded, or brought up to date, before it opens
  await prepareOpen(id).catch(() => useStore.getState().toast(t('cloud.openFailed'), 'error'));
  const data = await storage.loadBoard(id);
  const meta = (await storage.listBoards()).find((b) => b.id === id);
  if (!data || !meta) return createBoard();
  suppressSave = true;
  useLinkView.setState({ view: null });
  // someone else's board shared for viewing opens view-only; everything else as usual
  const role = linkOf(id)?.role;
  useStore.setState({
    viewOnly: !!role && role !== 'Editor',
    boardId: id,
    boardName: meta.name,
    elements: data.elements ?? [],
    viewport: data.viewport ?? { x: 0, y: 0, zoom: 1 },
    code: data.code ?? '',
    themeId: data.themeId ?? 'default',
    canvas: data.canvas ?? findTheme(data.themeId, useStore.getState().customThemes).canvas ?? DEFAULT_CANVAS,
    presentation: data.presentation ?? DEFAULT_PRESENTATION,
    selectedIds: [],
    partsSet: null,
    editingId: null,
    past: [],
    future: [],
    boardsOpen: false,
  });
  suppressSave = false;
  savePrefs();
  liveHooks.opened?.(id, meta.room);
}

export async function createBoard(
  name = t('canvas.untitledBoard'),
  elements: XElement[] = [],
  code = SAMPLE_CODE.architecture,
  look?: { themeId?: string; canvas?: CanvasStyle; presentation?: PresentationSettings },
) {
  await flushSave();
  const id = newId();
  const now = Date.now();
  const meta: BoardMeta = { id, name, createdAt: now, updatedAt: now, elementCount: elements.length };
  const data: BoardData = {
    id,
    elements,
    viewport: { x: window.innerWidth / 2 - 300, y: window.innerHeight / 2 - 200, zoom: 1 },
    code,
    // new boards start with the user's preferred canvas theme unless a file/template says otherwise
    themeId: look?.themeId ?? preferredThemeId(),
    canvas: look?.canvas ?? findTheme(look?.themeId ?? preferredThemeId(), useStore.getState().customThemes).canvas,
    ...(look?.presentation ? { presentation: look.presentation } : {}),
  };
  await storage.saveBoard(meta, data);
  // where the organisation keeps new boards: Canvas cloud, when that's its choice
  await keepNewBoard(id);
  await refreshBoardList();
  await openBoard(id);
  // a blank board picks up its theme's drawing defaults (ink, font, sloppiness)
  if (!elements.length) {
    const t = findTheme(data.themeId, useStore.getState().customThemes);
    const st = useStore.getState().style;
    useStore.setState({ style: { ...st, strokeColor: t.stroke[0], backgroundColor: 'transparent', fontFamily: t.font, roughness: t.roughness } });
  }
}

export async function renameBoard(id: string, name: string) {
  const s = useStore.getState();
  if (id === s.boardId) {
    useStore.setState({ boardName: name });
    return;
  }
  const data = await storage.loadBoard(id);
  const meta = (await storage.listBoards()).find((b) => b.id === id);
  if (data && meta) {
    await storage.saveBoard({ ...meta, name, updatedAt: Date.now() }, data);
    noteLocalChange(id, 0);
  }
  await refreshBoardList();
}

/** Records (or clears) the cloud file a board is linked to. */
export async function setBoardCloudLink(id: string, cloud: CloudLink | undefined) {
  await flushSave();
  const meta = (await storage.listBoards()).find((b) => b.id === id);
  const data = await storage.loadBoard(id);
  if (!meta || !data) return;
  await storage.saveBoard({ ...meta, cloud }, data);
  await refreshBoardList();
}

/** Links the board to a live-session room, or unlinks it. */
export async function setBoardRoom(id: string, room: LiveRoom | undefined) {
  await flushSave();
  const meta = (await storage.listBoards()).find((b) => b.id === id);
  const data = await storage.loadBoard(id);
  if (!meta || !data) return;
  await storage.saveBoard({ ...meta, room }, data);
  await refreshBoardList();
}

export async function duplicateBoard(id: string) {
  await flushSave();
  const data = await storage.loadBoard(id);
  const meta = useStore.getState().boards.find((b) => b.id === id);
  if (!data || !meta) return;
  await createBoard(`${meta.name} (copy)`, data.elements, data.code, { themeId: data.themeId, canvas: data.canvas, presentation: data.presentation });
}

/**
 * Signs out. Anything still waiting is sent first; if some changes still couldn't be (offline), the
 * person is asked before they're dropped. This browser's copies of their cloud boards are then
 * removed (they're on the server), so the next person on a shared computer doesn't see them.
 * Resolves false when the person chose to stay signed in.
 */
export async function signOutOfCanvas(confirmDrop: (count: number) => boolean): Promise<boolean> {
  const owner = useSession.getState().user?.id;
  await flushSave();
  await syncWaiting().catch(() => {});
  const waiting = unsyncedCount();
  if (waiting && !confirmDrop(waiting)) return false;
  await signOut().catch(() => {});
  if (owner) forgetWorkspaces();
  if (owner) await forgetCloudBoards(owner);
  await refreshBoardList();
  const s = useStore.getState();
  if (!s.boards.some((b) => b.id === s.boardId)) {
    if (s.boards.length) await openBoard(s.boards[0].id);
    else await createBoard();
  }
  return true;
}

export async function deleteBoard(id: string) {
  const meta = useStore.getState().boards.find((b) => b.id === id);
  // kept on Canvas cloud too: the server's copy goes to its bin as well
  if (meta) await deleteFromCloud(meta);
  await storage.deleteBoard(id);
  if (meta) liveHooks.deleted?.(meta);
  await refreshBoardList();
  if (useStore.getState().boardId === id) {
    const remaining = useStore.getState().boards;
    if (remaining.length) await openBoard(remaining[0].id);
    else await createBoard();
  }
}

/** The open board as it would be saved now. */
function snapshot(): Unsaved | null {
  const s = useStore.getState();
  if (!s.boardId) return null;
  const now = Date.now();
  const existing = s.boards.find((b) => b.id === s.boardId);
  const meta: BoardMeta = {
    id: s.boardId,
    name: s.boardName,
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
    elementCount: s.elements.length,
    cloud: existing?.cloud,
    room: existing?.room,
  };
  return { meta, data: { id: s.boardId, elements: s.elements, viewport: s.viewport, code: s.code, themeId: s.themeId, canvas: s.canvas, presentation: s.presentation } };
}

async function saveNow(snap = snapshot()) {
  if (!snap) return;
  const s = useStore.getState();
  const { meta } = snap;
  try {
    await storage.saveBoard(meta, snap.data);
    useStore.setState({ boards: [meta, ...s.boards.filter((b) => b.id !== meta.id)] });
    // kept on Canvas cloud: this change goes to the server shortly
    noteLocalChange(meta.id);
  } catch (e) {
    s.toast(e instanceof StorageQuotaError ? e.message : t('canvas.failedSaveBoard'), 'error');
  }
}

export async function flushSave() {
  if (saves.take()) await saveNow();
}

/** `now` for a choice made once; otherwise the save waits for the changes to pause. */
function scheduleSave(now = false) {
  // a board opened from a link isn't kept here (Save a copy makes one that is)
  if (suppressSave || useLinkView.getState().view) return;
  saves.request(now);
}

/**
 * Changes kept in localStorage when the page last closed before they were saved (unsavedBackup.ts),
 * put back in storage unless what's there is as new.
 */
async function restoreUnsaved() {
  const unsaved = takeUnsaved();
  if (!unsaved) return;
  const stored = (await storage.listBoards()).find((b) => b.id === unsaved.meta.id);
  if (!isNewer(unsaved, stored)) return;
  await storage.saveBoard(unsaved.meta, unsaved.data).catch(() => {});
  noteLocalChange(unsaved.meta.id);
}

function savePrefs() {
  const s = useStore.getState();
  storage.savePrefs({ theme: s.theme, lastBoardId: s.boardId, ...prefsOf(s) }).catch(() => {});
}

/** Saves which board is open (this device's own), and when a preference changed, the account's copy too. */
function savePrefsChanged() {
  savePrefs();
  noteSettingChange('prefs');
}

function preferredThemeId() {
  return useStore.getState().profile?.defaultCanvasThemeId ?? DEFAULT_THEME.id;
}

export async function saveProfile(profile: Profile | null) {
  useStore.setState({ profile });
  noteSettingChange('profile');
  try {
    await storage.saveProfile(profile);
  } catch (e) {
    useStore.getState().toast(e instanceof Error ? e.message : t('canvas.failedSaveProfile'), 'error');
  }
}

export async function saveCustomThemes(themes: Theme[]) {
  useStore.setState({ customThemes: themes });
  noteSettingChange('themes');
  try {
    await storage.saveThemes(themes);
  } catch (e) {
    useStore.getState().toast(e instanceof Error ? e.message : t('canvas.failedSaveThemes'), 'error');
  }
}

const darkQuery = typeof window !== 'undefined' ? window.matchMedia?.('(prefers-color-scheme: dark)') : undefined;
/** Resolves light/dark from the chosen mode, following the OS for 'system'. */
export function resolveTheme(mode: 'light' | 'dark' | 'system'): 'light' | 'dark' {
  return mode === 'system' ? (darkQuery?.matches ? 'dark' : 'light') : mode;
}

export async function saveLibrary(items: LibraryItem[]) {
  useStore.setState({ library: items });
  noteSettingChange('library');
  try {
    await storage.saveLibrary(items);
  } catch (e) {
    useStore.getState().toast(e instanceof Error ? e.message : t('canvas.failedSaveLibrary'), 'error');
  }
}

/** Until the session has settled (and, signed in, says which organisation it's in), up to a few seconds. */
function sessionSettled(): Promise<void> {
  const settled = () => {
    const s = useSession.getState();
    return s.status === 'signed-out' || (s.status === 'signed-in' && s.user?.permissions !== undefined);
  };
  if (settled()) return Promise.resolve();
  return new Promise((done) => {
    const stop = useSession.subscribe(() => settled() && finish());
    const timer = setTimeout(() => finish(), 5000);
    function finish() {
      stop();
      clearTimeout(timer);
      done();
    }
  });
}

/**
 * A board link (`/b/<token>`): someone signed in to the board's organisation joins it (it's then
 * in their Shared with me, and opens like their other boards); anyone else sees it, view-only,
 * without it being kept in this browser.
 */
async function openLinkFromAddress() {
  const found = linkInAddress();
  if (!found) return;
  history.replaceState(null, '', '/');
  const { token, organisation } = found;
  await sessionSettled();
  try {
    const linked = await openLink(token, organisation);
    if (linked.canJoin) await joinLink(token);
    await refreshBoardList();
    const theirs = useStore.getState().boards.find((b) => b.id === linked.board.id || b.server?.id === linked.board.id);
    if (theirs) return void (await openBoard(theirs.id));

    const content = await linkContent(token, organisation);
    liveHooks.leaving?.();
    await flushSave();
    suppressSave = true;
    useLinkView.setState({ view: { token, organisation, name: linked.board.name, role: linked.role } });
    useStore.setState({
      viewOnly: true,
      boardId: `link-${linked.board.id}`,
      boardName: linked.board.name,
      elements: content.elements ?? [],
      viewport: content.viewport ?? { x: 0, y: 0, zoom: 1 },
      code: content.code ?? '',
      themeId: content.themeId ?? 'default',
      canvas: content.canvas ?? findTheme(content.themeId, useStore.getState().customThemes).canvas ?? DEFAULT_CANVAS,
      presentation: content.presentation ?? DEFAULT_PRESENTATION,
      selectedIds: [],
      partsSet: null,
      editingId: null,
      past: [],
      future: [],
      boardsOpen: false,
    });
    suppressSave = false;
  } catch {
    useStore.getState().toast(t('sharing.linkUnavailable'), 'error');
  }
}

/** The board opened from a link, kept in this browser as the person's own copy. */
export async function saveLinkedCopy() {
  const s = useStore.getState();
  if (!useLinkView.getState().view) return;
  useLinkView.setState({ view: null });
  await createBoard(s.boardName, s.elements, s.code, { themeId: s.themeId, canvas: s.canvas, presentation: s.presentation });
  useStore.getState().toast(t('sharing.copySaved'));
}

async function importSharedFromHash() {
  if (!hasShareHash()) return;
  const shared = await decodeShareHash(location.hash);
  history.replaceState(null, '', location.pathname + location.search);
  if (shared) {
    await createBoard(t('canvas.sharedBoardName', { name: shared.name || t('canvas.sharedBoard') }), shared.elements, shared.code ?? '', { themeId: shared.themeId, canvas: shared.canvas, presentation: shared.presentation });
    useStore.getState().toast(t('canvas.sharedBoardAdded'));
  } else useStore.getState().toast(t('canvas.shareLinkBroken'), 'error');
}

let initializing: Promise<void> | null = null;
/** Loads prefs and boards once. Every caller waits for the same run (StrictMode calls it twice). */
export function initApp() {
  initializing ??= init();
  return initializing;
}

async function init() {
  // boards kept on Canvas cloud: what's waiting goes when the connection or a sign-in comes back
  startCloudSync();
  // where boards may be kept and how they may be shared, from the person's organisation
  startOrganisationSettings();
  // whether Copilot answers on an AI provider set in the app, when the deployment has no model
  startAiAnswers();
  const prefs = await storage.loadPrefs();
  // older prefs only stored an explicit light/dark theme
  const themeMode = prefs?.themeMode ?? (prefs?.theme ?? 'system');
  useStore.setState({
    themeMode,
    theme: resolveTheme(themeMode),
    // Gold was the default until petrol replaced it; move anyone still on the old default once
    // nothing chosen yet: the platform's default brand. A theme someone picked is kept, whatever it is.
    appThemeId: !prefs?.appThemeId || (prefs.appThemeId === 'wealth' && !prefs.appThemeV2) ? DEFAULT_APP_THEME.id : prefs.appThemeId,
    appAccent: prefs?.appAccent ?? '#0e5f73',
    customThemes: await storage.loadThemes(),
    profile: await storage.loadProfile(),
    grid: prefs?.grid ?? true,
    minimap: prefs?.minimap ?? true,
    snap: prefs?.snap ?? false,
    smartGuides: prefs?.smartGuides ?? true,
    dragPan: prefs?.dragPan ?? true,
    shapeRecognition: prefs?.shapeRecognition ?? true,
    laser: cleanLaser(prefs?.laser),
    boardsView: prefs?.boardsView ?? 'grid',
    style: (() => {
      const st = { ...DEFAULT_STYLE, ...(prefs?.style ?? {}) };
      // Artist (1) was the default sloppiness until Architect replaced it; move anyone still on it once
      if (prefs?.style && !prefs.sloppinessV2 && st.roughness === 1) st.roughness = 0.5;
      // sketchy drawing defaults to handwriting (earlier versions could save sketch + sans)
      return st.roughness > 0 && st.fontFamily === 'sans' ? { ...st, fontFamily: 'hand' as const } : st;
    })(),
    library: await storage.loadLibrary(),
  });
  // the person's settings follow them between devices when they're signed in; started once this
  // device's own are loaded, so the account's newer ones land on top of them, not under
  startSettingsSync();
  await restoreUnsaved();
  await refreshBoardList();
  const boards = useStore.getState().boards;
  const target = boards.find((b) => b.id === prefs?.lastBoardId) ?? boards[0];
  // in a bridge (lib/bridge.ts) the page around the frame sends the board to open: none of this
  // browser's boards is shown to it
  if (bridgeRequested()) useStore.setState({ boardId: null, elements: [], code: '' });
  else if (target) await openBoard(target.id);
  else await createBoard(t('canvas.myFirstBoard'));

  // a board link (/b/<token>) opens the board it's for
  await openLinkFromAddress();
  // a shared link (#share=…) imports a copy of the shared board — on load, or when pasted into an open tab
  await importSharedFromHash();
  await liveHooks.joinFromHash?.();
  window.addEventListener('hashchange', () => {
    void importSharedFromHash();
    void liveHooks.joinFromHash?.();
  });

  // autosave + cross-tab broadcast
  useStore.subscribe((s, prev) => {
    if (s.themeMode !== prev.themeMode) useStore.setState({ theme: resolveTheme(s.themeMode) });
    // a theme, canvas or slide setting is picked once: saved straight away
    if (s.themeId !== prev.themeId || s.canvas !== prev.canvas || s.presentation !== prev.presentation) scheduleSave(true);
    else if (s.elements !== prev.elements || s.boardName !== prev.boardName || s.code !== prev.code || s.viewport !== prev.viewport) scheduleSave();
    if (!suppressSave && channel && s.boardId && !isLiveBoard(s.boardId) && (s.elements !== prev.elements || s.boardName !== prev.boardName)) {
      const msg: SyncMessage = { from: TAB_ID, boardId: s.boardId, elements: s.elements, name: s.boardName };
      channel.postMessage(msg);
    }
    if (s.appThemeId !== prev.appThemeId || s.appAccent !== prev.appAccent || s.themeMode !== prev.themeMode || s.theme !== prev.theme || s.grid !== prev.grid || s.minimap !== prev.minimap || s.snap !== prev.snap || s.smartGuides !== prev.smartGuides || s.dragPan !== prev.dragPan || s.shapeRecognition !== prev.shapeRecognition || s.laser !== prev.laser || s.style !== prev.style || s.boardsView !== prev.boardsView) {
      // only light/dark following the system: not a choice to send to the account
      if (s.themeMode === prev.themeMode && s.theme !== prev.theme && s.appThemeId === prev.appThemeId && s.appAccent === prev.appAccent && s.grid === prev.grid && s.minimap === prev.minimap && s.snap === prev.snap && s.smartGuides === prev.smartGuides && s.dragPan === prev.dragPan && s.shapeRecognition === prev.shapeRecognition && s.laser === prev.laser && s.style === prev.style && s.boardsView === prev.boardsView) savePrefs();
      else savePrefsChanged();
    }
    // the dialog lists what is in storage, including boards created or deleted in other tabs
    if (s.boardsOpen && !prev.boardsOpen) void flushSave().then(refreshBoardList);
  });

  channel?.addEventListener('message', (ev: MessageEvent<SyncMessage>) => {
    const m = ev.data;
    const s = useStore.getState();
    if (m.from === TAB_ID || m.boardId !== s.boardId || interaction.active || s.editingId || isLiveBoard(m.boardId)) return;
    suppressSave = true;
    const ids = new Set(m.elements.map((e) => e.id));
    useStore.setState({ elements: m.elements, boardName: m.name, selectedIds: s.selectedIds.filter((id) => ids.has(id)) });
    suppressSave = false;
  });

  darkQuery?.addEventListener('change', () => {
    const s = useStore.getState();
    if (s.themeMode === 'system') useStore.setState({ theme: resolveTheme('system') });
  });

  // the page is going: changes still waiting are saved, and kept in localStorage too, since an
  // IndexedDB write started now may not finish (restoreUnsaved puts them back on the next start)
  const leaving = () => {
    if (!saves.take()) return;
    const snap = snapshot();
    if (!snap) return;
    keepUnsaved(snap);
    void saveNow(snap);
  };
  window.addEventListener('beforeunload', leaving);
  window.addEventListener('pagehide', leaving);
}

// This module wires autosave and cross-tab sync into the store once; a hot swap would run without
// that wiring (or wire a second copy), so a change here reloads the page instead.
if (import.meta.hot) import.meta.hot.accept(() => location.reload());
