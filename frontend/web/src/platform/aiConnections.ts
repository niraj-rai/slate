/**
 * Which AI provider answers Copilot, and with whose key (docs/platform-plan.md §10, phase 3 slice 6):
 * thin, typed calls on `/v1/canvas/ai`. A key goes to the server once, when it's set, and is never
 * sent back: only its last four characters are.
 */
import { create } from 'zustand';
import { apiBase, clientConfig } from './clientConfig';
import { CloudError } from './cloudBoards';
import { authFetch, useSession } from './session';

export type AiProviderId = 'classic' | 'anthropic' | 'openai' | 'custom';

export interface AiProvider {
  id: AiProviderId;
  label: string;
  keyRequired: boolean;
  /** The connection gives its own address (an OpenAI-compatible endpoint). */
  ownEndpoint: boolean;
  defaultModel: string;
}

export interface AiConnection {
  provider: AiProviderId;
  label: string;
  endpoint: string | null;
  model: string | null;
  /** The key's last four characters; null without a key, or for someone who doesn't manage it. */
  keyLast4: string | null;
  updatedAt: string;
}

export interface AiWorkspace {
  id: string;
  name: string;
  connection: AiConnection | null;
}

export interface AiOverview {
  providers: AiProvider[];
  /** The deployment has a model of its own, used when no connection answers. */
  deployment: boolean;
  /** The personal tier: no organisation provider, only a key of one's own. */
  personal: boolean;
  organisation: AiConnection | null;
  canManageOrganisation: boolean;
  allowUserKeys: boolean;
  mine: AiConnection | null;
  /** The shared workspaces this person may set a provider for. */
  workspaces: AiWorkspace[];
  /** Copilot on the server answers for this person somewhere. */
  answers: boolean;
  /** Which models people may choose in Copilot (ids, or starts ending *), for those who manage it; null for any. */
  modelRule: string | null;
}

/** What setting a connection sends. Leave the key out to keep the one already there (same provider only). */
export interface AiConnectionInput {
  provider: AiProviderId;
  endpoint?: string;
  model?: string;
  key?: string;
}

const BASE = '/v1/canvas/ai';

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

const send = (method: string, body?: unknown): RequestInit =>
  body === undefined ? { method } : { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) };

async function call(path: string, init?: RequestInit): Promise<AiOverview> {
  const overview = (await (await ok(await authFetch(`${BASE}${path}`, init))).json()) as AiOverview;
  useAiAnswers.setState({ answers: overview.answers });
  return overview;
}

export const getAiOverview = () => call('');
export const setOrganisationAi = (input: AiConnectionInput) => call('/organisation', send('PUT', input));
export const removeOrganisationAi = () => call('/organisation', send('DELETE'));
export const setAllowUserKeys = (allow: boolean) => call('/organisation/allow-user-keys', send('PUT', { allow }));
export const setModelRule = (models: string) => call('/organisation/models', send('PUT', { models }));
export const setWorkspaceAi = (id: string, input: AiConnectionInput) => call(`/workspaces/${encodeURIComponent(id)}`, send('PUT', input));
export const removeWorkspaceAi = (id: string) => call(`/workspaces/${encodeURIComponent(id)}`, send('DELETE'));
export const setMyAi = (input: AiConnectionInput) => call('/me', send('PUT', input));
export const removeMyAi = () => call('/me', send('DELETE'));

/**
 * Whether Copilot on the server answers for the signed-in person on a provider connection, when the
 * deployment has no model of its own: null until asked (or signed out).
 */
export const useAiAnswers = create<{ answers: boolean | null }>(() => ({ answers: null }));

async function loadAiAnswers() {
  try {
    await getAiOverview();
  } catch {
    useAiAnswers.setState({ answers: false }); // an older server, or offline: the browser's Copilot stands
  }
}

/** Asks at sign-in when connections could answer, and forgets at sign-out. */
export function startAiAnswers() {
  const wanted = () => clientConfig().copilot.connections && !clientConfig().copilot.enabled && apiBase() !== null;
  let status = useSession.getState().status;
  if (status === 'signed-in' && wanted()) void loadAiAnswers();
  useSession.subscribe((s) => {
    if (s.status === 'signed-in' && status !== 'signed-in' && wanted()) void loadAiAnswers();
    if (s.status !== 'signed-in' && status === 'signed-in') useAiAnswers.setState({ answers: null });
    status = s.status;
  });
}
