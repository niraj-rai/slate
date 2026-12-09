import type { BoardData, BoardMeta, LibraryItem, Prefs, Profile, Theme } from '../types';
import { IndexedDbBoards, StorageQuotaError } from './indexedDb';

export { StorageQuotaError };

/**
 * Persistence boundary. Everything the app stores goes through this interface,
 * so a server-backed adapter can replace LocalStorageAdapter later without touching the UI.
 */
export interface StorageAdapter {
  listBoards(): Promise<BoardMeta[]>;
  loadBoard(id: string): Promise<BoardData | null>;
  saveBoard(meta: BoardMeta, data: BoardData): Promise<void>;
  deleteBoard(id: string): Promise<void>;
  loadLibrary(): Promise<LibraryItem[]>;
  saveLibrary(items: LibraryItem[]): Promise<void>;
  loadPrefs(): Promise<Partial<Prefs> | null>;
  savePrefs(prefs: Prefs): Promise<void>;
  loadThemes(): Promise<Theme[]>;
  saveThemes(themes: Theme[]): Promise<void>;
  loadProfile(): Promise<Profile | null>;
  saveProfile(profile: Profile | null): Promise<void>;
}

// kept from before the rename to Slate: changing it would hide every saved board and setting
// (the other `slate:` keys and the board file type stay for the same reason)
const PREFIX = 'slate';
const K = {
  index: `${PREFIX}:boards`,
  board: (id: string) => `${PREFIX}:board:${id}`,
  library: `${PREFIX}:library`,
  prefs: `${PREFIX}:prefs`,
  themes: `${PREFIX}:themes`,
  profile: `${PREFIX}:profile`,
};


function readJSON<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function writeJSON(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (e) {
    if (e instanceof DOMException && (e.name === 'QuotaExceededError' || e.code === 22)) {
      throw new StorageQuotaError('Browser storage is full. Remove large images or delete unused boards.');
    }
    throw e;
  }
}

export class LocalStorageAdapter implements StorageAdapter {
  async listBoards() {
    return (readJSON<BoardMeta[]>(K.index) ?? []).sort((a, b) => b.updatedAt - a.updatedAt);
  }
  async loadBoard(id: string) {
    return readJSON<BoardData>(K.board(id));
  }
  async saveBoard(meta: BoardMeta, data: BoardData) {
    writeJSON(K.board(meta.id), data);
    const index = readJSON<BoardMeta[]>(K.index) ?? [];
    const i = index.findIndex((b) => b.id === meta.id);
    if (i >= 0) index[i] = meta;
    else index.push(meta);
    writeJSON(K.index, index);
  }
  async deleteBoard(id: string) {
    localStorage.removeItem(K.board(id));
    writeJSON(K.index, (readJSON<BoardMeta[]>(K.index) ?? []).filter((b) => b.id !== id));
  }
  async loadLibrary() {
    return readJSON<LibraryItem[]>(K.library) ?? [];
  }
  async saveLibrary(items: LibraryItem[]) {
    writeJSON(K.library, items);
  }
  async loadPrefs() {
    return readJSON<Partial<Prefs>>(K.prefs);
  }
  async savePrefs(prefs: Prefs) {
    writeJSON(K.prefs, prefs);
  }
  async loadThemes() {
    return readJSON<Theme[]>(K.themes) ?? [];
  }
  async saveThemes(themes: Theme[]) {
    writeJSON(K.themes, themes);
  }
  async loadProfile() {
    return readJSON<Profile>(K.profile);
  }
  async saveProfile(profile: Profile | null) {
    if (profile) writeJSON(K.profile, profile);
    else localStorage.removeItem(K.profile);
  }
}

/**
 * Boards and the library in IndexedDB, everything else in localStorage (see indexedDb.ts).
 * Browsers without IndexedDB keep everything in localStorage, as before.
 */
export class BrowserStorageAdapter extends LocalStorageAdapter {
  private readonly idb: IndexedDbBoards;
  constructor(idb = new IndexedDbBoards()) {
    super();
    this.idb = idb;
  }
  override listBoards() {
    return this.idb.listBoards();
  }
  override loadBoard(id: string) {
    return this.idb.loadBoard(id);
  }
  override saveBoard(meta: BoardMeta, data: BoardData) {
    return this.idb.saveBoard(meta, data);
  }
  override deleteBoard(id: string) {
    return this.idb.deleteBoard(id);
  }
  override loadLibrary() {
    return this.idb.loadLibrary();
  }
  override saveLibrary(items: LibraryItem[]) {
    return this.idb.saveLibrary(items);
  }
}

export const storage: StorageAdapter = typeof indexedDB !== 'undefined' ? new BrowserStorageAdapter() : new LocalStorageAdapter();
