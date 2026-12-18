import type { Point, XElement } from '../types';
import { useStore } from '../store/store';
import { createElement, duplicateElements, fitTextElement } from './element';
import { insertElementsAt, insertImageFile, viewportCenterWorld } from './insert';
import { convertExcalidraw, parseExcalidrawJSON, parseExcalidrawLink } from './excalidraw';
import { importExcalidrawLink } from '../store/importExcalidraw';
import { isDrawioXml, parseDrawioLink } from './drawio';
import { importDrawioLink, pasteDrawioXml } from '../store/importDrawio';
import { isMermaid } from '../dsl/mermaid-detect';
import { applyCode } from '../dsl/apply';
import { CLIP_MIME, LEGACY_CLIP_MIME, clipboard } from './boardActions';
import { isBoardFile } from './boardFile';
import { t } from '../i18n';

/**
 * Pasting, shared by ⌘V (the browser's paste event) and the Paste command (context menu, palette),
 * which reads the system clipboard itself.
 */

/** Elements copied from this app (or the internal clipboard when the text is empty), or from excalidraw.com. */
export function elementsFromText(text: string): XElement[] | null {
  let els: XElement[] | null = null;
  try {
    const data = JSON.parse(text);
    if (data?.type === CLIP_MIME || data?.type === LEGACY_CLIP_MIME || isBoardFile(data)) els = data.elements;
  } catch {
    if (!text && clipboard.elements.length) els = clipboard.elements;
  }
  const excalidraw = !els && parseExcalidrawJSON(text);
  if (excalidraw) els = convertExcalidraw(excalidraw);
  return els;
}

/** Pastes clipboard text: copied elements, an Excalidraw or draw.io link or file, Mermaid, or plain text. `at` is where (world coordinates). */
export async function pasteText(text: string, at: Point = viewportCenterWorld()) {
  const s = useStore.getState();
  const els = elementsFromText(text);
  if (els?.length) return insertElementsAt(duplicateElements(els, 0), at);
  if (parseExcalidrawLink(text)) {
    s.toast(t('canvas.importingExcalidraw'));
    return importExcalidrawLink(text).catch((err: Error) => s.toast(err.message, 'error'));
  }
  if (parseDrawioLink(text)) {
    s.toast(t('canvas.importingDrawio'));
    return importDrawioLink(text).catch((err: Error) => s.toast(err.message, 'error'));
  }
  if (isDrawioXml(text)) return pasteDrawioXml(text).catch((err: Error) => s.toast(err.message, 'error'));
  if (isMermaid(text)) {
    const res = await applyCode(text, s.style.roughness > 0, 'insert');
    if (res.errors.length) s.toast(res.errors[0].message, 'error');
    else s.toast(res.note ?? t('canvas.importedMermaid'));
    return;
  }
  if (text.trim()) {
    const [x, y] = at;
    const el = fitTextElement(createElement('text', { text, x, y, textAlign: 'left' }, s.style));
    s.addElements([{ ...el, x: x - el.width / 2, y: y - el.height / 2 }]);
    s.set({ tool: 'selection' });
  }
}

/**
 * The Paste command: reads the system clipboard (an image, or text) and pastes it at `at`.
 * When the browser won't let the page read the clipboard, what was last copied here is pasted instead.
 */
export async function pasteFromClipboard(at: Point = viewportCenterWorld()) {
  const s = useStore.getState();
  if (s.presenting !== null || s.viewOnly) return;
  const cb = typeof navigator !== 'undefined' ? navigator.clipboard : undefined;
  try {
    if (cb?.read) {
      const items = await cb.read();
      for (const item of items) {
        const type = item.types.find((x) => x.startsWith('image/'));
        if (type) return insertImageFile(new File([await item.getType(type)], 'pasted', { type }), at);
      }
    }
  } catch {
    /* no permission, or only text: fall through to readText */
  }
  let text: string | null = null;
  try {
    text = (await cb?.readText()) ?? null;
  } catch {
    text = null;
  }
  if (text) return pasteText(text, at);
  if (clipboard.elements.length) return insertElementsAt(duplicateElements(clipboard.elements, 0), at);
  s.toast(text === null ? t('canvas.pasteBlocked') : t('canvas.nothingToPaste'));
}
