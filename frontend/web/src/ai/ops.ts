import { inOneStep, useStore } from '../store/store';
import { createBoard, openBoard, renameBoard } from '../store/boards';
import { createElement, fitTextElement, isLinear, mutate, normalizeLinear } from '../lib/element';
import { getCommonBounds, updateBoundArrows } from '../lib/geometry';
import { autoLayout } from '../lib/autoLayoutRun';
import { insertElementsAt, viewportCenterWorld } from '../lib/insert';
import { zoomToFit } from '../lib/viewport';
import { startPresentation } from '../lib/presentation';
import { download, exportPngBlob, exportSvg, saveXDraw } from '../lib/export';
import { getIcon, loadIcons } from '../icons/registry';
import { TEMPLATES } from '../templates/templates';
import { insertTemplate } from '../templates/insert';
import { SHAPE_ITEMS, buildShape } from '../templates/library';
import { applyCode } from '../dsl/apply';
import { runAction } from '../actions/registry';
import { placeDiagram } from './place';
import { t } from '../i18n';
import { changesContent, type CopilotOp, type OpColor, type OpStyle } from '../copilot/tools/ops';
import type { Point, XElement } from '../types';

/**
 * Runs a Copilot plan (copilot/tools/ops.ts) on the board in front of the person, when they press
 * Apply: every change to the board's content as one undo step, through the store's own actions, so
 * live sessions, the diagram code and saving behave as for any other change. Each operation is
 * tried on its own: one that can't run (an element that isn't there any more) is reported, and the
 * rest still run.
 */

/** Named colours, as the style panel's first swatches. */
const STROKE: Record<string, string> = {
  black: '#1e1e1e', gray: '#868e96', red: '#e03131', orange: '#e8590c', yellow: '#f08c00', green: '#2f9e44',
  teal: '#0c8599', blue: '#1971c2', purple: '#6741d9', pink: '#c2255c', white: '#ffffff', none: 'transparent',
};
const FILL: Record<string, string> = {
  black: '#343a40', gray: '#f1f3f5', red: '#ffc9c9', orange: '#ffd8a8', yellow: '#fff3bf', green: '#d3f9d8',
  teal: '#c3fae8', blue: '#d0ebff', purple: '#e5dbff', pink: '#fcc2d7', white: '#ffffff', none: 'transparent',
};
const stroke = (c: OpColor) => (c.startsWith('#') ? c : STROKE[c] ?? c);
const fill = (c: OpColor) => (c.startsWith('#') ? c : FILL[c] ?? c);

const SIZE: Record<string, [number, number]> = {
  rectangle: [160, 80], ellipse: [150, 90], diamond: [150, 110], cylinder: [120, 110], triangle: [130, 110], sticky: [200, 140], frame: [520, 340], text: [0, 0],
};
const GAP = 60;

/** An element's look, from an operation's style fields. */
function stylePatch(o: OpStyle, el?: XElement): Partial<XElement> {
  const p: Partial<XElement> = {};
  if (o.stroke) p.strokeColor = stroke(o.stroke);
  if (o.fill) {
    p.backgroundColor = fill(o.fill);
    if (!o.fillStyle && el && el.fillStyle !== 'solid' && o.fill !== 'none') p.fillStyle = 'solid';
  }
  if (o.fillStyle) p.fillStyle = o.fillStyle === 'none' ? 'solid' : o.fillStyle;
  if (o.fillStyle === 'none') p.backgroundColor = 'transparent';
  if (o.strokeWidth !== undefined) p.strokeWidth = o.strokeWidth;
  if (o.strokeStyle) p.strokeStyle = o.strokeStyle;
  if (o.fontSize !== undefined) p.fontSize = o.fontSize;
  if (o.opacity !== undefined) p.opacity = o.opacity;
  if (o.bold !== undefined) p.bold = o.bold;
  if (o.italic !== undefined) p.italic = o.italic;
  if (o.rounded !== undefined) p.roundness = o.rounded;
  if (o.sketch !== undefined) p.roughness = o.sketch ? 1 : 0;
  return p;
}

/** What one operation came to. */
export interface OpOutcome {
  ok: boolean;
  /** Why it didn't run, in the person's language. */
  problem?: string;
}

/** What the board did with a plan. `undo` takes it back, when it changed the board's content. */
export interface PlanOutcome {
  outcomes: OpOutcome[];
  /** The ids the plan's refs came to. */
  made: Record<string, string>;
  /** What the plan changed, to take back: the board, and its elements before and after. */
  undo: { boardId: string; before: XElement[]; after: XElement[] } | null;
}

class Problem extends Error {}
const no = (message: string): never => {
  throw new Problem(message);
};

/** Runs a plan the person applied. Refused on a view-only board, as any change is. */
export async function runPlan(ops: CopilotOp[]): Promise<PlanOutcome> {
  const made = new Map<string, string>();
  const outcomes: OpOutcome[] = [];
  const s0 = useStore.getState();
  if (s0.viewOnly && ops.some(changesContent)) {
    return { outcomes: ops.map(() => ({ ok: false, problem: t('copilot.viewOnlyRefused') })), made: {}, undo: null };
  }

  // the board whose content the plan changes, as it was: moving to another board ends the undoable part
  let boardId = s0.boardId;
  let before = s0.elements;
  let lastPlaced: XElement | null = null;

  await inOneStep(async () => {
    for (const op of ops) {
      try {
        if (op.op === 'board.new' || op.op === 'board.open' || (op.op === 'diagram' && op.mode === 'board')) {
          if (op.op === 'board.open' && !useStore.getState().boards.some((b) => b.id === op.id)) no(t('copilot.noSuchBoard'));
          await runOp(op, made, () => lastPlaced, (el) => (lastPlaced = el));
          boardId = useStore.getState().boardId;
          before = useStore.getState().elements;
          lastPlaced = null;
        } else {
          await runOp(op, made, () => lastPlaced, (el) => (lastPlaced = el));
        }
        outcomes.push({ ok: true });
      } catch (e) {
        outcomes.push({ ok: false, problem: e instanceof Problem ? e.message : t('copilot.opFailed') });
      }
    }
  });

  const s = useStore.getState();
  const changed = s.boardId === boardId && s.elements !== before;
  return { outcomes, made: Object.fromEntries(made), undo: changed && boardId ? { boardId, before, after: s.elements } : null };
}

async function runOp(op: CopilotOp, made: Map<string, string>, last: () => XElement | null, placed: (el: XElement) => void) {
  const s = useStore.getState();
  const resolve = (id: string) => made.get(id) ?? id;
  const find = (id: string) => useStore.getState().elements.find((e) => e.id === resolve(id));
  const existing = (ids: string[]) => {
    const found = ids.map(resolve).filter((id) => useStore.getState().elements.some((e) => e.id === id));
    if (!found.length) no(t('copilot.noSuchElements'));
    return found;
  };

  switch (op.op) {
    case 'add': {
      const [w, h] = SIZE[op.shape];
      const props: Partial<XElement> = {
        text: op.text ?? '',
        ...(op.shape === 'frame' ? { name: op.text ?? t('copilot.newFrame'), text: '' } : {}),
        ...(op.shape === 'sticky' ? { textAlign: 'left', fontSize: 16 } : {}),
        width: op.width ?? w,
        height: op.height ?? h,
        ...stylePatch(op),
      };
      if (op.shape === 'sticky' && !op.fill) props.backgroundColor = FILL.yellow;
      if ((op.fill || op.fillStyle) && op.shape !== 'sticky' && !op.fillStyle) props.fillStyle = 'solid';
      let el = createElement(op.shape, props, s.style);
      if (op.shape === 'text') el = fitTextElement(el);
      const [x, y] = place(el, op, find, last());
      el = { ...el, x: Math.round(x), y: Math.round(y) };
      s.addElements([el], false);
      if (op.ref) made.set(op.ref, el.id);
      placed(el);
      return;
    }
    case 'connect': {
      const a = find(op.from);
      const b = find(op.to);
      if (!a || !b) no(t('copilot.noSuchElements'));
      const pa: Point = [a!.x + a!.width / 2, a!.y + a!.height / 2];
      const pb: Point = [b!.x + b!.width / 2, b!.y + b!.height / 2];
      const head = op.arrow === false ? 'none' : 'arrow';
      const base = createElement(
        'arrow',
        { text: op.label ?? '', fontSize: 14, startArrowhead: 'none', endArrowhead: head, startBinding: { elementId: a!.id }, endBinding: { elementId: b!.id }, ...stylePatch(op) },
        s.style,
      );
      const el = { ...base, ...normalizeLinear(base, [pa, pb]) };
      s.addElements([el], false);
      useStore.getState().setElements(updateBoundArrows(useStore.getState().elements, new Set([a!.id, b!.id])));
      if (op.ref) made.set(op.ref, el.id);
      return;
    }
    case 'update': {
      const ids = existing(op.ids);
      s.updateElements(ids, (el) => {
        const p: Partial<XElement> = {};
        if (op.text !== undefined) {
          if (el.type === 'frame') p.name = op.text;
          else p.text = op.text;
        }
        if (op.x !== undefined) p.x = op.x;
        if (op.y !== undefined) p.y = op.y;
        if (op.dx) p.x = (p.x ?? el.x) + op.dx;
        if (op.dy) p.y = (p.y ?? el.y) + op.dy;
        if (op.width !== undefined && !isLinear(el)) p.width = op.width;
        if (op.height !== undefined && !isLinear(el)) p.height = op.height;
        return p;
      });
      return;
    }
    case 'style': {
      const ids = existing(op.ids);
      s.updateElements(ids, (el) => {
        const p = stylePatch(op, el);
        if (!isLinear(el)) {
          delete p.startArrowhead;
          delete p.endArrowhead;
        }
        return p;
      });
      return;
    }
    case 'delete':
      s.deleteElements(existing(op.ids));
      return;
    case 'select':
      s.select(existing(op.ids));
      return;
    case 'group':
    case 'ungroup':
    case 'align':
    case 'distribute': {
      const ids = existing(op.ids);
      const was = useStore.getState().selectedIds;
      s.select(ids);
      const st = useStore.getState();
      if (op.op === 'group') st.group();
      else if (op.op === 'ungroup') st.ungroup();
      else if (op.op === 'align') st.align(op.to);
      else st.distribute(op.axis);
      if (op.op !== 'group' && op.op !== 'ungroup') useStore.getState().set({ selectedIds: was });
      return;
    }
    case 'layout': {
      // the board's own auto-layout: it tidies the selection, so the plan's ids are selected for it
      const was = useStore.getState().selectedIds;
      useStore.getState().set({ selectedIds: op.ids ? existing(op.ids) : [] });
      try {
        const done = await autoLayout(op.direction ?? 'down');
        if (!done.diagrams && !done.shapes) no(t(done.fixed ? 'canvas.layoutFixed' : 'canvas.layoutNothing'));
      } finally {
        useStore.getState().set({ selectedIds: was.filter((id) => useStore.getState().elements.some((e) => e.id === id)) });
      }
      return;
    }
    case 'diagram': {
      if (op.mode === 'board') {
        await createBoard(op.name ?? t('canvas.untitledBoard'), [], op.code);
        const result = await applyCode(op.code, useStore.getState().style.roughness > 0, 'replace');
        if (result.errors.length && !result.inserted) no(t('copilot.cantDraw', { problem: result.errors[0].message }));
        requestAnimationFrame(() => zoomToFit());
        return;
      }
      const result = await placeDiagram(op.code, op.mode === 'replace');
      if (result.errors.length && !result.inserted) no(t('copilot.cantDraw', { problem: result.errors[0].message }));
      return;
    }
    case 'template': {
      const template = TEMPLATES.find((x) => x.id === op.id);
      if (!template) no(t('copilot.noSuchItem', { id: op.id }));
      await insertTemplate(template!);
      return;
    }
    case 'shape': {
      const item = SHAPE_ITEMS.find((x) => x.id === op.id);
      if (!item) no(t('copilot.noSuchItem', { id: op.id }));
      insertElementsAt(buildShape(item!, s.style), besideContent());
      return;
    }
    case 'icon': {
      await loadIcons();
      const icon = getIcon(op.id);
      if (!icon) no(t('copilot.noSuchItem', { id: op.id }));
      const size = 64;
      const el = createElement('icon', { width: size, height: size, icon, useBrandColor: !!icon!.brandColor, fontSize: 16, text: op.text ?? '' }, s.style);
      const [x, y] = place(el, { op: 'add', shape: 'rectangle' }, find, last());
      const at = { ...el, x: Math.round(x), y: Math.round(y) };
      s.addElements([at], false);
      placed(at);
      return;
    }
    case 'board.new':
      await createBoard(op.name ?? t('canvas.untitledBoard'), [], '');
      return;
    case 'board.open':
      await openBoard(op.id);
      return;
    case 'board.rename':
      if (!s.boardId) no(t('copilot.noBoard'));
      await renameBoard(s.boardId!, op.name);
      return;
    case 'present':
      startPresentation(op.from ?? 0);
      return;
    case 'export': {
      const st = useStore.getState();
      if (!st.elements.length) no(t('copilot.nothingToExport'));
      const name = st.boardName || 'board';
      if (op.format === 'xdraw') return saveXDraw(name, st.elements, st.code);
      const dark = st.theme === 'dark';
      if (op.format === 'svg') {
        const { svg } = await exportSvg(st.elements, { background: true, dark });
        return download(new Blob([svg], { type: 'image/svg+xml' }), `${name}.svg`);
      }
      return download(await exportPngBlob(st.elements, { background: true, dark, scale: 2 }), `${name}.png`);
    }
    case 'zoom': {
      const st = useStore.getState();
      const ids = op.ids ? op.ids.map(resolve) : op.to === 'selection' ? st.selectedIds : null;
      const els = ids ? st.elements.filter((e) => ids.includes(e.id)) : undefined;
      zoomToFit(els?.length ? els : undefined);
      return;
    }
    case 'action':
      // the card has already asked: the board's own Clear would ask again, in a dialog of the browser's
      if (op.id === 'clear') {
        useStore.getState().set({ elements: [], selectedIds: [], editingId: null });
        return;
      }
      if (!runAction(op.id)) no(t('copilot.actionNotNow'));
      return;
  }
}

/** Where a new element goes: where the plan said, beside the element it named, after the last one it placed, or beside the board's content. */
function place(el: XElement, op: Extract<CopilotOp, { op: 'add' }>, find: (id: string) => XElement | undefined, last: XElement | null): [number, number] {
  if (op.x !== undefined && op.y !== undefined) return [op.x, op.y];
  const near = op.near ? find(op.near) : undefined;
  const anchor = near ?? last;
  if (anchor) {
    const side = op.side ?? 'right';
    const cx = anchor.x + anchor.width / 2 - el.width / 2;
    const cy = anchor.y + anchor.height / 2 - el.height / 2;
    if (side === 'right') return [anchor.x + anchor.width + GAP, cy];
    if (side === 'left') return [anchor.x - el.width - GAP, cy];
    if (side === 'below') return [cx, anchor.y + anchor.height + GAP];
    return [cx, anchor.y - el.height - GAP];
  }
  const [x, y] = besideContent();
  return [op.x ?? x - el.width / 2, op.y ?? y - el.height / 2];
}

/** A point clear of everything on the board, to its right; the middle of the view on an empty board. */
function besideContent(): [number, number] {
  const els = useStore.getState().elements;
  const b = getCommonBounds(els);
  if (!b) return viewportCenterWorld();
  return [b.maxX + GAP * 2 + 100, (b.minY + Math.min(b.maxY, b.minY + 400)) / 2];
}

/**
 * Takes an applied plan back, as one more undo step: what it added goes, what it removed comes
 * back, and what it changed returns to how it was. Elements changed since by someone else are
 * still put back as they were before the plan. Refused when the board isn't the one it changed.
 */
export function undoPlan(undo: NonNullable<PlanOutcome['undo']>): boolean {
  const s = useStore.getState();
  if (s.boardId !== undo.boardId || s.viewOnly) return false;
  const before = new Map(undo.before.map((e) => [e.id, e]));
  const after = new Map(undo.after.map((e) => [e.id, e]));
  const added = new Set(undo.after.filter((e) => !before.has(e.id)).map((e) => e.id));
  const removed = undo.before.filter((e) => !after.has(e.id));
  const next = s.elements
    .filter((e) => !added.has(e.id))
    .map((e) => {
      const was = before.get(e.id);
      return was && after.get(e.id) !== was ? mutate(was, { version: e.version + 1 }) : e;
    });
  const present = new Set(next.map((e) => e.id));
  // what came back goes where it was in the order, as near as the board now allows
  for (const el of removed) {
    if (present.has(el.id)) continue;
    const i = undo.before.indexOf(el);
    const prevId = undo.before.slice(0, i).reverse().find((e) => present.has(e.id))?.id;
    const at = prevId ? next.findIndex((e) => e.id === prevId) + 1 : 0;
    next.splice(at, 0, el);
    present.add(el.id);
  }
  s.record();
  s.set({ elements: updateBoundArrows(next), selectedIds: s.selectedIds.filter((id) => present.has(id)), editingId: null });
  return true;
}
