/**
 * The signed-in person's boards on the server (`/v1/canvas/boards`, docs/platform-plan.md §8).
 * Thin, typed calls; when to call them is store/cloudSync.ts's business.
 */
import type { BoardData } from '../types';
import { authFetch } from './session';

export interface CloudBoard {
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
  revision: number;
  version: number;
  elementCount: number;
  workspaceId: string | null;
}

export interface CloudRevision {
  number: number;
  kind: 'Autosave' | 'Checkpoint' | 'Restore';
  createdAt: string;
  updatedAt: string;
  bytes: number;
}

/** What a board's content is on the server: the parts of BoardData that travel (not its local id). */
export type CloudContent = Omit<BoardData, 'id'>;

export class CloudError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

const BASE = '/v1/canvas/boards';
const etag = (version: number) => `"${version}"`;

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

const json = (body: unknown): RequestInit => ({ headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

/** The boards in a workspace (the person's own when none is named). */
export async function listCloudBoards(workspaceId?: string): Promise<CloudBoard[]> {
  return (await ok(await authFetch(workspaceId ? `${BASE}?workspace=${encodeURIComponent(workspaceId)}` : BASE))).json();
}

export async function createCloudBoard(name: string, content: CloudContent, workspaceId?: string): Promise<CloudBoard> {
  return (await ok(await authFetch(BASE, { method: 'POST', ...json({ name, content, workspaceId }) }))).json();
}

export async function getCloudBoard(id: string): Promise<CloudBoard> {
  return (await ok(await authFetch(`${BASE}/${id}`))).json();
}

/** The content, with images put back inline so the editor can draw them, and its version. */
export async function getCloudContent(id: string): Promise<{ content: CloudContent; version: number }> {
  const res = await ok(await authFetch(`${BASE}/${id}/content?inline=true`));
  return { content: await res.json(), version: Number(JSON.parse(res.headers.get('ETag') ?? '0')) };
}

export type SaveOutcome = { saved: true; version: number; revision: number } | { saved: false; conflict: true; currentVersion: number };

/** Saves on top of `version`. When someone else has saved since, says so instead of overwriting. */
export async function saveCloudContent(id: string, version: number, content: CloudContent, checkpoint = false): Promise<SaveOutcome> {
  const res = await authFetch(`${BASE}/${id}/content${checkpoint ? '?checkpoint=true' : ''}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', 'If-Match': etag(version) },
    body: JSON.stringify(content),
  });
  if (res.status === 412) return { saved: false, conflict: true, currentVersion: (await res.json()).currentVersion };
  const body = await (await ok(res)).json();
  return { saved: true, version: body.version, revision: body.revision };
}

export async function renameCloudBoard(id: string, name: string): Promise<void> {
  await ok(await authFetch(`${BASE}/${id}`, { method: 'PATCH', ...json({ name }) }));
}

export async function deleteCloudBoard(id: string): Promise<void> {
  const res = await authFetch(`${BASE}/${id}`, { method: 'DELETE' });
  if (res.status !== 404) await ok(res); // already gone is fine
}

export async function listRevisions(id: string): Promise<CloudRevision[]> {
  return (await ok(await authFetch(`${BASE}/${id}/revisions`))).json();
}

export async function getRevisionContent(id: string, number: number): Promise<CloudContent> {
  return (await ok(await authFetch(`${BASE}/${id}/revisions/${number}/content?inline=true`))).json();
}

/** Makes an old revision current (as a new one). A conflict if the board moved on since `version`. */
export async function restoreRevision(id: string, number: number, version: number): Promise<SaveOutcome> {
  const res = await authFetch(`${BASE}/${id}/revisions/${number}/restore`, { method: 'POST', headers: { 'If-Match': etag(version) } });
  if (res.status === 412) return { saved: false, conflict: true, currentVersion: (await res.json()).currentVersion };
  const body = await (await ok(res)).json();
  return { saved: true, version: body.version, revision: body.revision };
}
