import { byNewest, isXDraw, parseTime, PkceProvider, type ProviderDeps } from './pkceProvider';
import type { CloudFile } from './types';

const API = 'https://api.dropboxapi.com/2';
const CONTENT = 'https://content.dropboxapi.com/2';

interface Entry {
  '.tag': 'file' | 'folder' | 'deleted';
  id: string;
  name: string;
  size?: number;
  server_modified?: string;
}

const toFile = (e: Entry): CloudFile => ({ id: e.id, name: e.name, size: e.size, modifiedAt: parseTime(e.server_modified) });

/** Dropbox-API-Arg must be ASCII: escape everything else as \uXXXX. */
export function dropboxArg(arg: unknown): string {
  return JSON.stringify(arg).replace(/[\u007f-￿]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);
}

/**
 * Dropbox with an "App folder" app: the app only sees Dropbox › Apps › <app name>. Paths are
 * relative to that folder. OAuth 2 code + PKCE with offline access gives a refresh token.
 */
export class DropboxProvider extends PkceProvider {
  readonly id = 'dropbox' as const;
  readonly label = 'Dropbox';
  // the folder is named after the app registered in the Dropbox App Console, which still says "Slate";
  // change this text only together with that registration
  readonly location = 'Dropbox › Apps › Slate';
  readonly envVar = 'VITE_DROPBOX_APP_KEY';
  protected readonly authEndpoint = 'https://www.dropbox.com/oauth2/authorize';
  protected readonly tokenEndpoint = 'https://api.dropboxapi.com/oauth2/token';

  constructor(deps: ProviderDeps = {}) {
    super(deps, 'dropbox');
  }

  protected authParams() {
    // scopes come from the app's Permissions tab (see README); offline access adds a refresh token
    return { token_access_type: 'offline' };
  }

  protected async fetchAccount() {
    const me = (await (await this.api(`${API}/users/get_current_account`, { method: 'POST' })).json()) as { email?: string; name?: { display_name?: string } };
    return me.email || me.name?.display_name || null;
  }

  private rpc(path: string, body: unknown) {
    return this.api(`${API}${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  }

  async list() {
    const files: CloudFile[] = [];
    let page = (await (await this.rpc('/files/list_folder', { path: '', limit: 2000 })).json()) as { entries: Entry[]; cursor: string; has_more: boolean };
    for (;;) {
      files.push(...page.entries.filter((e) => e['.tag'] === 'file' && isXDraw(e.name)).map(toFile));
      if (!page.has_more) break;
      page = await (await this.rpc('/files/list_folder/continue', { cursor: page.cursor })).json();
    }
    return files.sort(byNewest);
  }

  async load(fileId: string) {
    return (await this.api(`${CONTENT}/files/download`, { method: 'POST', headers: { 'Dropbox-API-Arg': dropboxArg({ path: fileId }) } })).text();
  }

  async save(name: string, content: string, existingId?: string) {
    const arg = existingId ? { path: existingId, mode: 'overwrite', mute: true } : { path: `/${name}`, mode: 'add', autorename: true, mute: true };
    const res = await this.api(`${CONTENT}/files/upload`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/octet-stream', 'Dropbox-API-Arg': dropboxArg(arg) },
      body: content,
    });
    return toFile({ '.tag': 'file', ...((await res.json()) as Omit<Entry, '.tag'>) });
  }

  async signOut() {
    // best effort: revoke the token with Dropbox, then forget it locally
    if (this.isSignedIn()) await this.api(`${API}/auth/token/revoke`, { method: 'POST' }).catch(() => {});
    await super.signOut();
  }
}
