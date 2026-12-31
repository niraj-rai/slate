import type { XElement } from '../types';
import { useStore } from '../store/store';
import { pickFile } from './export';
import { insertImageFile, parseXDrawFile } from './insert';
import { parseExcalidrawJSON } from './excalidraw';
import { readDrawioFile } from './drawio';
import { openExcalidrawScene } from '../store/importExcalidraw';
import { openDrawioDiagram } from '../store/importDrawio';
import { createBoard } from '../store/boards';
import { readImageSource } from './sourceImage';
import { t } from '../i18n';

/**
 * Board actions shared by the main menu, the keyboard shortcuts and the command palette,
 * so each one is written once.
 */

/** Converts every element on the board to the sketchy or clean look (undoable). */
export function restyleBoard(sketch: boolean) {
  const s = useStore.getState();
  s.setStyle({ roughness: sketch ? 0.5 : 0, fontFamily: sketch ? 'hand' : 'sans' });
  if (!s.elements.length) return;
  s.record();
  s.updateElements(
    s.elements.map((e) => e.id),
    (e) => ({ roughness: sketch ? e.roughness || 0.5 : 0, fontFamily: e.fontFamily === 'mono' ? 'mono' : sketch ? 'hand' : 'sans' }),
  );
  s.toast(sketch ? t('menu.switchedSketch') : t('menu.switchedClean'));
}

/** Opens a .xdraw, .excalidraw or .drawio file as a new board. */
export async function openFile() {
  const f = await pickFile('.xdraw,.excalidraw,.drawio,.dio,.xml,.json,application/json,.png,.svg');
  if (!f) return;
  const text = await f.text();
  const name = f.name.replace(/\.\w+$/, '');
  const fail = (err: Error) => useStore.getState().toast(err.message, 'error');
  // a PNG or SVG exported with its board inside (lib/sourceImage.ts)
  const data = parseXDrawFile(text) ?? (await readImageSource(f));
  if (data) return createBoard(data.name || name, data.elements, data.code ?? '', { themeId: data.themeId, canvas: data.canvas, presentation: data.presentation });
  const excalidraw = parseExcalidrawJSON(text);
  if (excalidraw) return openExcalidrawScene(excalidraw, name).catch(fail);
  const drawio = await readDrawioFile(f);
  if (drawio) return openDrawioDiagram(drawio, name).catch(fail);
  useStore.getState().toast(t('menu.invalidFile'), 'error');
}

/** Asks for an image file and places it in the middle of the view. */
export async function insertImage() {
  const f = await pickFile('image/*');
  if (f) insertImageFile(f);
}

/** Empties the board after a confirmation (undoable). */
export function clearCanvas() {
  const s = useStore.getState();
  if (!s.elements.length || !confirm(t('menu.clearConfirm'))) return;
  s.record();
  s.set({ elements: [], selectedIds: [] });
}

export const CLIP_MIME = 'slate/elements';
/** The clipboard format before the rename to Slate, still accepted when pasting. */
export const LEGACY_CLIP_MIME = 'slate/elements';
/** Last copied elements, for pasting when the system clipboard can't be read. */
export const clipboard: { elements: XElement[] } = { elements: [] };

/**
 * Puts text on the system clipboard. Where the browser refuses the clipboard API (no permission, a
 * page not served over HTTPS), the text is copied from a hidden field instead, which needs neither.
 * False when both fail.
 */
async function writeClipboard(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const focused = document.activeElement as HTMLElement | null;
    const field = document.createElement('textarea');
    field.value = text;
    field.readOnly = true; // no on-screen keyboard
    field.setAttribute('aria-hidden', 'true');
    field.style.cssText = 'position:fixed;top:0;left:0;opacity:0;pointer-events:none';
    document.body.append(field);
    field.focus({ preventScroll: true });
    field.select();
    try {
      return document.execCommand('copy');
    } catch {
      return false;
    } finally {
      field.remove();
      focused?.focus({ preventScroll: true });
    }
  }
}

/** The selected elements and their clipboard text; null with nothing selected. */
function takeSelection() {
  const s = useStore.getState();
  const sel = s.elements.filter((e) => s.selectedIds.includes(e.id));
  if (!sel.length) return null;
  clipboard.elements = sel;
  return { ids: sel.map((e) => e.id), text: JSON.stringify({ type: CLIP_MIME, elements: sel }) };
}

/** Copy and Cut from the menus and the palette. When the browser refuses, it says so, and a cut removes nothing. */
export async function copySelection(cut = false) {
  const taken = takeSelection();
  if (!taken) return;
  const s = useStore.getState();
  if (!(await writeClipboard(taken.text))) return s.toast(t('dialogs.clipboardUnavailable'), 'error');
  if (cut) s.deleteElements(taken.ids);
}

/**
 * ⌘C and ⌘X: fills the browser's own copy or cut event, which needs no permission and is done before
 * a paste pressed straight after.
 */
export function copyToEvent(e: ClipboardEvent) {
  const taken = e.clipboardData && takeSelection();
  if (!taken) return;
  e.clipboardData!.setData('text/plain', taken.text);
  e.preventDefault();
  if (e.type === 'cut') useStore.getState().deleteElements(taken.ids);
}

/** Deletes the selected elements that are not locked. */
export function deleteSelection() {
  const s = useStore.getState();
  s.deleteElements(s.selectedIds.filter((id) => !s.elements.find((x) => x.id === id)?.locked));
}

/** Opens find on canvas, or, when it is already open, puts the cursor back in its box. */
export function openFind() {
  const s = useStore.getState();
  if (!s.findOpen) return s.set({ findOpen: true, paletteOpen: false });
  const input = document.querySelector<HTMLInputElement>('.find-bar input');
  input?.focus();
  input?.select();
}
