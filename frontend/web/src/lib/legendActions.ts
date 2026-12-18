import { useStore, type Store } from '../store/store';
import type { LegendData, XElement } from '../types';
import { createElement } from './element';
import { naturalLegendWidth } from '../render/legendLayout';
import { generateLegendItems, legendPatch, legendSources, newLegendData, sampleItems, usableLegend } from './legend';
import { getCommonBounds } from './geometry';
import { viewportCenterWorld } from './insert';
import { announce } from '../a11y/announce';
import { t } from '../i18n';

const GAP = 40;

/** The font most of the labelled elements use, so the legend reads like the diagram. */
function fontOf(els: XElement[]): XElement['fontFamily'] | null {
  const n = new Map<XElement['fontFamily'], number>();
  for (const e of els) if (e.text) n.set(e.fontFamily, (n.get(e.fontFamily) ?? 0) + 1);
  const best = [...n.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
  return best === 'mono' ? 'sans' : best ?? null;
}

/** What a legend is made from: the selected elements other than legends, or with none of those, the whole board. */
export function legendScope(s: Pick<Store, 'elements' | 'selectedIds'>): XElement[] {
  const sel = new Set(s.selectedIds);
  const picked = s.elements.filter((e) => sel.has(e.id) && e.type !== 'legend');
  return legendSources(picked.length ? picked : s.elements);
}

/** The one selected legend, unlocked, if that is the selection. */
export function selectedLegend(s: Pick<Store, 'elements' | 'selectedIds' | 'viewOnly'>): XElement | null {
  if (s.viewOnly || s.selectedIds.length !== 1) return null;
  const el = s.elements.find((e) => e.id === s.selectedIds[0]);
  return el?.type === 'legend' && !el.locked ? el : null;
}

/**
 * Places a new legend made from the diagram: beside what it describes (the selection, or every
 * shape on the board), or at `at` / the middle of the view. With nothing to make it from, it holds
 * an example of each kind of item to rename. One undo step; the legend is selected.
 */
export function placeLegend(at?: [number, number]): XElement {
  const s = useStore.getState();
  const scope = legendScope(s);
  const generated = generateLegendItems(scope);
  const data = newLegendData(generated.length ? generated : sampleItems(), generated.length ? { detail: 'compact' } : { detail: 'detailed' });
  const canvas = s.canvas?.background;
  const el = createElement('legend', { legend: data, backgroundColor: canvas && canvas !== 'transparent' ? canvas : '#ffffff', fontFamily: fontOf(scope) ?? (s.style.fontFamily === 'mono' ? 'sans' : s.style.fontFamily) });
  let x: number;
  let y: number;
  const b = !at && scope.length ? getCommonBounds(scope) : null;
  if (b) {
    x = b.maxX + GAP;
    y = b.minY;
  } else {
    const [cx, cy] = at ?? viewportCenterWorld();
    x = cx - el.width / 2;
    y = cy - el.height / 2;
  }
  while (s.elements.some((e) => e.type === 'legend' && Math.abs(e.x - x) < 1 && Math.abs(e.y - y) < 1)) [x, y] = [x + 24, y + 24];
  const placed = { ...el, x, y };
  s.addElements([placed]);
  s.set({ tool: s.toolLocked && s.tool === 'legend' ? 'legend' : 'selection' });
  announce(generated.length ? t('legend.generated', { n: generated.length }) : t('a11y.kindLegend'));
  return placed;
}

/** Changes a legend's data as one step of undo history (pass `record: false` while typing, after the first change). */
export function changeLegend(id: string, fn: (d: LegendData) => LegendData, record = true) {
  const s = useStore.getState();
  const el = s.elements.find((e) => e.id === id);
  if (!el || el.type !== 'legend' || el.locked) return;
  const prev = usableLegend(el.legend);
  const next = fn(prev);
  if (record) s.record();
  // a new arrangement gets the width it wants; otherwise the width stays and the height follows
  const refit = next.layout !== prev.layout || next.detail !== prev.detail || next.boxed !== prev.boxed;
  s.updateElements([id], { ...legendPatch(next), ...(refit ? { width: naturalLegendWidth({ ...el, legend: next }) } : {}) });
}

/**
 * Remakes a legend's items from the diagram: the other selected elements, or the whole board. Its
 * title and layout stay. Returns how many items it made (0 leaves the legend as it was).
 */
export function regenerateLegend(id: string): number {
  const s = useStore.getState();
  const scope = legendScope({ elements: s.elements, selectedIds: s.selectedIds.filter((x) => x !== id) });
  const items = generateLegendItems(scope);
  if (!items.length) {
    announce(t('legend.nothingToGenerate'));
    return 0;
  }
  changeLegend(id, (d) => ({ ...d, items }));
  announce(t('legend.generated', { n: items.length }));
  return items.length;
}

/** "Legend from diagram": remakes the selected legend's items, or places a new legend beside the selection. */
export function legendFromDiagram() {
  const s = useStore.getState();
  const legend = selectedLegend(s);
  if (legend) regenerateLegend(legend.id);
  else placeLegend();
}
