import type { BoardData, BoardMeta, LibraryItem } from '../types';

/**
 * Boards and the element library in IndexedDB (docs/platform-plan.md §3, phase 0).
 *
 * localStorage holds about 5 MB per site and blocks the page while it writes, so a board with
 * a few screenshots could fill it. IndexedDB holds far more and writes in the background. The
 * small things (preferences, themes, the profile) stay in localStorage: they are read before
 * the first render and never grow.
 *
 * Boards saved by earlier versions are moved over on start-up — and again on every start-up,
 * so a board saved by an older version still open in another tab is moved over too rather
 * than left behind. A board is removed from localStorage only after IndexedDB has stored it.
 */

const DB_NAME = 'slate';
const DB_VERSION = 1;
const BOARDS = 'boards'; // { meta, data }, keyed by meta.id
const KV = 'kv'; // single values: the library

/** localStorage keys used before IndexedDB (kept from the Slate days). */
export const LEGACY = {
  index: 'slate:boards',
  board: (id: string) => `slate:board:${id}`,
  library: 'slate:library',
};

interface BoardRecord {
  id: string;
  meta: BoardMeta;
  data: BoardData;
}

export class StorageQuotaError extends Error {}

const quotaError = () => new StorageQuotaError('Browser storage is full. Remove large images or delete unused boards.');
const isQuota = (e: unknown) => e instanceof DOMException && (e.name === 'QuotaExceededError' || e.code === 22);

function request<T>(r: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}

function done(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onabort = tx.onerror = () => reject(isQuota(tx.error) ? quotaError() : tx.error);
  });
}

export function openDatabase(factory: IDBFactory = indexedDB): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const r = factory.open(DB_NAME, DB_VERSION);
    r.onupgradeneeded = () => {
      const db = r.result;
      if (!db.objectStoreNames.contains(BOARDS)) db.createObjectStore(BOARDS, { keyPath: 'id' });
      if (!db.objectStoreNames.contains(KV)) db.createObjectStore(KV);
    };
    r.onsuccess = () => {
      // another tab upgrading to a newer version closes this connection rather than blocking it
      r.result.onversionchange = () => r.result.close();
      resolve(r.result);
    };
    r.onerror = () => reject(r.error);
    r.onblocked = () => reject(new Error('IndexedDB is blocked by another tab'));
  });
}

function readLegacy<T>(ls: Storage, key: string): T | null {
  try {
    const raw = ls.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

/**
 * Moves boards and the library from localStorage into IndexedDB. A board already in IndexedDB
 * is replaced only by a newer copy. Returns how many boards were moved.
 */
export async function migrateFromLocalStorage(db: IDBDatabase, ls: Storage = localStorage): Promise<number> {
  const index = readLegacy<BoardMeta[]>(ls, LEGACY.index);
  const library = readLegacy<LibraryItem[]>(ls, LEGACY.library);
  const orphanKeys = Object.keys(ls).filter((k) => k.startsWith('slate:board:'));
  if (!index && !library && !orphanKeys.length) return 0;

  const moved: string[] = [];
  const tx = db.transaction([BOARDS, KV], 'readwrite');
  const boards = tx.objectStore(BOARDS);
  for (const meta of index ?? []) {
    const data = readLegacy<BoardData>(ls, LEGACY.board(meta.id));
    if (!data) continue;
    const existing = await request(boards.get(meta.id) as IDBRequest<BoardRecord | undefined>);
    if (!existing || existing.meta.updatedAt < meta.updatedAt) boards.put({ id: meta.id, meta, data } satisfies BoardRecord);
    moved.push(meta.id);
  }
  if (library) {
    const kv = tx.objectStore(KV);
    const existing = (await request(kv.get('library') as IDBRequest<LibraryItem[] | undefined>)) ?? [];
    const ids = new Set(existing.map((i) => i.id));
    kv.put([...existing, ...library.filter((i) => !ids.has(i.id))], 'library');
  }
  await done(tx);

  // stored safely: now the localStorage copies can go (boards without an index entry are left alone)
  for (const id of moved) ls.removeItem(LEGACY.board(id));
  ls.removeItem(LEGACY.index);
  ls.removeItem(LEGACY.library);
  return moved.length;
}

/** Boards and library in IndexedDB. Opens (and migrates) on first use. */
export class IndexedDbBoards {
  private ready: Promise<IDBDatabase> | null = null;
  private readonly factory: IDBFactory;
  private readonly ls: Storage;

  constructor(factory: IDBFactory = indexedDB, ls: Storage = localStorage) {
    this.factory = factory;
    this.ls = ls;
  }

  private db(): Promise<IDBDatabase> {
    this.ready ??= openDatabase(this.factory).then(async (db) => {
      try {
        await migrateFromLocalStorage(db, this.ls);
      } catch (e) {
        // the boards stay in localStorage and are moved on the next start; never lose them over this
        console.warn('Could not move boards to IndexedDB yet', e);
      }
      return db;
    });
    return this.ready;
  }

  async listBoards(): Promise<BoardMeta[]> {
    const db = await this.db();
    const all = await request(db.transaction(BOARDS).objectStore(BOARDS).getAll() as IDBRequest<BoardRecord[]>);
    return all.map((r) => r.meta).sort((a, b) => b.updatedAt - a.updatedAt);
  }

  async loadBoard(id: string): Promise<BoardData | null> {
    const db = await this.db();
    const r = await request(db.transaction(BOARDS).objectStore(BOARDS).get(id) as IDBRequest<BoardRecord | undefined>);
    return r?.data ?? null;
  }

  async saveBoard(meta: BoardMeta, data: BoardData): Promise<void> {
    const db = await this.db();
    const tx = db.transaction(BOARDS, 'readwrite');
    try {
      tx.objectStore(BOARDS).put({ id: meta.id, meta, data } satisfies BoardRecord);
    } catch (e) {
      throw isQuota(e) ? quotaError() : e;
    }
    await done(tx);
  }

  async deleteBoard(id: string): Promise<void> {
    const db = await this.db();
    const tx = db.transaction(BOARDS, 'readwrite');
    tx.objectStore(BOARDS).delete(id);
    await done(tx);
  }

  async loadLibrary(): Promise<LibraryItem[]> {
    const db = await this.db();
    return (await request(db.transaction(KV).objectStore(KV).get('library') as IDBRequest<LibraryItem[] | undefined>)) ?? [];
  }

  async saveLibrary(items: LibraryItem[]): Promise<void> {
    const db = await this.db();
    const tx = db.transaction(KV, 'readwrite');
    tx.objectStore(KV).put(items, 'library');
    await done(tx);
  }
}
