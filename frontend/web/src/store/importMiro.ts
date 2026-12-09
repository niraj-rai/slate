import { useStore } from './store';
import { createBoard } from './boards';
import { convertMiro, fetchMiroBoard } from '../lib/miro';
import { getCommonBounds } from '../lib/geometry';
import { fitBounds } from '../lib/viewport';
import { t } from '../i18n';

/** Reads a Miro board through the REST API with the user's token and opens it as a new board. */
export async function importMiroBoard(boardId: string, token: string, progress?: (msg: string) => void) {
  const board = await fetchMiroBoard(boardId, token, progress);
  const { elements, placeholders, skippedConnectors } = convertMiro(board);
  if (!elements.length) throw new Error(t('canvas.miroEmpty'));
  await createBoard(board.name, elements, '', { themeId: 'miro' });
  const b = getCommonBounds(elements);
  if (b) useStore.getState().setViewport(fitBounds(b, window.innerWidth, window.innerHeight, 90, 1));
  const notes = Object.entries(placeholders).map(([type, n]) => t('canvas.miroPlaceholders', { count: n, type }));
  if (skippedConnectors) notes.push(t('canvas.miroSkippedLines', { count: skippedConnectors }));
  useStore
    .getState()
    .toast(notes.length ? t('canvas.importedMiroApprox', { count: elements.length, notes: notes.join(', ') }) : t('canvas.importedMiro', { count: elements.length }));
}
