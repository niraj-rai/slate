import { create } from 'zustand';
import type { XDrawFile } from '../types';
import { isBoardFile, NEUTRAL_BOARD_TYPE } from './boardFile';

/**
 * The editor bridge: the full editor in an `<iframe>`, editing a board that belongs to the page
 * around it (a note app's plugin: plugins/obsidian), which keeps the board in its own files.
 *
 * The app opened with `?bridge=1` inside a frame waits for the page to send a board, opens it, and
 * sends it back as it's edited. Messages go both ways with `postMessage`, all tagged
 * `source: 'canvas-bridge'`:
 *
 *   app  → page  { type: 'ready' }                         listening; send the board
 *   page → app   { type: 'load', id, name?, app?, board?, code? }
 *   app  → page  { type: 'loaded', id }
 *   app  → page  { type: 'change', id, board, svg }         after edits, a moment after they stop
 *   app  → page  { type: 'done', id, board, svg }           the person pressed Done
 *
 * A snapshot embed (lib/embed.ts) opened with `&notify=1` also sends `{ type: 'rendered', svg }`
 * once it has drawn the board, so a plugin can keep the picture for when it's offline.
 *
 * `id` is the page's name for the board (a file's path, say): the app keeps one board per id and
 * overwrites it from the page on every load, since the page's copy is the one that counts. The app
 * answers only the window that sent the board, at that window's origin, and only about that board.
 * See docs/note-app-plugins.md.
 */
export const BRIDGE_PARAM = 'bridge';
export const BRIDGE_SOURCE = 'canvas-bridge';

export interface BridgeLoad {
  id: string;
  name?: string;
  /** The app the page belongs to (`Obsidian`), named in the banner. */
  app?: string;
  /** A board file; or only `code`, which the app draws. */
  board?: XDrawFile;
  code?: string;
}

export type BridgeOutgoing =
  | { source: typeof BRIDGE_SOURCE; type: 'ready' }
  | { source: typeof BRIDGE_SOURCE; type: 'loaded'; id: string }
  | { source: typeof BRIDGE_SOURCE; type: 'change' | 'done'; id: string; board: XDrawFile; svg: string };

/** Whether this page was opened as a bridge: asked for in the address, and inside a frame. */
export function bridgeRequested(loc: Pick<Location, 'search'> = location, win: { parent: unknown; self: unknown } = window): boolean {
  const v = new URLSearchParams(loc.search).get(BRIDGE_PARAM);
  return v !== null && v !== '0' && win.parent !== win.self;
}

const text = (v: unknown, max: number) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : undefined);

/** A `load` message from the page, checked; null for anything else. */
export function parseLoad(data: unknown): BridgeLoad | null {
  const d = data as Record<string, unknown> | null;
  if (!d || typeof d !== 'object' || d.source !== BRIDGE_SOURCE || d.type !== 'load') return null;
  const id = text(d.id, 500);
  if (!id) return null;
  const board = isBoardFile(d.board) ? d.board : undefined;
  const code = typeof d.code === 'string' ? d.code : undefined;
  return { id, name: text(d.name, 200), app: text(d.app, 40), board, code };
}

/** Where to answer the page: its origin, or anywhere when it has none to name (a `file:` page). */
export const replyOrigin = (origin: string) => (origin && origin !== 'null' ? origin : '*');

/** The board as the page keeps it: the neutral file type, which every edition of the app reads. */
export function bridgeFile(file: XDrawFile): XDrawFile {
  return { ...file, type: NEUTRAL_BOARD_TYPE as XDrawFile['type'] };
}

const MAP_KEY = 'canvas-bridge-boards';

/** Which local board holds each of the page's boards, by the page's id. */
export const bridgeBoards = {
  get(id: string, store: Pick<Storage, 'getItem'> = localStorage): string | undefined {
    try {
      return (JSON.parse(store.getItem(MAP_KEY) ?? '{}') as Record<string, string>)[id];
    } catch {
      return undefined;
    }
  },
  set(id: string, boardId: string, store: Pick<Storage, 'getItem' | 'setItem'> = localStorage) {
    let map: Record<string, string> = {};
    try {
      map = JSON.parse(store.getItem(MAP_KEY) ?? '{}');
    } catch {
      /* start again */
    }
    map[id] = boardId;
    try {
      store.setItem(MAP_KEY, JSON.stringify(map));
    } catch {
      /* storage full: the next load makes another board */
    }
  },
};

/** What the banner shows. */
export const useBridge = create<{ status: 'off' | 'waiting' | 'active' | 'done'; app?: string }>(() => ({ status: 'off' }));
