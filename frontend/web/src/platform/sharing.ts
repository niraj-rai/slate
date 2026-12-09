/**
 * Sharing boards and the organisation's storage and sharing settings (docs/platform-plan.md §7, §9).
 * Thin, typed calls on `/v1/canvas/boards/{id}/shares`, `/v1/canvas/boards/shared`,
 * `/v1/canvas/boards/links/{token}` and `/v1/canvas/organisation/settings`.
 */
import { create } from 'zustand';
import { TENANT_HEADER } from './accounts';
import { apiBase, type StorageLocation } from './clientConfig';
import { CloudError, type CloudBoard, type CloudContent } from './cloudBoards';
import { authFetch, useSession } from './session';

export type ShareRole = 'Viewer' | 'Commenter' | 'Editor';
export const SHARE_ROLES: ShareRole[] = ['Viewer', 'Commenter', 'Editor'];

export interface BoardShare {
  id: string;
  kind: 'person' | 'link';
  role: ShareRole;
  userId: string | null;
  name: string | null;
  email: string | null;
  /** Invited as a guest, and hasn't signed in yet. */
  pending: boolean;
  /** Joined through a link: taking the link away takes this too. */
  viaLink: boolean;
  expiresAt: string | null;
  createdAt: string;
  /** Only in the answer that made a link: it isn't shown again. */
  token?: string | null;
}

export interface SharedBoard {
  board: CloudBoard;
  role: ShareRole;
}

export interface LinkedBoard {
  board: CloudBoard;
  role: ShareRole;
  /** Signed in to the board's organisation: can add it to their Shared with me. */
  canJoin: boolean;
}

export type LinkSetting = 'off' | 'view' | 'edit';

/** The server's names for storage locations, and the app's. */
const LOCATION_NAMES: Record<string, StorageLocation> = { browser: 'browser', cloud: 'cloud', 'google-drive': 'gdrive', onedrive: 'onedrive', dropbox: 'dropbox' };
const SERVER_NAMES = Object.fromEntries(Object.entries(LOCATION_NAMES).map(([k, v]) => [v, k])) as Record<StorageLocation, string>;

export interface OrganisationSettings {
  publicLinks: LinkSetting;
  externalGuests: boolean;
  allowedLocations: StorageLocation[];
  defaultLocation: StorageLocation;
  canManage: boolean;
}

const BASE = '/v1/canvas/boards';
const SETTINGS = '/v1/canvas/organisation/settings';

async function ok(res: Response): Promise<Response> {
  if (res.ok) return res;
  let detail = res.statusText;
  try {
    const body = await res.json();
    detail = body.detail ?? body.title ?? detail;
  } catch {
    /* not JSON */
  }
  throw new CloudError(res.status, detail);
}

const send = (method: string, body: unknown): RequestInit => ({ method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

/* ---- shares of one board ---- */

export async function listShares(boardId: string): Promise<BoardShare[]> {
  return (await ok(await authFetch(`${BASE}/${encodeURIComponent(boardId)}/shares`))).json();
}

export async function shareWithPerson(boardId: string, email: string, role: ShareRole, expiresAt: string | null): Promise<BoardShare> {
  return (await ok(await authFetch(`${BASE}/${encodeURIComponent(boardId)}/shares`, send('POST', { email, role, expiresAt })))).json();
}

export async function makeLink(boardId: string, role: ShareRole, expiresAt: string | null): Promise<BoardShare> {
  return (await ok(await authFetch(`${BASE}/${encodeURIComponent(boardId)}/shares`, send('POST', { link: true, role, expiresAt })))).json();
}

export async function changeShare(boardId: string, shareId: string, role: ShareRole, expiresAt: string | null): Promise<BoardShare> {
  return (await ok(await authFetch(`${BASE}/${encodeURIComponent(boardId)}/shares/${encodeURIComponent(shareId)}`, send('PATCH', { role, expiresAt })))).json();
}

export async function stopSharing(boardId: string, shareId: string): Promise<void> {
  await ok(await authFetch(`${BASE}/${encodeURIComponent(boardId)}/shares/${encodeURIComponent(shareId)}`, { method: 'DELETE' }));
}

/** Boards other people have shared with the signed-in person. */
export async function listSharedWithMe(): Promise<SharedBoard[]> {
  return (await ok(await authFetch(`${BASE}/shared`))).json();
}

/* ---- links ---- */

/** The address a link opens at: the app, naming the organisation when the board is in one. */
export function linkUrl(token: string): string {
  const organisation = useSession.getState().user?.organisation?.slug;
  return `${location.origin}/b/${token}${organisation ? `?organisation=${encodeURIComponent(organisation)}` : ''}`;
}

/** A link's token and organisation, if this page was opened at one (`/b/<token>?organisation=…`). */
export function linkInAddress(): { token: string; organisation: string | null } | null {
  const m = /^\/b\/([A-Za-z0-9_-]{20,100})\/?$/.exec(location.pathname);
  return m ? { token: m[1], organisation: new URLSearchParams(location.search).get('organisation') } : null;
}

/**
 * Asks about a link as the signed-in person when they're signed in to its organisation (so they can
 * join it), and as anyone otherwise: a session's token names its own organisation, and a link from
 * another one isn't found there.
 */
function linkFetch(path: string, organisation: string | null, init: RequestInit = {}): Promise<Response> {
  const session = useSession.getState();
  const mine = session.status === 'signed-in' && (session.user?.organisation?.slug ?? null) === organisation;
  if (mine) return authFetch(path, init);
  return fetch(`${apiBase() ?? ''}${path}`, { ...init, headers: { ...(init.headers as Record<string, string>), ...(organisation ? { [TENANT_HEADER]: organisation } : {}) } });
}

export async function openLink(token: string, organisation: string | null): Promise<LinkedBoard> {
  return (await ok(await linkFetch(`${BASE}/links/${encodeURIComponent(token)}`, organisation))).json();
}

export async function linkContent(token: string, organisation: string | null): Promise<CloudContent> {
  return (await ok(await linkFetch(`${BASE}/links/${encodeURIComponent(token)}/content`, organisation))).json();
}

export async function joinLink(token: string): Promise<SharedBoard> {
  return (await ok(await authFetch(`${BASE}/links/${encodeURIComponent(token)}/join`, { method: 'POST' }))).json();
}

/* ---- the organisation's settings ---- */

const fromServer = (s: Record<string, unknown>): OrganisationSettings => ({
  publicLinks: s.publicLinks as LinkSetting,
  externalGuests: !!s.externalGuests,
  allowedLocations: ((s.allowedLocations as string[]) ?? []).map((l) => LOCATION_NAMES[l]).filter(Boolean),
  defaultLocation: LOCATION_NAMES[s.defaultLocation as string] ?? 'browser',
  canManage: !!s.canManage,
});

export async function getOrganisationSettings(): Promise<OrganisationSettings> {
  return fromServer(await (await ok(await authFetch(SETTINGS))).json());
}

export async function saveOrganisationSettings(change: Partial<Omit<OrganisationSettings, 'canManage'>>): Promise<OrganisationSettings> {
  const body = {
    ...change,
    allowedLocations: change.allowedLocations?.map((l) => SERVER_NAMES[l]),
    defaultLocation: change.defaultLocation && SERVER_NAMES[change.defaultLocation],
  };
  const saved = fromServer(await (await ok(await authFetch(SETTINGS, send('PUT', body)))).json());
  useOrganisationSettings.setState({ settings: saved });
  return saved;
}

/** The signed-in person's organisation settings, loaded with their session; null until then (or signed out). */
export const useOrganisationSettings = create<{ settings: OrganisationSettings | null }>(() => ({ settings: null }));

/** Whether boards may be kept there: what the deployment offers, narrowed by the organisation's settings once known. */
export function organisationAllows(location: StorageLocation): boolean {
  const s = useOrganisationSettings.getState().settings;
  return !s || s.allowedLocations.includes(location);
}

export async function loadOrganisationSettings(): Promise<void> {
  try {
    useOrganisationSettings.setState({ settings: await getOrganisationSettings() });
  } catch {
    useOrganisationSettings.setState({ settings: null }); // an older server, or offline: the deployment's own offer stands
  }
}

/** Loads them at sign-in, and forgets them at sign-out. */
export function startOrganisationSettings() {
  let status = useSession.getState().status;
  if (status === 'signed-in') void loadOrganisationSettings();
  useSession.subscribe((s) => {
    if (s.status === 'signed-in' && status !== 'signed-in') void loadOrganisationSettings();
    if (s.status !== 'signed-in' && status === 'signed-in') useOrganisationSettings.setState({ settings: null });
    status = s.status;
  });
}
