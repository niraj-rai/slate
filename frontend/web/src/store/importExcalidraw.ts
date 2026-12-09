import { useStore } from './store';
import { createBoard } from './boards';
import { convertExcalidraw, importedCanvas, loadExcalidrawLink, parseExcalidrawLink, type ExcalidrawScene } from '../lib/excalidraw';
import { getCommonBounds } from '../lib/geometry';
import { fitBounds } from '../lib/viewport';
import { t } from '../i18n';

/** Opens an Excalidraw scene as a new board (Excalidraw-style theme) and zooms to fit it. */
export async function openExcalidrawScene(scene: ExcalidrawScene, fallbackName = t('canvas.importedFromExcalidraw')) {
  const elements = convertExcalidraw(scene);
  if (!elements.length) throw new Error(t('canvas.excalidrawEmpty'));
  await createBoard(scene.name?.trim() || fallbackName, elements, '', { themeId: 'default', canvas: importedCanvas(scene) });
  const b = getCommonBounds(elements);
  if (b) useStore.getState().setViewport(fitBounds(b, window.innerWidth, window.innerHeight, 90, 1));
  const missing = scene.elements.filter((e) => e.type === 'image' && !e.isDeleted && !scene.files[e.fileId]?.dataURL).length;
  const count = elements.length;
  useStore
    .getState()
    .toast(missing ? t('canvas.importedExcalidrawMissing', { count, missing: t('canvas.imagesUnavailable', { count: missing }) }) : t('canvas.importedExcalidraw', { count }));
}

/** Imports an excalidraw.com room or share link into a new board. Returns false if it isn't one. */
export async function importExcalidrawLink(text: string): Promise<boolean> {
  const link = parseExcalidrawLink(text);
  if (!link) return false;
  await openExcalidrawScene(await loadExcalidrawLink(link), link.kind === 'room' ? t('canvas.excalidrawRoom') : t('canvas.excalidrawDrawing'));
  return true;
}
