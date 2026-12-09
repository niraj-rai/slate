import { useStore } from '../store/store';
import { createBoard, flushSave, openBoard, setBoardCloudLink } from '../store/boards';
import { buildXDrawFile, safeName } from '../lib/export';
import { parseXDrawFile } from '../lib/insert';
import { CloudError, type CloudFile, type CloudProvider } from './types';
import { t } from '../i18n';

/** The cloud link of the open board, if any. */
export function currentCloudLink() {
  const s = useStore.getState();
  return s.boards.find((b) => b.id === s.boardId)?.cloud;
}

/**
 * Saves the open board to a provider. Updates the linked file when the board came from (or was
 * last saved to) the same provider, unless `asCopy` is set. Returns the saved file.
 */
export async function saveBoardToCloud(provider: CloudProvider, asCopy = false): Promise<CloudFile> {
  await flushSave();
  const s = useStore.getState();
  if (!s.boardId) throw new CloudError(t('cloud.noBoardOpen'));
  const boardId = s.boardId;
  const content = JSON.stringify(buildXDrawFile(s.boardName, s.elements, s.code));
  const link = currentCloudLink();
  const existingId = !asCopy && link?.provider === provider.id ? link.fileId : undefined;
  let file: CloudFile;
  try {
    file = await provider.save(`${safeName(s.boardName)}.xdraw`, content, existingId);
  } catch (e) {
    // the linked file was deleted or moved: save a new one instead
    if (existingId && e instanceof CloudError && e.status === 404) file = await provider.save(`${safeName(s.boardName)}.xdraw`, content);
    else throw e;
  }
  await setBoardCloudLink(boardId, { provider: provider.id, fileId: file.id, fileName: file.name, savedAt: Date.now() });
  return file;
}

/**
 * Opens a cloud file as a board. If a local board is already linked to that file, the user picks
 * between replacing it with the cloud version and just switching to the local board.
 */
export async function openBoardFromCloud(provider: CloudProvider, file: CloudFile, confirmReplace: (boardName: string) => boolean = (n) => confirm(t('cloud.confirmReplace', { name: n, provider: provider.label }))) {
  const data = parseXDrawFile(await provider.load(file.id));
  if (!data) throw new CloudError(t('cloud.invalidFile', { name: file.name }));
  const link = { provider: provider.id, fileId: file.id, fileName: file.name, savedAt: Date.now() };
  const linked = useStore.getState().boards.find((b) => b.cloud?.provider === provider.id && b.cloud.fileId === file.id);
  if (linked) {
    await openBoard(linked.id);
    if (!confirmReplace(linked.name)) return;
    const s = useStore.getState();
    s.record();
    s.set({ elements: data.elements, code: data.code ?? s.code, ...(data.themeId ? { themeId: data.themeId } : {}), ...(data.canvas ? { canvas: data.canvas } : {}), ...(data.presentation ? { presentation: data.presentation } : {}) });
    await setBoardCloudLink(linked.id, link);
    return;
  }
  await createBoard(data.name || file.name.replace(/\.xdraw$/i, ''), data.elements, data.code ?? '', { themeId: data.themeId, canvas: data.canvas, presentation: data.presentation });
  const id = useStore.getState().boardId;
  if (id) await setBoardCloudLink(id, link);
}
