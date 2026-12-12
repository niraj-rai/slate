import type { XElement } from '../types';
import { useStore } from '../store/store';
import { t } from '../i18n';
import { isLinear } from './element';
import { updateBoundArrows } from './geometry';
import { prefersReducedMotion } from './animation';
import { expandSelection, layoutShapes, shapesFlow } from './autoLayout';
import { diagramCode, diagramElements, diagramIds, diagramOf, LEGACY } from '../dsl/diagrams';
import { codeDirection, setCodeDirection, type LayoutDirection } from '../dsl/direction';
import { generateFromCode } from '../dsl/generate';
import { placeGenerated } from '../dsl/apply';
import { activeTheme } from '../themes/apply';

export type { LayoutDirection } from '../dsl/direction';

/** A direction to lay out in, or `auto`: each diagram keeps the way it already flows, only tidied. */
export type LayoutChoice = LayoutDirection | 'auto';

export interface AutoLayoutResult {
  /** Diagrams from code redrawn in the new direction (their code changed too). */
  diagrams: number;
  /** Hand-drawn elements moved or redrawn. */
  shapes: number;
  /** Diagrams in scope whose type sets their layout (sequence, mind map…), left as they were. */
  fixed: number;
}

const MOVE_MS = 260;
let running = 0;

/**
 * Tidies the selection, or the whole board when nothing is selected, top to bottom, left to right or
 * (`auto`) in the direction each diagram already flows, as one undo step:
 *  - a diagram from code gets its direction set in its code and is redrawn from it, in place
 *  - shapes joined by connectors are laid out with Dagre (lib/autoLayout.ts) and stay connected
 * The registry actions `layout.auto` / `layout.vertical` / `layout.horizontal` run it (so do Copilot's actions).
 */
export async function autoLayout(choice: LayoutChoice): Promise<AutoLayoutResult> {
  const result: AutoLayoutResult = { diagrams: 0, shapes: 0, fixed: 0 };
  const s0 = useStore.getState();
  if (s0.viewOnly || s0.presenting !== null) return result;
  const scope = s0.selectedIds.length ? expandSelection(s0.elements, s0.selectedIds) : null;
  const inScope = scope ? s0.elements.filter((e) => scope.has(e.id)) : s0.elements;

  // redraw each diagram from code in scope from its code, with the direction set
  const redraws: { id: string; code: string; generated: XElement[] }[] = [];
  for (const id of diagramIds(inScope)) {
    const els = diagramElements(s0.elements, id);
    const code = diagramCode(s0.elements, id, s0.code);
    if (code === undefined || els.some((e) => e.locked)) continue;
    const dir = choice === 'auto' ? codeDirection(code) : choice;
    const next = dir && setCodeDirection(code, dir);
    if (next === null) {
      result.fixed++;
      continue;
    }
    const sketch = els.some((e) => !isLinear(e) && e.roughness > 0);
    const res = await generateFromCode(next, sketch, activeTheme());
    if (res.elements.length) redraws.push({ id, code: next, generated: res.elements });
  }

  // from here on nothing waits, so the board can't change under us
  const s = useStore.getState();
  if (s.viewOnly) return result;
  const before = s.elements;
  let elements = before;
  const renamed = new Map<string, string>();
  for (const r of redraws) {
    if (!diagramElements(elements, r.id).length) continue;
    const placed = placeGenerated(elements, r.generated, r.code, r.id);
    elements = placed.elements;
    renamed.set(r.id, placed.diagram);
    result.diagrams++;
  }
  const shapes = layoutShapes(elements, scope, choice === 'auto' ? shapesFlow(elements, scope) : choice);
  if (shapes) {
    elements = shapes.elements;
    result.shapes = shapes.moved.length;
  }
  if (elements === before) {
    s.toast(t(result.fixed ? 'canvas.layoutFixed' : 'canvas.layoutNothing'));
    return result;
  }

  // the selection stays on what it was on; a redrawn diagram's new elements replace its old ones
  let selectedIds = s.selectedIds;
  if (selectedIds.length && renamed.size) {
    const ids = new Set(elements.map((e) => e.id));
    const redrawn = new Set(renamed.values());
    selectedIds = [...selectedIds.filter((id) => ids.has(id)), ...elements.filter((e) => redrawn.has(diagramOf(e) ?? '')).map((e) => e.id)];
  }
  // an older board's diagram gets an id of its own when redrawn; the code panel follows it there
  const legacy = renamed.get(LEGACY);
  const follow = legacy && s.codeDiagram === null ? { codeDiagram: legacy } : {};

  s.record();
  s.set({ elements, selectedIds, ...follow });
  s.toast(choice === 'auto' ? t('canvas.layoutAutoDone') : t('canvas.layoutDone', { dir: t(choice === 'down' ? 'canvas.layoutVertical' : 'canvas.layoutHorizontal') }));
  // resolves once the shapes have settled, so a caller that reads the board next sees where they ended up
  await animate(before, elements, renamed);
  return result;
}

/** Where each element of `after` was in `before`: by id, or (a redrawn diagram) by the node it draws. */
function startPositions(before: XElement[], after: XElement[], renamed: Map<string, string>): Map<string, [number, number]> {
  const byId = new Map(before.map((e) => [e.id, e]));
  const oldId = new Map([...renamed].map(([o, n]) => [n, o]));
  const byNode = new Map<string, XElement>();
  for (const e of before) {
    const d = diagramOf(e);
    if (d && typeof e.meta?.node === 'string') byNode.set(`${d}\u0000${e.meta.node}`, e);
  }
  const from = new Map<string, [number, number]>();
  for (const e of after) {
    if (isLinear(e)) continue;
    const d = diagramOf(e);
    const old = byId.get(e.id) ?? (d && typeof e.meta?.node === 'string' ? byNode.get(`${oldId.get(d) ?? d}\u0000${e.meta.node}`) : undefined);
    if (old && (old.x !== e.x || old.y !== e.y)) from.set(e.id, [old.x, old.y]);
  }
  return from;
}

/**
 * Glides the shapes that moved from where they were to where they are now (connectors follow).
 * The final board is already in the store and history; the frames only show the way there, and stop
 * as soon as anything else changes the board. Nothing moves under reduced motion.
 */
function animate(before: XElement[], after: XElement[], renamed: Map<string, string>): Promise<void> {
  if (prefersReducedMotion() || typeof requestAnimationFrame !== 'function') return Promise.resolve();
  const from = startPositions(before, after, renamed);
  if (!from.size) return Promise.resolve();
  const ids = new Set(from.keys());
  const run = ++running;
  const t0 = performance.now();
  let n = 0;
  let shown = after;
  let resolve = () => {};
  const settled = new Promise<void>((r) => (resolve = r));
  // the last frame: the board as laid out, connectors with a version newer than any frame's
  const land = () => {
    const s = useStore.getState();
    if (s.elements !== shown) return;
    shown = after.map((e) => (isLinear(e) ? { ...e, version: e.version + n + 1 } : e));
    s.set({ elements: shown });
  };
  let over = false;
  const stop = () => {
    over = true;
    window.removeEventListener('pointerdown', skip, true);
    window.removeEventListener('keydown', skip, true);
    resolve();
  };
  // a click, tap or key while shapes are moving lands them first, so a drag or an undo starts from the laid-out board
  const skip = () => {
    land();
    stop();
  };
  window.addEventListener('pointerdown', skip, true);
  window.addEventListener('keydown', skip, true);
  // connectors are redrawn each frame: a new version each time, so the renderer doesn't reuse the last one
  const versioned = (els: XElement[]) => els.map((e, i) => (e !== after[i] && isLinear(e) ? { ...e, version: after[i].version + n } : e));
  const frame = (now: number) => {
    const s = useStore.getState();
    // stopped, a newer layout started, or something else changed the board: leave it be
    if (over) return;
    if (run !== running || s.elements !== shown) return stop();
    n++;
    const k = Math.min(1, (now - t0) / MOVE_MS);
    if (k >= 1) return skip();
    const ease = 1 - (1 - k) ** 3;
    const moving = after.map((e) => {
      const p = from.get(e.id);
      return p ? { ...e, x: p[0] + (e.x - p[0]) * ease, y: p[1] + (e.y - p[1]) * ease } : e;
    });
    shown = versioned(updateBoundArrows(moving, ids));
    s.set({ elements: shown });
    requestAnimationFrame(frame);
  };
  frame(t0);
  return settled;
}
