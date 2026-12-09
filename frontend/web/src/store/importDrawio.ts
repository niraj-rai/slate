import { useStore } from './store';
import { createBoard, openBoard } from './boards';
import { convertDrawio, loadDrawioLink, parseDrawioLink } from '../lib/drawio';
import { getCommonBounds } from '../lib/geometry';
import { fitBounds } from '../lib/viewport';
import { insertElementsAt } from '../lib/insert';
import { t } from '../i18n';

const fit = () => {
  const b = getCommonBounds(useStore.getState().elements);
  if (b) useStore.getState().setViewport(fitBounds(b, window.innerWidth, window.innerHeight, 90, 1));
};

/** Opens every page of a draw.io diagram as its own board (draw.io-style theme), showing the first. */
export async function openDrawioDiagram(xml: string, name = t('canvas.drawioDiagram')) {
  const pages = await convertDrawio(xml);
  if (!pages.length) throw new Error(t('canvas.drawioEmpty'));
  const ids: string[] = [];
  for (const page of pages) {
    await createBoard(pages.length > 1 ? `${name} – ${page.name}` : name, page.elements, '', { themeId: 'drawio' });
    ids.push(useStore.getState().boardId!);
  }
  if (ids.length > 1) await openBoard(ids[0]);
  fit();
  const count = pages.reduce((n, p) => n + p.elements.length, 0);
  useStore.getState().toast(pages.length > 1 ? t('canvas.importedDrawioPages', { count, pages: pages.length }) : t('canvas.importedDrawio', { count }));
}

/** Pasted draw.io XML goes onto the current board (first page only). */
export async function pasteDrawioXml(xml: string) {
  const [page] = await convertDrawio(xml);
  if (page) insertElementsAt(page.elements);
}

/** Imports a diagrams.net link (#R… or #U…). Returns false if it isn't one. */
export async function importDrawioLink(text: string): Promise<boolean> {
  const link = parseDrawioLink(text);
  if (!link) return false;
  await openDrawioDiagram(await loadDrawioLink(link));
  return true;
}
