import { create } from 'zustand';
import type { XElement } from '../types';
import { useStore } from '../store/store';
import { toCode, type Conversion, type SkipReason } from '../dsl/toCode';
import { redrawFromCode } from '../dsl/redraw';
import { generateFromCode } from '../dsl/generate';
import { isMermaid } from '../dsl/mermaid-detect';
import type { ParseError } from '../dsl/parser';
import { partSet } from '../parts/sets';
import { activeTheme } from '../themes/apply';
import { loadIcons } from '../icons/registry';
import { isLinear } from './element';
import { t, type TKey } from '../i18n';

/**
 * "Convert to code": the selection, or the whole board when nothing is selected, written as diagram
 * code and opened in the code panel. From there the person redraws the drawing from the code (in
 * its place, as one undo step) or copies the code and leaves the board as it is.
 */

export type CodeFormat = 'canvas' | 'mermaid';

interface ConversionState {
  /** The conversion the code panel shows, until the drawing is replaced or the panel lets it go. */
  conv: Conversion | null;
  /** The board it was made on: another board drops it. */
  boardId: string | null;
}

export const useConversion = create<ConversionState>(() => ({ conv: null, boardId: null }));

export const clearConversion = () => useConversion.setState({ conv: null, boardId: null });

/** Wireframe and device parts are mockups, which have no place in diagram code. */
const MOCKUP_PARTS = new Set([...partSet('wireframe').items, ...partSet('mobile').items].map((i) => i.id));
export const isMockup = (e: XElement) => typeof e.meta?.part === 'string' && MOCKUP_PARTS.has(e.meta.part);

/**
 * What a conversion reads: the selection with what is in its frames and the connectors between
 * its shapes, or the whole board with nothing selected.
 */
export function convertScope(s: Pick<ReturnType<typeof useStore.getState>, 'elements' | 'selectedIds'>): XElement[] {
  if (!s.selectedIds.length) return s.elements;
  const ids = new Set(s.selectedIds);
  const frames = s.elements.filter((e) => e.type === 'frame' && ids.has(e.id));
  for (const e of s.elements) {
    // a joined connector comes in by its ends (below), not by where it runs
    if (isLinear(e) && (e.startBinding || e.endBinding)) continue;
    const cx = e.x + e.width / 2;
    const cy = e.y + e.height / 2;
    if (frames.some((f) => f.id !== e.id && cx >= f.x && cx <= f.x + f.width && cy >= f.y && cy <= f.y + f.height)) ids.add(e.id);
  }
  for (const e of s.elements) if (isLinear(e) && e.startBinding && e.endBinding && ids.has(e.startBinding.elementId) && ids.has(e.endBinding.elementId)) ids.add(e.id);
  return s.elements.filter((e) => ids.has(e.id));
}

/** Converts the selection (or the board) and opens the code panel on the code. False when there was nothing to convert. */
export function convertToCode(): boolean {
  const s = useStore.getState();
  const conv = toCode(convertScope(s), { isMockup, theme: activeTheme() });
  if (!conv.nodes) {
    s.toast(t('convert.nothing'));
    return false;
  }
  useConversion.setState({ conv, boardId: s.boardId });
  // redrawing needs the icons: they load while the person reads the code
  void loadIcons();
  s.set({ panel: 'code' });
  return true;
}

const SKIP_KEYS: Record<SkipReason, TKey> = {
  text: 'convert.skipText',
  freehand: 'convert.skipFreehand',
  image: 'convert.skipImage',
  mockup: 'convert.skipMockup',
  loose: 'convert.skipLoose',
  other: 'convert.skipOther',
};

/** What the conversion left out, as a line to show; null when it left out nothing. */
export function leftOutText(conv: Conversion): string | null {
  const items = (Object.keys(SKIP_KEYS) as SkipReason[]).filter((r) => conv.skipped[r]).map((r) => t('convert.skipCount', { name: t(SKIP_KEYS[r]), count: conv.skipped[r]! }));
  return items.length ? t('convert.leftOut', { items: items.join(', ') }) : null;
}

/**
 * Code in the other language: drawn, then written again. Edits made to the code are kept; the
 * conversion's own code is used while it is unchanged.
 */
export async function recode(text: string, to: CodeFormat, conv: Conversion): Promise<string> {
  if (text === conv.code || text === conv.mermaid) return to === 'mermaid' ? conv.mermaid : conv.code;
  if (isMermaid(text) === (to === 'mermaid')) return text;
  const res = await generateFromCode(text, false, activeTheme());
  if (!res.elements.length) return text;
  const again = toCode(res.elements, { theme: activeTheme() });
  return to === 'mermaid' ? again.mermaid : again.code;
}

/**
 * Replaces the drawing the conversion came from with the diagram `code` draws, in its place, as one
 * undo step, selected. Returns the diagram drawn, or why nothing was.
 */
export async function replaceDrawing(code: string, sketch: boolean): Promise<{ diagram?: string; errors: ParseError[] }> {
  const conv = useConversion.getState().conv;
  if (!conv) return { errors: [] };
  const s = useStore.getState();
  const res = await redrawFromCode(s.elements, code, conv, sketch, activeTheme());
  if (!('placed' in res)) return { errors: res.errors.length ? res.errors : [{ line: 0, message: t('code.nothingToDraw') }] };
  const now = useStore.getState();
  now.record();
  now.set({ elements: res.elements, selectedIds: res.placed.map((e) => e.id), tool: 'selection' });
  clearConversion();
  return { diagram: res.diagram, errors: res.errors };
}
