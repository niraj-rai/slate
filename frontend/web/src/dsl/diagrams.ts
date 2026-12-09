import { nanoid } from 'nanoid';
import type { XElement } from '../types';

/**
 * A board can hold any number of diagrams drawn from code. Each one remembers its own code, so it
 * can be edited as code later on its own:
 *  - every element of a diagram has its id in `meta.diagram` (and `meta.source: 'code'`)
 *  - one of them, the diagram's anchor, also carries the code in `meta.code`
 * Keeping the code on the elements means it is saved, copied, synced in live sessions and undone
 * with them, with nothing else to keep in step.
 *
 * Boards from before kept one diagram, the elements marked `source: 'code'` without an id, and its
 * code in the board-wide `code`. That diagram is LEGACY here, and its code is still the board's.
 */
export const LEGACY = 'board';

/** The diagram an element belongs to, if any. */
export function diagramOf(el: XElement): string | undefined {
  if (el.meta?.source !== 'code') return undefined;
  const id = el.meta.diagram;
  return typeof id === 'string' && id ? id : LEGACY;
}

/** The diagrams on a board, in the order their first elements appear. */
export function diagramIds(elements: XElement[]): string[] {
  const ids = new Set<string>();
  for (const e of elements) {
    const d = diagramOf(e);
    if (d) ids.add(d);
  }
  return [...ids];
}

export const diagramElements = (elements: XElement[], id: string) => elements.filter((e) => diagramOf(e) === id);

/** A diagram's code: on its anchor, or the board's code for an older board's diagram. */
export function diagramCode(elements: XElement[], id: string, boardCode: string): string | undefined {
  if (id === LEGACY) return elements.some((e) => diagramOf(e) === LEGACY) ? boardCode : undefined;
  for (const e of elements) if (e.meta?.diagram === id && typeof e.meta.code === 'string') return e.meta.code;
  return undefined;
}

/** The diagram the selection is in: the first selected element that belongs to one. */
export function selectedDiagram(elements: XElement[], selectedIds: string[]): string | undefined {
  if (!selectedIds.length) return undefined;
  const sel = new Set(selectedIds);
  for (const e of elements) if (sel.has(e.id)) {
    const d = diagramOf(e);
    if (d) return d;
  }
  return undefined;
}

/** Marks freshly generated elements as diagram `id`, with its code on the first. */
export function tagDiagram(els: XElement[], id: string, code: string): XElement[] {
  return els.map((e, i) => {
    const meta: NonNullable<XElement['meta']> = { ...e.meta, source: 'code', diagram: id };
    if (i === 0) meta.code = code;
    else delete meta.code;
    return { ...e, meta };
  });
}

export const newDiagramId = () => nanoid(10);

/**
 * After elements were removed: a diagram that lost its anchor but kept other elements moves its
 * code to one of those, so it stays editable.
 */
export function keepDiagramCode(removed: XElement[], remaining: XElement[]): XElement[] {
  const orphaned = new Map<string, string>();
  for (const e of removed) if (typeof e.meta?.diagram === 'string' && typeof e.meta.code === 'string') orphaned.set(e.meta.diagram, e.meta.code);
  if (!orphaned.size) return remaining;
  for (const e of remaining) if (typeof e.meta?.diagram === 'string' && typeof e.meta.code === 'string') orphaned.delete(e.meta.diagram);
  if (!orphaned.size) return remaining;
  return remaining.map((e) => {
    const d = e.meta?.diagram;
    if (typeof d !== 'string' || !orphaned.has(d)) return e;
    const code = orphaned.get(d)!;
    orphaned.delete(d);
    return { ...e, version: e.version + 1, meta: { ...e.meta, code } };
  });
}

/**
 * Copies of elements (duplicate, paste) become their own diagrams, so editing one doesn't replace
 * the other. Copies of part of a diagram without its code, and of an older board's diagram, become
 * plain shapes.
 */
export function separateCopies(copies: XElement[]): XElement[] {
  const withCode = new Set<string>();
  for (const e of copies) if (typeof e.meta?.diagram === 'string' && typeof e.meta.code === 'string') withCode.add(e.meta.diagram);
  const renamed = new Map<string, string>();
  return copies.map((e) => {
    if (e.meta?.source !== 'code') return e;
    const d = e.meta.diagram;
    if (typeof d === 'string' && withCode.has(d)) {
      if (!renamed.has(d)) renamed.set(d, newDiagramId());
      return { ...e, meta: { ...e.meta, diagram: renamed.get(d)! } };
    }
    const meta = { ...e.meta };
    delete meta.source;
    delete meta.diagram;
    delete meta.code;
    return { ...e, meta };
  });
}

const lines = (code: string) => new Set(code.split('\n').map((l) => l.trim()).filter(Boolean));

/** How alike two diagrams' code is, 0 to 1: the share of lines they have in common. */
export function likeness(a: string, b: string): number {
  const la = lines(a);
  const lb = lines(b);
  if (!la.size && !lb.size) return 1;
  let common = 0;
  for (const l of la) if (lb.has(l)) common++;
  return common / (la.size + lb.size - common);
}

/**
 * The diagram an edit is meant for: the selected one, else the one whose code is most like the
 * edit (the latest on a tie). Undefined when the board has none.
 */
export function editTarget(elements: XElement[], selectedIds: string[], boardCode: string, code: string): string | undefined {
  const sel = selectedDiagram(elements, selectedIds);
  if (sel) return sel;
  let best: string | undefined;
  let score = -1;
  for (const id of diagramIds(elements)) {
    const s = likeness(diagramCode(elements, id, boardCode) ?? '', code);
    if (s >= score) {
      best = id;
      score = s;
    }
  }
  return best;
}
