/**
 * The signed-in person's workspaces (the platform's `/platform/workspaces`): their own, which only
 * they see, and the organisation's shared ones their roles let them see. Which one the boards list
 * is showing is remembered on this device.
 */
import { create } from 'zustand';
import { authFetch } from './session';

export interface Workspace {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  /** The person's own workspace (shown as "Personal" in their language). */
  personal: boolean;
  /** Their role in this workspace, given there (workspace-scoped); null when it's only their organisation's. */
  role?: string | null;
  /** Everything they may do here: their organisation's roles and their role in this workspace. */
  permissions?: string[];
}

const CURRENT_KEY = 'slate:workspace';

interface WorkspaceState {
  list: Workspace[];
  /** The workspace the boards list shows and new cloud boards go to; null until the list is known. */
  current: string | null;
}

export const useWorkspaces = create<WorkspaceState>(() => ({ list: [], current: null }));

/** The workspace cloud boards go to now: the chosen one, else the person's own. */
export function currentWorkspace(): Workspace | null {
  const { list, current } = useWorkspaces.getState();
  return list.find((w) => w.id === current) ?? list.find((w) => w.personal) ?? null;
}

export function chooseWorkspace(id: string) {
  useWorkspaces.setState({ current: id });
  try {
    localStorage.setItem(CURRENT_KEY, id);
  } catch {
    /* private mode: it's remembered for this visit */
  }
}

/** Asks the server which workspaces the person has, keeping the chosen one if it's still among them. */
export async function loadWorkspaces(): Promise<Workspace[]> {
  const res = await authFetch('/platform/workspaces');
  if (!res.ok) throw new Error(`workspaces: ${res.status}`);
  const list: Workspace[] = await res.json();
  let saved: string | null = null;
  try {
    saved = localStorage.getItem(CURRENT_KEY);
  } catch {
    /* none */
  }
  const current = list.find((w) => w.id === (useWorkspaces.getState().current ?? saved))?.id ?? list.find((w) => w.personal)?.id ?? list[0]?.id ?? null;
  useWorkspaces.setState({ list, current });
  return list;
}

export async function createWorkspace(name: string): Promise<Workspace> {
  const res = await authFetch('/platform/workspaces', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name }) });
  if (!res.ok) throw new Error(`workspaces: ${res.status}`);
  const created: Workspace = await res.json();
  useWorkspaces.setState((s) => ({ list: [...s.list, created] }));
  return created;
}

/** Signing out: the next person on this device starts from their own workspace. */
export function forgetWorkspaces() {
  useWorkspaces.setState({ list: [], current: null });
  try {
    localStorage.removeItem(CURRENT_KEY);
  } catch {
    /* nothing to forget */
  }
}
