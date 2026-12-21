import type { XElement } from '../types';
import { generateFromCode } from './generate';
import type { ParseError } from './parser';
import { getCommonBounds } from '../lib/geometry';
import { keepDiagramCode, newDiagramId, tagDiagram } from './diagrams';
import { DEFAULT_THEME } from '../themes/themes';
import type { Theme } from '../types';
import type { Conversion } from './toCode';

/** What a redraw needs from a conversion: the elements to replace and where each node came from. */
export type RedrawSource = Pick<Conversion, 'used' | 'sources' | 'edgeSources'>;

export interface RedrawResult {
  elements: XElement[];
  placed: XElement[];
  diagram: string;
  errors: ParseError[];
}

const nameOf = (e: XElement): string | undefined => {
  const m = e.meta ?? {};
  const v = m.node ?? m.group ?? m.table;
  return typeof v === 'string' ? v : undefined;
};

/** What a drawn element keeps when the code redraws it: its link, animation and lock. */
function carry(from: XElement | undefined, to: XElement): XElement {
  if (!from) return to;
  return {
    ...to,
    ...(from.link ? { link: from.link } : {}),
    ...(from.animation && !to.animation ? { animation: from.animation } : {}),
    ...(from.locked ? { locked: true } : {}),
  };
}

/**
 * The board with a hand-drawn diagram replaced by the one `code` draws: in its place (its top-left
 * corner), as a diagram that remembers its code (dsl/diagrams.ts). Nodes, groups and edges keep the
 * links, animations and locks of the shapes they came from. Elements the conversion left out stay.
 * Changes nothing in the store.
 */
export async function redrawFromCode(board: XElement[], code: string, source: RedrawSource, sketch: boolean, theme: Theme = DEFAULT_THEME): Promise<RedrawResult | { errors: ParseError[] }> {
  const res = await generateFromCode(code, sketch, theme);
  if (!res.elements.length) return { errors: res.errors };
  const used = new Set(source.used);
  const old = board.filter((e) => used.has(e.id));
  const byId = new Map(board.map((e) => [e.id, e]));

  // nodes and groups by name; edges in order for each pair of ends, as the code lists them
  const generatedById = new Map(res.elements.map((e) => [e.id, e]));
  const pairs = new Map<string, string[]>();
  for (const [key, id] of source.edgeSources) {
    const [from, to] = key.split('\u0000');
    const k = `${from}\u0000${to}`;
    pairs.set(k, [...(pairs.get(k) ?? []), id]);
  }
  const drawn = res.elements.map((e) => {
    if (e.type === 'arrow' || e.type === 'line') {
      const a = e.startBinding ? generatedById.get(e.startBinding.elementId) : undefined;
      const b = e.endBinding ? generatedById.get(e.endBinding.elementId) : undefined;
      const k = `${a ? nameOf(a) : ''}\u0000${b ? nameOf(b) : ''}`;
      const id = pairs.get(k)?.shift();
      return carry(id ? byId.get(id) : undefined, e);
    }
    const name = nameOf(e);
    const id = name ? source.sources.get(name) : undefined;
    return carry(id ? byId.get(id) : undefined, e);
  });

  const nb = getCommonBounds(drawn)!;
  const ob = old.length ? getCommonBounds(old) : null;
  const dx = ob ? ob.minX - nb.minX : 0;
  const dy = ob ? ob.minY - nb.minY : 0;
  const diagram = newDiagramId();
  const placed = tagDiagram(
    drawn.map((e) => ({ ...e, x: e.x + dx, y: e.y + dy })),
    diagram,
    code,
  );
  const keep = keepDiagramCode(old, board.filter((e) => !used.has(e.id)));
  const frames = placed.filter((e) => e.type === 'frame');
  const rest = placed.filter((e) => e.type !== 'frame');
  return { elements: [...frames, ...keep, ...rest], placed, diagram, errors: res.errors };
}
