import { useStore } from '../store/store';
import { generateFromCode } from './generate';
import type { ParseError } from './parser';
import { getCommonBounds } from '../lib/geometry';
import { viewportCenterWorld } from '../lib/insert';
import { zoomToFit } from '../lib/viewport';
import type { XElement } from '../types';
import { t } from '../i18n';
import { activeTheme } from '../themes/apply';
import { diagramElements, LEGACY, newDiagramId, tagDiagram } from './diagrams';

export interface ApplyResult {
  errors: ParseError[];
  note?: string;
  inserted: number;
  /** The diagram drawn (dsl/diagrams.ts), when something was. */
  diagram?: string;
}

/**
 * Generates elements from diagram code (our language or Mermaid) and puts them on the board as a
 * diagram that remembers its code (dsl/diagrams.ts).
 *  - replace: redraws diagram `target` (an older board's diagram too), keeping its position; with
 *    no target, or one that's no longer on the board, it draws a new diagram at the viewport centre
 *  - insert:  adds a new diagram at the viewport centre, selected, that applying other code won't touch
 */
export async function applyCode(code: string, sketch: boolean, mode: 'replace' | 'insert', target?: string | null): Promise<ApplyResult> {
  const res = await generateFromCode(code, sketch, activeTheme());
  if (!res.elements.length) return { errors: res.errors.length ? res.errors : [{ line: 0, message: t('code.nothingToDraw') }], inserted: 0 };
  const s = useStore.getState();
  const into = mode === 'replace' ? target : null;
  const redrawn = !!into && diagramElements(s.elements, into).length > 0;
  const { elements, placed, diagram } = placeGenerated(s.elements, res.elements, code, into);
  s.record();
  s.set({ elements, selectedIds: mode === 'insert' ? placed.map((e) => e.id) : [], tool: 'selection' });
  if (!redrawn) zoomToFit(placed);
  return { errors: res.errors, note: res.note, inserted: placed.length, diagram };
}

/**
 * Puts generated elements on the board as diagram `target` (dsl/diagrams.ts), in place of what it
 * was and where it was; with no target, or one no longer on the board, as a new diagram at the
 * viewport centre. Frames go to the back, the rest on top. Changes nothing in the store.
 */
export function placeGenerated(
  elements: XElement[],
  generated: XElement[],
  code: string,
  target?: string | null,
): { elements: XElement[]; placed: XElement[]; diagram: string } {
  const old = target ? diagramElements(elements, target) : [];
  const nb = getCommonBounds(generated)!;
  let anchor: [number, number];
  if (old.length) {
    const ob = getCommonBounds(old)!;
    anchor = [ob.minX, ob.minY];
  } else {
    const [cx, cy] = viewportCenterWorld();
    anchor = [cx - (nb.maxX - nb.minX) / 2, cy - (nb.maxY - nb.minY) / 2];
  }
  const dx = anchor[0] - nb.minX;
  const dy = anchor[1] - nb.minY;
  // a redrawn diagram keeps its id; an older board's one gets an id of its own now
  const diagram = old.length && target !== LEGACY ? target! : newDiagramId();
  const placed: XElement[] = tagDiagram(
    generated.map((e) => ({ ...e, x: e.x + dx, y: e.y + dy })),
    diagram,
    code,
  );
  const gone = new Set(old.map((e) => e.id));
  const keep = elements.filter((e) => !gone.has(e.id));
  const frames = placed.filter((e) => e.type === 'frame');
  const rest = placed.filter((e) => e.type !== 'frame');
  return { elements: [...frames, ...keep, ...rest], placed, diagram };
}
