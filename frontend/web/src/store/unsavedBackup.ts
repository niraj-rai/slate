import type { BoardData, BoardMeta } from '../types';

/**
 * The open board's last changes, kept in localStorage when the page closes before they were saved.
 * Boards live in IndexedDB, and a write started as the page goes away may not finish; localStorage
 * is written at once. The next start puts the changes back (`restoreUnsaved` in boards.ts).
 */
const KEY = 'slate:unsaved';

export interface Unsaved {
  meta: BoardMeta;
  data: BoardData;
}

export function keepUnsaved(unsaved: Unsaved) {
  try {
    localStorage.setItem(KEY, JSON.stringify(unsaved));
  } catch {
    // too big for localStorage, or no storage at all: the IndexedDB save is all there is
  }
}

/** The kept changes, removed as they're read, or null. */
export function takeUnsaved(): Unsaved | null {
  try {
    const raw = localStorage.getItem(KEY);
    localStorage.removeItem(KEY);
    const u = raw ? (JSON.parse(raw) as Unsaved) : null;
    return u?.meta?.id && u.data ? u : null;
  } catch {
    return null;
  }
}

/** True when the kept copy should replace what's stored: there's none, or it's older. */
export const isNewer = (unsaved: Unsaved, stored: BoardMeta | undefined) => !stored || unsaved.meta.updatedAt > stored.updatedAt;
