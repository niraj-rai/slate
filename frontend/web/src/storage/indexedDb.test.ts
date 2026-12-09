import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it } from 'vitest';
import type { BoardData, BoardMeta, LibraryItem } from '../types';
import { IndexedDbBoards, LEGACY, migrateFromLocalStorage, openDatabase } from './indexedDb';

const meta = (id: string, updatedAt: number): BoardMeta => ({ id, name: `Board ${id}`, createdAt: 1, updatedAt, elementCount: 1 });
const data = (id: string, marker = 'x'): BoardData => ({ id, elements: [], viewport: { x: 0, y: 0, zoom: 1 }, code: marker }) as unknown as BoardData;
const item = (id: string) => ({ id, name: id, elements: [] }) as unknown as LibraryItem;

function legacy(boards: [BoardMeta, BoardData][], library?: LibraryItem[]) {
  localStorage.setItem(LEGACY.index, JSON.stringify(boards.map(([m]) => m)));
  for (const [m, d] of boards) localStorage.setItem(LEGACY.board(m.id), JSON.stringify(d));
  if (library) localStorage.setItem(LEGACY.library, JSON.stringify(library));
}

let factory: IDBFactory;
beforeEach(() => {
  localStorage.clear();
  factory = new IDBFactory();
});

describe('IndexedDbBoards', () => {
  it('saves, lists newest first, loads and deletes boards', async () => {
    const s = new IndexedDbBoards(factory, localStorage);
    await s.saveBoard(meta('a', 10), data('a'));
    await s.saveBoard(meta('b', 20), data('b'));
    expect((await s.listBoards()).map((m) => m.id)).toEqual(['b', 'a']);
    expect((await s.loadBoard('a'))?.code).toBe('x');
    await s.deleteBoard('a');
    expect(await s.loadBoard('a')).toBeNull();
    expect((await s.listBoards()).map((m) => m.id)).toEqual(['b']);
  });

  it('keeps the library', async () => {
    const s = new IndexedDbBoards(factory, localStorage);
    expect(await s.loadLibrary()).toEqual([]);
    await s.saveLibrary([item('one')]);
    expect((await s.loadLibrary()).map((i) => i.id)).toEqual(['one']);
  });

  it('moves boards and the library out of localStorage on first use', async () => {
    legacy([[meta('a', 10), data('a', 'old board')]], [item('lib')]);
    const s = new IndexedDbBoards(factory, localStorage);
    expect((await s.listBoards()).map((m) => m.id)).toEqual(['a']);
    expect((await s.loadBoard('a'))?.code).toBe('old board');
    expect((await s.loadLibrary()).map((i) => i.id)).toEqual(['lib']);
    expect(localStorage.getItem(LEGACY.index)).toBeNull();
    expect(localStorage.getItem(LEGACY.board('a'))).toBeNull();
    expect(localStorage.getItem(LEGACY.library)).toBeNull();
  });

  it('leaves localStorage alone when moving fails, so nothing is lost', async () => {
    legacy([[meta('a', 10), data('a')]]);
    const broken = { open: () => { throw new Error('no IndexedDB'); } } as unknown as IDBFactory;
    await expect(new IndexedDbBoards(broken, localStorage).listBoards()).rejects.toThrow();
    expect(localStorage.getItem(LEGACY.board('a'))).not.toBeNull();
  });
});

describe('migrateFromLocalStorage', () => {
  it('does nothing when there is nothing to move', async () => {
    const db = await openDatabase(factory);
    expect(await migrateFromLocalStorage(db, localStorage)).toBe(0);
  });

  it('takes a newer copy from an older tab but never overwrites newer work', async () => {
    const db = await openDatabase(factory);
    const s = new IndexedDbBoards(factory, localStorage);
    await s.saveBoard(meta('a', 50), data('a', 'idb a'));
    await s.saveBoard(meta('b', 50), data('b', 'idb b'));

    // an older version of the app, still open in another tab, saved these to localStorage
    legacy([
      [meta('a', 40), data('a', 'stale a')],
      [meta('b', 60), data('b', 'newer b')],
    ]);
    expect(await migrateFromLocalStorage(db, localStorage)).toBe(2);

    expect((await s.loadBoard('a'))?.code).toBe('idb a');
    expect((await s.loadBoard('b'))?.code).toBe('newer b');
    expect(localStorage.getItem(LEGACY.board('b'))).toBeNull();
  });

  it('merges library items without duplicating them', async () => {
    const db = await openDatabase(factory);
    const s = new IndexedDbBoards(factory, localStorage);
    await s.saveLibrary([item('one')]);
    legacy([], [item('one'), item('two')]);
    await migrateFromLocalStorage(db, localStorage);
    expect((await s.loadLibrary()).map((i) => i.id)).toEqual(['one', 'two']);
  });
});
