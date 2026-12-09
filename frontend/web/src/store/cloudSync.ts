/**
 * Keeping boards on Canvas cloud (docs/platform-plan.md §8, phase 1 slice 4).
 *
 * Local first: this browser's copy (IndexedDB) stays the working copy of every board, so editing
 * works offline exactly as before. A board kept on Canvas cloud also has a link to its server
 * board, and every local save is sent to the server shortly after.
 *
 * - **Nothing is overwritten.** Each save says which server version it builds on. If another
 *   device saved first, their version is kept as a copy ("Name (other copy)") and this one is
 *   saved on top: both survive, and the person is told.
 * - **Offline or signed out**, the board is marked as waiting and sent on the next save, when the
 *   connection comes back, or at the next sign-in.
 * - **Boards from other devices** are listed and downloaded when opened.
 * - **Only the owner's boards sync**: a board kept by another account on this browser is left alone.
 * - **Boards shared with this person** are listed in every workspace, marked with their role; an
 *   editor's changes are sent like their own, a viewer's copy only ever comes from the server.
 *
 * The links live in their own small record (localStorage), written only here and synchronously.
 * The board store saves a board's metadata every few hundred milliseconds; if the links were part
 * of it, a save landing while a sync was in flight could put back an older server version.
 */
import { t } from '../i18n';
import { clientConfig } from '../platform/clientConfig';
import {
  createCloudBoard,
  deleteCloudBoard,
  getCloudBoard,
  getCloudContent,
  listCloudBoards,
  renameCloudBoard,
  saveCloudContent,
  type CloudContent,
} from '../platform/cloudBoards';
import { useSession } from '../platform/session';
import { can, Permissions } from '../platform/permissions';
import { listSharedWithMe, organisationAllows, useOrganisationSettings, type SharedBoard } from '../platform/sharing';
import { currentWorkspace, loadWorkspaces } from '../platform/workspaces';
import { storage } from '../storage/storage';
import type { BoardData, BoardMeta, ServerLink } from '../types';
import { useStore } from './store';

const SYNC_DELAY_MS = 2000;
const LINKS_KEY = 'slate:cloud-links';

/* ---------- the links ---------- */

type Links = Record<string, ServerLink>;

function readLinks(): Links {
  try {
    return JSON.parse(localStorage.getItem(LINKS_KEY) ?? '{}');
  } catch {
    return {};
  }
}

export const linkOf = (boardId: string): ServerLink | undefined => readLinks()[boardId];

function setLink(boardId: string, link: ServerLink | undefined) {
  const links = readLinks();
  if (link) links[boardId] = link;
  else delete links[boardId];
  localStorage.setItem(LINKS_KEY, JSON.stringify(links));
}

const me = () => useSession.getState().user?.id ?? null;

/** Whether this deployment has Canvas cloud and someone is signed in to it. */
export const cloudAvailable = () => clientConfig().signIn.enabled && useSession.getState().status === 'signed-in';

/** A link this person may sync: theirs, while they're signed in. */
const mine = (link: ServerLink | undefined): link is ServerLink => !!link && cloudAvailable() && link.owner === me();

const contentOf = (d: BoardData): CloudContent => ({
  elements: d.elements,
  viewport: d.viewport,
  code: d.code,
  themeId: d.themeId,
  canvas: d.canvas,
  presentation: d.presentation,
});

/* ---------- the board list ---------- */

/** Whether a link's board is in a workspace (links from before workspaces are in the owner's own). */
const inWorkspace = (link: ServerLink, workspace: { id: string; personal: boolean }) => (link.workspace ? link.workspace === workspace.id : workspace.personal);

/**
 * This browser's boards (with their cloud links), plus the cloud boards of the workspace being
 * shown that aren't here yet. Boards only in this browser show whichever workspace is chosen; a
 * cloud board shows in its own workspace only.
 */
export async function listBoardsWithCloud(): Promise<BoardMeta[]> {
  const links = readLinks();
  const all = (await storage.listBoards()).map((b) => (links[b.id] ? { ...b, server: links[b.id] } : b));
  if (!cloudAvailable()) return all;
  let cloud;
  let workspace;
  // null when it couldn't be asked: then nothing about shared boards changes here
  let shared: SharedBoard[] | null = null;
  try {
    if (!currentWorkspace()) await loadWorkspaces();
    workspace = currentWorkspace();
    [cloud, shared] = await Promise.all([listCloudBoards(workspace?.id), listSharedWithMe().catch(() => null)]);
  } catch {
    return all; // offline: what's here is still here
  }
  const owner = me()!;
  // a shared board's role can change, or the share end (then this browser's copy goes: it was theirs)
  let local = all;
  if (shared) {
    const roles = new Map(shared.map((s) => [s.board.id, s.role]));
    for (const [id, link] of Object.entries(links)) {
      if (!link.role || link.owner !== owner) continue;
      const role = roles.get(link.id);
      if (role === link.role) continue;
      if (role) setLink(id, { ...link, role });
      else {
        setLink(id, undefined);
        await storage.deleteBoard(id);
        local = local.filter((b) => b.id !== id);
      }
    }
  }
  const now = readLinks();
  const withLinks = local.map((b) => (now[b.id] ? { ...b, server: now[b.id] } : b));
  const inView = workspace ? withLinks.filter((b) => !b.server || b.server.owner !== owner || b.server.role || inWorkspace(b.server, workspace)) : withLinks;
  const here = new Set(Object.values(now).map((l) => l.id));
  const listed = new Set(cloud.map((c) => c.id));
  const remote: BoardMeta[] = [
    ...cloud.map((c) => ({ board: c, role: undefined as SharedBoard['role'] | undefined })),
    ...(shared ?? []).filter((s) => !listed.has(s.board.id)).map((s) => ({ board: s.board, role: s.role })),
  ]
    .filter(({ board: c }) => !here.has(c.id))
    .map(({ board: c, role }) => ({
      id: c.id,
      name: c.name,
      createdAt: Date.parse(c.createdAt),
      updatedAt: Date.parse(c.updatedAt),
      elementCount: c.elementCount,
      cloudOnly: true,
      server: { id: c.id, owner, version: c.version, name: c.name, workspace: c.workspaceId ?? undefined, ...(role ? { role } : {}) },
    }));
  return [...inView, ...remote].sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function refreshBoards() {
  useStore.setState({ boards: await listBoardsWithCloud() });
}

/* ---------- sending changes ---------- */

const timers = new Map<string, number>();
const running = new Map<string, Promise<void>>();
/** Goes up on every local change, so a sync knows whether more came in while it was sending. */
const changes = new Map<string, number>();

/** The board store saved a board: if it's kept on Canvas cloud, mark it and send it soon. */
export function noteLocalChange(id: string, delay = SYNC_DELAY_MS) {
  const link = linkOf(id);
  if (!link) return;
  changes.set(id, (changes.get(id) ?? 0) + 1);
  if (!link.dirty) setLink(id, { ...link, dirty: true });
  if (!mine(link)) return;
  clearTimeout(timers.get(id));
  timers.set(id, window.setTimeout(() => void syncBoard(id), delay));
}

/** Sends this browser's copy to the server now. One at a time per board. */
export function syncBoard(id: string): Promise<void> {
  clearTimeout(timers.get(id));
  timers.delete(id);
  const next = (running.get(id) ?? Promise.resolve()).then(() => send(id));
  const settled = next.finally(() => {
    if (running.get(id) === settled) running.delete(id);
  });
  running.set(id, settled);
  return settled;
}

/** Settles once every sync under way has finished (tests, and signing out). */
export const syncsDone = () => Promise.all([...running.values()]).then(() => undefined);

async function send(id: string) {
  const link = linkOf(id);
  if (!mine(link) || !link.dirty) return;
  // a board shared for viewing has nothing to send; a share that ended, nowhere to send it
  if (link.role && link.role !== 'Editor') return;
  const [meta, data] = [(await storage.listBoards()).find((b) => b.id === id), await storage.loadBoard(id)];
  if (!meta || !data) return;
  const before = changes.get(id) ?? 0;
  try {
    if (meta.name !== link.name) await renameCloudBoard(link.id, meta.name);
    const outcome = await saveCloudContent(link.id, link.version, contentOf(data));
    if (outcome.saved) settle(id, outcome.version, meta.name, before);
    else await keepBoth(id, meta, data, before);
  } catch {
    // offline, signed out, or the server refused: it stays marked, and goes with the next try
  }
  await refreshBoards();
}

/** Records a successful save; still waiting if more changes came in while it was being sent. */
function settle(id: string, version: number, name: string, changesBefore: number) {
  const latest = linkOf(id);
  if (!latest) return; // stopped being a cloud board meanwhile
  setLink(id, { ...latest, version, name, dirty: (changes.get(id) ?? 0) !== changesBefore });
}

/**
 * Someone saved this board elsewhere since this copy last synced. Keep theirs as a copy, on the
 * server and here, then save this one on top of their version, so neither is lost.
 */
async function keepBoth(id: string, meta: BoardMeta, data: BoardData, changesBefore: number) {
  const link = linkOf(id)!;
  const [theirs, info] = await Promise.all([getCloudContent(link.id), getCloudBoard(link.id)]);
  const copyName = t('cloud.otherCopy', { name: info.name });
  // in the same workspace as the board it's a copy of
  const copy = await createCloudBoard(copyName, theirs.content, link.workspace);
  const now = Date.now();
  await storage.saveBoard(
    { id: copy.id, name: copyName, createdAt: now, updatedAt: now, elementCount: theirs.content.elements?.length ?? 0 },
    { ...theirs.content, id: copy.id } as BoardData,
  );
  setLink(copy.id, { id: copy.id, owner: link.owner, version: copy.version, name: copyName, workspace: copy.workspaceId ?? link.workspace });
  const outcome = await saveCloudContent(link.id, theirs.version, contentOf(data));
  if (outcome.saved) settle(id, outcome.version, meta.name, changesBefore);
  useStore.getState().toast(t('cloud.conflictKept', { name: copyName }), 'info');
}

/** Sends every board of this person's that's waiting (after going online, or signing in). */
export async function syncWaiting() {
  if (!cloudAvailable()) return;
  for (const [id, link] of Object.entries(readLinks())) if (link.dirty && mine(link)) await syncBoard(id);
}

/* ---------- opening ---------- */

/**
 * Before a board opens: downloads it if it's only on the server, or brings this copy up to date
 * when the server has a newer version and nothing here is waiting to be sent.
 */
export async function prepareOpen(id: string) {
  const listed = useStore.getState().boards.find((b) => b.id === id);
  if (listed?.cloudOnly && listed.server && mine(listed.server)) {
    const { content, version } = await getCloudContent(listed.server.id);
    await storage.saveBoard(
      { id, name: listed.name, createdAt: listed.createdAt, updatedAt: listed.updatedAt, elementCount: content.elements?.length ?? 0 },
      { ...content, id } as BoardData,
    );
    setLink(id, { ...listed.server, version, dirty: false });
    return;
  }
  const link = linkOf(id);
  if (!mine(link)) return;
  try {
    const remote = await getCloudBoard(link.id);
    if (remote.version === link.version) return;
    if (link.dirty) return void (await syncBoard(id)); // changed here and there: keeps both
    const meta = (await storage.listBoards()).find((b) => b.id === id);
    const { content, version } = await getCloudContent(link.id);
    if (!meta) return;
    await storage.saveBoard(
      { ...meta, name: remote.name, updatedAt: Date.parse(remote.updatedAt), elementCount: content.elements?.length ?? 0 },
      { ...content, id } as BoardData,
    );
    setLink(id, { ...link, version, name: remote.name, dirty: false });
  } catch {
    // offline: open what's here
  }
}

/* ---------- where a board lives ---------- */

/** Keeps a board of this browser's on Canvas cloud too. */
export async function moveToCloud(id: string) {
  if (linkOf(id) || !organisationAllows('cloud')) return;
  const meta = (await storage.listBoards()).find((b) => b.id === id);
  const data = await storage.loadBoard(id);
  if (!meta || !data) return;
  // into the workspace being shown
  const workspace = currentWorkspace() ?? (await loadWorkspaces(), currentWorkspace());
  const created = await createCloudBoard(meta.name, contentOf(data), workspace?.id);
  setLink(id, { id: created.id, owner: me()!, version: created.version, name: meta.name, workspace: created.workspaceId ?? workspace?.id });
  await refreshBoards();
}

/**
 * A new board goes where the organisation keeps new boards: on Canvas cloud when that's its
 * default (or this browser isn't allowed), if this person may start boards there.
 */
export async function keepNewBoard(id: string) {
  const settings = useOrganisationSettings.getState().settings;
  if (!settings || !cloudAvailable() || !can(Permissions.createBoards)) return;
  const cloudFirst = settings.defaultLocation === 'cloud' || !settings.allowedLocations.includes('browser');
  if (cloudFirst && settings.allowedLocations.includes('cloud')) await moveToCloud(id).catch(() => undefined);
}

/** Boards in this browser that aren't on Canvas cloud. */
export const boardsOnlyHere = (boards: BoardMeta[]) => boards.filter((b) => !b.server && !b.cloudOnly);

export async function moveAllToCloud(): Promise<number> {
  const links = readLinks();
  let moved = 0;
  for (const b of await storage.listBoards()) {
    if (links[b.id]) continue;
    await moveToCloud(b.id);
    moved++;
  }
  return moved;
}

/**
 * Whether a board can stop being kept on Canvas cloud from here: only from the person's own
 * workspace. In a shared one, that would take it away from everyone else.
 */
export function canKeepOnlyHere(link: ServerLink | undefined): boolean {
  if (!link || !mine(link) || link.role) return false;
  // where the organisation doesn't keep boards in browsers, a cloud board stays on the cloud
  if (!organisationAllows('browser')) return false;
  const own = currentWorkspace();
  return !link.workspace || (!!own?.personal && link.workspace === own.id);
}

/** Stops keeping a board on Canvas cloud: the server's copy goes to its bin; this browser's stays. */
export async function keepOnlyHere(id: string) {
  const link = linkOf(id);
  if (!link || !canKeepOnlyHere(link)) return;
  await deleteCloudBoard(link.id);
  setLink(id, undefined);
  await refreshBoards();
}

/** A board is being deleted: its server copy goes too (to the server's bin, with its history). */
export async function deleteFromCloud(meta: BoardMeta) {
  const link = meta.server ?? linkOf(meta.id);
  if (!mine(link)) return;
  // someone else's board: only this browser's copy goes (it's still shared with them)
  if (link.role) return void setLink(meta.id, undefined);
  try {
    await deleteCloudBoard(link.id);
  } catch {
    /* offline: the server keeps it, and it shows up again from the server next time */
  }
  setLink(meta.id, undefined);
}

/** After restoring an old version on the server: this browser's copy becomes that version. */
export async function adoptServerVersion(id: string) {
  const link = linkOf(id);
  if (!mine(link)) return;
  const meta = (await storage.listBoards()).find((b) => b.id === id);
  const { content, version } = await getCloudContent(link.id);
  if (!meta) return;
  await storage.saveBoard({ ...meta, updatedAt: Date.now(), elementCount: content.elements?.length ?? 0 }, { ...content, id } as BoardData);
  setLink(id, { ...link, version, dirty: false });
}

/* ---------- signing out ---------- */

/** How many of this person's boards here have changes the server doesn't have yet. */
export function unsyncedCount(): number {
  const owner = me();
  return Object.values(readLinks()).filter((l) => l.owner === owner && l.dirty).length;
}

/**
 * When signing out: this browser's copies of the person's cloud boards are removed, so the next
 * person on a shared computer doesn't see them. They're on the server.
 */
export async function forgetCloudBoards(owner: string) {
  for (const [id, link] of Object.entries(readLinks())) {
    if (link.owner !== owner) continue;
    await storage.deleteBoard(id);
    setLink(id, undefined);
  }
}

/** Starts syncing: what's waiting goes when the connection comes back and when someone signs in. */
export function startCloudSync() {
  addEventListener('online', () => void syncWaiting());
  let status = useSession.getState().status;
  useSession.subscribe((s) => {
    if (s.status === 'signed-in' && status !== 'signed-in') void syncWaiting().then(refreshBoards);
    status = s.status;
  });
}
