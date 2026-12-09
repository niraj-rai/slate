import { useStore } from './store';
import { createBoard, openBoard } from './boards';
import { convertEraserCode, extractEraserSources, type EraserKind } from '../lib/eraser';
import { generateFromCode } from '../dsl/generate';
import { getCommonBounds } from '../lib/geometry';
import { fitBounds } from '../lib/viewport';
import { t } from '../i18n';
import { activeTheme } from '../themes/apply';

/**
 * Converts Eraser diagram-as-code (or Markdown with Eraser code blocks) into our diagram language
 * and opens each diagram as a new board, with the converted code in the code panel.
 */
export async function importEraserCode(text: string, name = t('canvas.eraserDiagram'), kind?: EraserKind) {
  const sources = extractEraserSources(text);
  if (!sources.length) throw new Error(t('canvas.eraserNoCode'));
  const ids: string[] = [];
  const dropped = new Set<string>();
  let count = 0;
  for (const [i, src] of sources.entries()) {
    const conv = convertEraserCode(src.code, kind ?? src.kind);
    const res = await generateFromCode(conv.code, useStore.getState().style.roughness > 0, activeTheme());
    if (!res.elements.length) {
      const why = res.errors.map((e) => (e.line ? t('canvas.lineError', { line: e.line, message: e.message }) : e.message)).join('\n');
      throw new Error(why || t('canvas.eraserNothing'));
    }
    conv.dropped.forEach((d) => dropped.add(d));
    const title = conv.title || (sources.length > 1 ? `${name} ${i + 1}` : name);
    await createBoard(title, res.elements, conv.code);
    ids.push(useStore.getState().boardId!);
    count += res.elements.length;
  }
  if (ids.length > 1) await openBoard(ids[0]);
  const b = getCommonBounds(useStore.getState().elements);
  if (b) useStore.getState().setViewport(fitBounds(b, window.innerWidth, window.innerHeight, 90, 1));
  const message = ids.length > 1 ? t('canvas.importedEraserBoards', { count, diagrams: ids.length }) : t('canvas.importedEraser', { count });
  useStore.getState().toast(dropped.size ? t('canvas.notCarriedOver', { message, list: [...dropped].join(', ') }) : message);
}
