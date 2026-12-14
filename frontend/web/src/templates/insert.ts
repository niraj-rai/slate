import { useStore } from '../store/store';
import type { Template } from './templates';
import { generateFromCode } from '../dsl/generate';
import { tagDiagram } from '../dsl/diagrams';
import { insertElementsAt } from '../lib/insert';
import { zoomToFit } from '../lib/viewport';
import type { StyleDefaults, XElement } from '../types';
import { activeTheme } from '../themes/apply';
import { loadIcons } from '../icons/registry';
import { updateBoundArrows } from '../lib/geometry';

/** Preview/insert elements per template and style, cached so cards don't regenerate. */
const cache = new Map<string, Promise<XElement[]>>();
export function templateElements(t: Template, style: StyleDefaults): Promise<XElement[]> {
  const sketch = style.roughness > 0;
  const key = `${t.id}:${sketch ? 's' : 'c'}`;
  if (!cache.has(key)) {
    cache.set(
      key,
      // builders may use icons (status bars, trucks…), so the icon sets load first
      // arrows start and end at the shapes' edges, as when drawn by hand
      // code templates are diagrams that keep their code; inserting copies them, which gives each an id of its own
      // templates leave their id on their elements, so the parts panel and Explain know the board's kind
      // (parts/detect.ts, help/explain.ts); a diagram redrawn from its code no longer has it, and its code decides
      t.build ? loadIcons().then(() => updateBoundArrows(t.build!(style)).map((e) => ({ ...e, meta: { ...e.meta, template: t.id } }))) : generateFromCode(t.code ?? '', sketch, activeTheme()).then((r) => tagDiagram(r.elements, 'template', t.code ?? '').map((e) => ({ ...e, meta: { ...e.meta, template: t.id } }))),
    );
  }
  return cache.get(key)!;
}

/** Inserts a template on the current board (centred in view) and zooms to it. */
export async function insertTemplate(t: Template) {
  const els = await templateElements(t, useStore.getState().style);
  insertElementsAt(els);
  requestAnimationFrame(() => zoomToFit(useStore.getState().elements.filter((e) => useStore.getState().selectedIds.includes(e.id))));
}
