/**
 * A signed-in person's settings follow them between devices (docs/platform-plan.md §9, phase 1
 * slice 5): the app's preferences, their own canvas themes, their profile and their library.
 *
 * - **Local first**, like boards: this browser keeps its copy and works the same signed out. When
 *   signed in, each change is sent to the account shortly after.
 * - **Newest wins**, per kind of setting: each value carries when it was last changed, and at
 *   sign-in (or start-up, signed in) the newer of this browser's and the account's is kept.
 * - **Not everything travels.** The board that was open last belongs to the device.
 * - **Another person's settings stay put.** If this browser's settings were synced to someone
 *   else's account, signing in as a new person takes theirs and never sends the other person's
 *   profile or library to them.
 * - A library over the server's size limit (64 KB, which images can pass) stays on this device.
 */
import { clientConfig, loadClientConfig, apiBase } from '../platform/clientConfig';
import { getPreference, putPreference, PreferenceTooLarge, type Stamped } from '../platform/preferences';
import { useSession } from '../platform/session';
import { storage } from '../storage/storage';
import type { LibraryItem, Prefs, Profile, Theme } from '../types';
import { useStore, type Store } from './store';
import { cleanLaser } from '../lib/laser';

export type SettingKind = 'prefs' | 'themes' | 'profile' | 'library';
const KINDS: SettingKind[] = ['prefs', 'themes', 'profile', 'library'];
const keyOf = (kind: SettingKind) => `canvas:${kind}`;

const SEND_DELAY_MS = 1500;
const STAMPS_KEY = 'slate:settings-sync';

/** The app's preferences that follow the person: everything in Prefs but the device's last board. */
export type SyncedPrefs = Omit<Prefs, 'lastBoardId' | 'theme'>;

/* ---------- when each kind last changed here, and whose it is ---------- */

interface Stamps {
  /** The account these settings were last synced with; null while they've only been this device's. */
  owner: string | null;
  changed: Partial<Record<SettingKind, number>>;
  /** Kinds the server refused as too large: they stay here until they change again. */
  tooLarge?: SettingKind[];
}

function readStamps(): Stamps {
  try {
    return { owner: null, changed: {}, ...JSON.parse(localStorage.getItem(STAMPS_KEY) ?? '{}') };
  } catch {
    return { owner: null, changed: {} };
  }
}
const writeStamps = (s: Stamps) => localStorage.setItem(STAMPS_KEY, JSON.stringify(s));

/* ---------- reading and applying values ---------- */

export function prefsOf(s: Store): SyncedPrefs {
  return { themeMode: s.themeMode, appThemeId: s.appThemeId, appThemeV2: true, sloppinessV2: true, appAccent: s.appAccent, grid: s.grid, minimap: s.minimap, snap: s.snap, smartGuides: s.smartGuides, dragPan: s.dragPan, shapeRecognition: s.shapeRecognition, laser: s.laser, style: s.style, boardsView: s.boardsView };
}

function valueOf(kind: SettingKind): unknown {
  const s = useStore.getState();
  switch (kind) {
    case 'prefs':
      return prefsOf(s);
    case 'themes':
      return s.customThemes;
    case 'profile':
      return s.profile;
    case 'library':
      return s.library;
  }
}

/** True while the account's values are being put in place: those aren't changes to send back. */
let applying = false;

async function apply(kind: SettingKind, value: unknown) {
  applying = true;
  try {
    switch (kind) {
      case 'prefs': {
        const p = value as SyncedPrefs;
        useStore.setState({
          ...(p.themeMode && { themeMode: p.themeMode }),
          ...(p.appThemeId && { appThemeId: p.appThemeId }),
          ...(p.appAccent && { appAccent: p.appAccent }),
          ...(p.grid !== undefined && { grid: p.grid }),
          ...(p.minimap !== undefined && { minimap: p.minimap }),
          ...(p.snap !== undefined && { snap: p.snap }),
          ...(p.smartGuides !== undefined && { smartGuides: p.smartGuides }),
          ...(p.dragPan !== undefined && { dragPan: p.dragPan }),
          ...(p.shapeRecognition !== undefined && { shapeRecognition: p.shapeRecognition }),
          ...(p.laser && { laser: cleanLaser(p.laser) }),
          ...(p.style && { style: { ...useStore.getState().style, ...p.style } }),
          ...(p.boardsView && { boardsView: p.boardsView }),
        });
        const s = useStore.getState();
        await storage.savePrefs({ theme: s.theme, lastBoardId: s.boardId, ...prefsOf(s) });
        break;
      }
      case 'themes':
        useStore.setState({ customThemes: (value as Theme[]) ?? [] });
        await storage.saveThemes((value as Theme[]) ?? []);
        break;
      case 'profile':
        useStore.setState({ profile: value as Profile | null });
        await storage.saveProfile(value as Profile | null);
        break;
      case 'library':
        useStore.setState({ library: (value as LibraryItem[]) ?? [] });
        await storage.saveLibrary((value as LibraryItem[]) ?? []);
        break;
    }
  } finally {
    applying = false;
  }
}

/* ---------- sending ---------- */

const signedIn = () => clientConfig().signIn.enabled && useSession.getState().status === 'signed-in';
const timers = new Map<SettingKind, number>();

/** A setting changed on this device: remember when, and send it to the account soon. */
export function noteSettingChange(kind: SettingKind, delay = SEND_DELAY_MS) {
  if (applying) return;
  const stamps = readStamps();
  stamps.changed[kind] = Date.now();
  stamps.tooLarge = stamps.tooLarge?.filter((k) => k !== kind);
  writeStamps(stamps);
  if (!signedIn()) return;
  clearTimeout(timers.get(kind));
  timers.set(kind, window.setTimeout(() => void send(kind), delay));
}

async function send(kind: SettingKind) {
  timers.delete(kind);
  if (!signedIn()) return;
  const stamps = readStamps();
  try {
    await putPreference(keyOf(kind), { updatedAt: stamps.changed[kind] ?? Date.now(), value: valueOf(kind) });
  } catch (e) {
    if (e instanceof PreferenceTooLarge) writeStamps({ ...readStamps(), tooLarge: [...new Set([...(readStamps().tooLarge ?? []), kind])] });
    // offline: it goes at the next sign-in or start-up, when this device's copy is newer
  }
}

/** Sends whatever is waiting now (tests). */
export async function flushSettings() {
  const waiting = [...timers.keys()];
  for (const kind of waiting) {
    clearTimeout(timers.get(kind));
    await send(kind);
  }
}

/* ---------- at sign-in ---------- */

/**
 * Brings this device and the account together, kind by kind: the newer value wins. A setting this
 * device never changed (still the defaults) always gives way to the account's.
 */
export async function syncSettings() {
  const user = useSession.getState().user;
  if (!signedIn() || !user) return;
  const stamps = readStamps();
  // settings synced with another account are theirs: take this person's, and send none of the other's
  const someoneElses = stamps.owner !== null && stamps.owner !== user.id;
  if (someoneElses) stamps.changed = {};
  stamps.owner = user.id;
  writeStamps(stamps);

  await Promise.all(
    KINDS.map(async (kind) => {
      let remote: Stamped<unknown> | null;
      try {
        remote = await getPreference(keyOf(kind));
      } catch {
        return; // offline or refused: keep this device's
      }
      const here = stamps.changed[kind];
      if (remote && remote.updatedAt === here) return; // already the same
      if (remote && (here === undefined || remote.updatedAt > here)) {
        await apply(kind, remote.value);
        const now = readStamps();
        now.changed[kind] = remote.updatedAt;
        writeStamps(now);
      } else if (!someoneElses && (here !== undefined || hasValue(kind)) && !stamps.tooLarge?.includes(kind)) {
        if (here === undefined) writeStamps({ ...readStamps(), changed: { ...readStamps().changed, [kind]: Date.now() } });
        await send(kind);
      }
    }),
  );
  fillProfileFromAccount();
}

/** Whether this device has anything of its own for a kind worth giving the account. */
function hasValue(kind: SettingKind): boolean {
  const v = valueOf(kind);
  return kind === 'prefs' ? true : Array.isArray(v) ? v.length > 0 : v !== null;
}

/** A profile with no name takes the account's. */
function fillProfileFromAccount() {
  const { profile } = useStore.getState();
  const name = accountName();
  if (profile && !profile.name.trim() && name) {
    const updated = { ...profile, name, updatedAt: Date.now() };
    useStore.setState({ profile: updated });
    void storage.saveProfile(updated);
    noteSettingChange('profile', 0);
  }
}

/** The signed-in person's name, from their account. */
export function accountName(): string {
  const u = useSession.getState().user;
  return u ? `${u.firstName ?? ''} ${u.lastName ?? ''}`.trim() : '';
}

/* ---------- starting ---------- */

let firstSync: Promise<void> | null = null;

/** Syncs at every sign-in, and once at start-up when someone is already signed in. */
export function startSettingsSync() {
  let status = useSession.getState().status;
  let resolveFirst: () => void = () => {};
  firstSync = new Promise<void>((r) => (resolveFirst = r));
  const onStatus = (s: { status: string }) => {
    if (s.status === 'signed-in' && status !== 'signed-in') void syncSettings().finally(resolveFirst);
    else if (s.status === 'signed-out') resolveFirst();
    status = s.status as typeof status;
  };
  useSession.subscribe(onStatus);
  if (status !== 'unknown') onStatus({ status });
}

/**
 * Settles once it's known whether someone is signed in and, if so, their settings are here: what
 * the first-visit welcome waits for, so a signed-in person isn't asked again for what their account
 * already has. At once in the Local edition; never more than a few seconds.
 */
export async function settingsReady(timeoutMs = 3000): Promise<void> {
  if (apiBase() === null) return;
  const config = await Promise.race([loadClientConfig(), new Promise<null>((r) => setTimeout(() => r(null), timeoutMs))]);
  if (!config?.signIn.enabled || !firstSync) return;
  await Promise.race([firstSync, new Promise<void>((r) => setTimeout(r, timeoutMs))]);
}
