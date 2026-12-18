import type { XDrawFile } from '../types';

/**
 * The neutral name a board file may carry instead of this product's own. Plugins for note apps
 * (plugins/obsidian, plugins/notion) write it, so their files open in every edition of the app,
 * whatever each edition calls its own files.
 */
export const NEUTRAL_BOARD_TYPE = 'canvas-board';

/** Whether parsed JSON is a board file: this app's own, or one with the neutral name. */
export function isBoardFile(data: unknown): data is XDrawFile {
  const d = data as { type?: unknown; elements?: unknown } | null;
  return !!d && (d.type === 'slate' || d.type === NEUTRAL_BOARD_TYPE) && Array.isArray(d.elements);
}

/** The file under the neutral name, for files that may be opened in another edition. */
export function neutralFile(file: XDrawFile): XDrawFile {
  return { ...file, type: NEUTRAL_BOARD_TYPE as XDrawFile['type'] };
}
