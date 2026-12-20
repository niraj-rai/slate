import { create } from 'zustand';
import type { GuideId } from '../help/guide';
import type { PartSetId } from '../parts/sets';
import type { BoardMeta, BoardsView, CanvasStyle, LibraryItem, PresentationSettings, Profile, StyleDefaults, Theme, ThemeMode, ToolType, Viewport, XElement } from '../types';
import { DEFAULT_CANVAS } from '../themes/themes';
import { DEFAULT_STYLE, MAX_ZOOM, MIN_ZOOM } from '../lib/constants';
import { NO_STROKE, canHaveNoStroke, duplicateElements, fitTextElement, flipLinear, isLinear, mutate, newId } from '../lib/element';
import { getCommonBounds, updateBoundArrows } from '../lib/geometry';
import { animationsPausedPref } from '../a11y/prefs';
import { keepDiagramCode } from '../dsl/diagrams';
import { DEFAULT_LASER, type LaserPrefs } from '../lib/laser';

const HISTORY_LIMIT = 200;
export const DEFAULT_PRESENTATION: PresentationSettings = { transition: 'morph' };

export interface Toast {
  id: string;
  message: string;
  kind: 'info' | 'error';
}

export type ImportSource = 'excalidraw' | 'drawio' | 'miro' | 'eraser';
export type Panel = 'code' | 'library' | 'frames' | 'elements' | 'explain' | null;

interface State {
  // board
  boardId: string | null;
  boardName: string;
  boards: BoardMeta[];
  elements: XElement[];
  /** The code panel's text when it isn't on a diagram of its own: a new diagram, or an older board's one (dsl/diagrams.ts). */
  code: string;
  /** The diagram the code panel edits (dsl/diagrams.ts), or null for `code`. This person's, not the board's. */
  codeDiagram: string | null;
  /** Code for the code panel to open as a new diagram (Help's “Try it”); the panel takes it and clears it. */
  codeSeed: string | null;
  // view
  viewport: Viewport;
  /** Resolved appearance; follows the OS when themeMode is 'system'. */
  theme: 'light' | 'dark';
  themeMode: ThemeMode;
  /** Application (UI) theme and custom accent colour. */
  appThemeId: string;
  appAccent: string;
  /** Board-level theme and canvas. */
  themeId: string;
  canvas: CanvasStyle;
  /** Board-level presentation settings (default slide transition). */
  presentation: PresentationSettings;
  customThemes: Theme[];
  themesOpen: boolean;
  profile: Profile | null;
  /** Onboarding / profile dialog: 'welcome' on first run, 'edit' from the profile menu. */
  onboarding: 'welcome' | 'edit' | null;
  themesTab: 'app' | 'canvas';
  shareOpen: boolean;
  /** Cloud save/open dialog and which mode it shows. */
  cloudOpen: 'save' | 'open' | null;
  grid: boolean;
  minimap: boolean;
  /** Index of the slide being presented, or null when not presenting. */
  presenting: number | null;
  /** While presenting: how many of the current slide's builds are showing. */
  presentStep: number;
  /** While presenting: elements of builds not reached yet. */
  buildHidden: string[];
  /** Looping animations stopped by the person (WCAG 2.2.2), remembered on this device. */
  animationsPaused: boolean;
  snap: boolean;
  /** Smart guides: alignment, spacing and size hints that shapes snap to while moving, resizing or drawing (lib/smartGuides.ts). */
  smartGuides: boolean;
  /** Dragging empty canvas with the Select tool pans (true) or draws a selection box (false). */
  dragPan: boolean;
  /** The laser pointer's colour and how long its strokes stay; this person's, shown to others live. */
  laser: LaserPrefs;
  /**
   * A pen or stylus has been used: with drawing tools only the pen draws, and a single finger pans,
   * so a palm or finger resting on the screen doesn't leave marks. Turned on by the first pen touch.
   */
  penMode: boolean;
  /** Shape recognition: a pen stroke held still at its end snaps to the shape it looks like (lib/shapeRecognition.ts). */
  shapeRecognition: boolean;
  // interaction
  tool: ToolType;
  toolLocked: boolean;
  selectedIds: string[];
  editingId: string | null;
  style: StyleDefaults;
  panel: Panel;
  /** The library panel's tab; null until the person picks one (then a board with a known diagram type opens on Shapes). */
  libraryTab: 'icons' | 'shapes' | 'library' | null;
  /** The diagram type whose parts the Shapes tab shows, when the person picked one; null follows the board (parts/detect.ts). */
  partsSet: PartSetId | null;
  boardsOpen: boolean;
  /** phones and tablets: the style panel is a sheet opened from the shape toolbar */
  styleSheet: boolean;
  boardsView: BoardsView;
  helpOpen: boolean;
  helpTab: 'start' | 'shortcuts' | 'syntax' | 'tips' | 'diagrams';
  /** The diagram type the knowledge center (Help's Diagram guide) shows. */
  helpGuide: GuideId;
  /** Index of the current walkthrough step, or null when the tour is closed. */
  tourStep: number | null;
  exportOpen: boolean;
  mermaidOpen: boolean;
  /** open import dialog, and which source it shows */
  importOpen: ImportSource | null;
  templatesOpen: boolean;
  /** Find on board bar (⌘F). */
  findOpen: boolean;
  /** Command palette (⌘⇧P, ⌘/). */
  paletteOpen: boolean;
  library: LibraryItem[];
  toasts: Toast[];
  // history
  past: XElement[][];
  future: XElement[][];
  /** Undo/redo depth while a live session handles history (per person), else null. */
  liveHistory: { undo: number; redo: number } | null;
  /** The board is open through a view-only live-session link: its content can't be changed. */
  viewOnly: boolean;
}

interface Actions {
  setTool(tool: ToolType): void;
  setViewport(v: Partial<Viewport>): void;
  zoomAt(factor: number, screen?: [number, number]): void;
  setElements(els: XElement[]): void;
  /** Snapshot current elements into history; call before a user-visible change. */
  record(): void;
  undo(): void;
  redo(): void;
  addElements(els: XElement[], select?: boolean): void;
  updateElements(ids: string[], patch: Partial<XElement> | ((el: XElement) => Partial<XElement>)): void;
  deleteElements(ids: string[]): void;
  select(ids: string[]): void;
  setStyle(patch: Partial<StyleDefaults>): void;
  duplicateSelected(): void;
  bringForward(toFront: boolean): void;
  sendBackward(toBack: boolean): void;
  group(): void;
  ungroup(): void;
  align(mode: 'left' | 'hcenter' | 'right' | 'top' | 'vcenter' | 'bottom'): void;
  distribute(axis: 'h' | 'v'): void;
  toggleLock(): void;
  /** Points the selected arrows and lines the other way, as one undo step. */
  flipDirection(): void;
  toast(message: string, kind?: Toast['kind']): void;
  set(partial: Partial<State>): void;
}

export type Store = State & Actions;

/**
 * Undo/redo handled elsewhere: in a live session each person undoes only their own changes, which
 * snapshots of the whole board can't do. `record` marks the start of a new undo step.
 */
export interface HistoryDelegate {
  record(): void;
  undo(): void;
  redo(): void;
}
let historyDelegate: HistoryDelegate | null = null;
export function setHistoryDelegate(d: HistoryDelegate | null) {
  historyDelegate = d;
}

let batching = 0;
/**
 * Runs `change` as one undo step, however many of the store's actions it calls and however long it
 * takes: the step is marked once, before it starts, and every `record` inside is passed over.
 * Copilot's plans run this way (ai/ops.ts), so one Undo takes a whole plan back.
 */
export async function inOneStep<T>(change: () => T | Promise<T>): Promise<T> {
  if (!batching) useStore.getState().record();
  batching++;
  try {
    return await change();
  } finally {
    batching--;
  }
}

/** Board content. With a view-only link, changes to these made through the store's actions are dropped. */
const CONTENT: (keyof State)[] = ['elements', 'boardName', 'code', 'themeId', 'canvas', 'presentation', 'past', 'future'];
let viewOnlyNotice: () => void = () => {};
/** Called when something tried to change a view-only board (the live session shows a notice). */
export function setViewOnlyNotice(fn: () => void) {
  viewOnlyNotice = fn;
}

type SetFn = (partial: Partial<Store>) => void;

/**
 * Drops changes to board content while `viewOnly` is set, so no tool, shortcut, menu or panel can
 * change a board opened with a view-only link. The live session writes others' changes with
 * `useStore.setState`, which this doesn't wrap.
 */
function withViewOnlyGuard(init: (set: SetFn, get: () => Store) => Store) {
  return (rawSet: SetFn, get: () => Store) =>
    init((p) => {
      const s = get();
      if (!s.viewOnly) return rawSet(p);
      const kept: Partial<Store> = { ...p };
      let blocked = false;
      for (const k of CONTENT)
        if (k in kept) {
          if (kept[k] !== s[k]) blocked = true;
          delete kept[k];
        }
      // no text editor either
      if (kept.editingId) {
        blocked = true;
        delete kept.editingId;
      }
      if (blocked) viewOnlyNotice();
      rawSet(kept);
    }, get);
}

export const canUndo = (s: Pick<State, 'past' | 'liveHistory'>) => (s.liveHistory ? s.liveHistory.undo > 0 : s.past.length > 0);
export const canRedo = (s: Pick<State, 'future' | 'liveHistory'>) => (s.liveHistory ? s.liveHistory.redo > 0 : s.future.length > 0);

/** Expand selection to whole groups. */
export function expandGroups(elements: XElement[], ids: string[]): string[] {
  const set = new Set(ids);
  const groups = new Set(elements.filter((e) => set.has(e.id) && e.groupIds.length).map((e) => e.groupIds[e.groupIds.length - 1]));
  if (!groups.size) return ids;
  elements.forEach((e) => {
    if (e.groupIds.length && groups.has(e.groupIds[e.groupIds.length - 1])) set.add(e.id);
  });
  return [...set];
}

export const useStore = create<Store>()(withViewOnlyGuard((set, get) => ({
  boardId: null,
  boardName: 'Untitled board',
  boards: [],
  elements: [],
  code: '',
  codeDiagram: null,
  codeSeed: null,
  viewport: { x: 0, y: 0, zoom: 1 },
  theme: 'light',
  themeMode: 'system',
  appThemeId: 'xp-deep-petrol', // the platform's default brand (themes/brands.ts)
  appAccent: '#0e5f73',
  themeId: 'classic',
  canvas: DEFAULT_CANVAS,
  presentation: DEFAULT_PRESENTATION,
  customThemes: [],
  themesOpen: false,
  profile: null,
  onboarding: null,
  themesTab: 'canvas',
  shareOpen: false,
  cloudOpen: null,
  grid: true,
  minimap: true,
  presenting: null,
  presentStep: 0,
  buildHidden: [],
  animationsPaused: animationsPausedPref(),
  snap: false,
  smartGuides: true,
  dragPan: true,
  laser: DEFAULT_LASER,
  penMode: false,
  shapeRecognition: true,
  tool: 'selection',
  toolLocked: false,
  selectedIds: [],
  editingId: null,
  style: DEFAULT_STYLE,
  panel: null,
  libraryTab: null,
  partsSet: null,
  boardsOpen: false,
  styleSheet: false,
  boardsView: 'grid',
  helpOpen: false,
  helpTab: 'start',
  helpGuide: 'flowchart',
  tourStep: null,
  exportOpen: false,
  mermaidOpen: false,
  importOpen: null,
  templatesOpen: false,
  findOpen: false,
  paletteOpen: false,
  library: [],
  toasts: [],
  past: [],
  future: [],
  liveHistory: null,
  viewOnly: false,

  set: (partial) => set(partial),

  setTool: (tool) => set({ tool, selectedIds: tool === 'selection' ? get().selectedIds : [], editingId: null }),

  setViewport: (v) => set({ viewport: { ...get().viewport, ...v } }),

  zoomAt: (factor, screen) => {
    const { viewport } = get();
    const zoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, viewport.zoom * factor));
    const [sx, sy] = screen ?? [window.innerWidth / 2, window.innerHeight / 2];
    const wx = (sx - viewport.x) / viewport.zoom;
    const wy = (sy - viewport.y) / viewport.zoom;
    set({ viewport: { zoom, x: sx - wx * zoom, y: sy - wy * zoom } });
  },

  setElements: (elements) => set({ elements }),

  record: () => {
    // inside inOneStep: the step was marked when it began
    if (batching) return;
    if (historyDelegate) return historyDelegate.record();
    const { past, elements } = get();
    const last = past[past.length - 1];
    if (last === elements) return;
    set({ past: [...past.slice(-HISTORY_LIMIT + 1), elements], future: [] });
  },

  undo: () => {
    if (historyDelegate) return historyDelegate.undo();
    const { past, future, elements } = get();
    if (!past.length) return;
    const prev = past[past.length - 1];
    const ids = new Set(prev.map((e) => e.id));
    set({
      elements: prev,
      past: past.slice(0, -1),
      future: [elements, ...future],
      selectedIds: get().selectedIds.filter((id) => ids.has(id)),
      editingId: null,
    });
  },

  redo: () => {
    if (historyDelegate) return historyDelegate.redo();
    const { past, future, elements } = get();
    if (!future.length) return;
    const next = future[0];
    const ids = new Set(next.map((e) => e.id));
    set({
      elements: next,
      past: [...past, elements],
      future: future.slice(1),
      selectedIds: get().selectedIds.filter((id) => ids.has(id)),
      editingId: null,
    });
  },

  addElements: (els, select = true) => {
    get().record();
    const frames = els.filter((e) => e.type === 'frame');
    const rest = els.filter((e) => e.type !== 'frame');
    // frames keep creation order (it is the slide order) and sit before other elements
    const existing = get().elements;
    const elements = [...existing.filter((e) => e.type === 'frame'), ...frames, ...existing.filter((e) => e.type !== 'frame'), ...rest];
    set({ elements: updateBoundArrows(elements), selectedIds: select ? els.map((e) => e.id) : get().selectedIds });
  },

  updateElements: (ids, patch) => {
    const set_ = new Set(ids);
    let elements = get().elements.map((el) => {
      if (!set_.has(el.id)) return el;
      const p = typeof patch === 'function' ? patch(el) : patch;
      return fitTextElement(mutate(el, p));
    });
    elements = updateBoundArrows(elements, set_);
    set({ elements });
  },

  deleteElements: (ids) => {
    if (!ids.length) return;
    get().record();
    const del = new Set(ids);
    const all = get().elements;
    // also delete labels/arrows? keep arrows but unbind them
    const elements = keepDiagramCode(
      all.filter((e) => del.has(e.id)),
      all.filter((e) => !del.has(e.id)),
    )
      .map((e) => {
        if (!isLinear(e)) return e;
        const sb = e.startBinding && del.has(e.startBinding.elementId);
        const eb = e.endBinding && del.has(e.endBinding.elementId);
        return sb || eb ? mutate(e, { startBinding: sb ? null : e.startBinding, endBinding: eb ? null : e.endBinding }) : e;
      });
    set({ elements, selectedIds: get().selectedIds.filter((id) => !del.has(id)), editingId: null });
  },

  select: (ids) => set({ selectedIds: expandGroups(get().elements, ids) }),

  setStyle: (patch) => {
    const { selectedIds, style } = get();
    const next = { ...style, ...patch };
    // "no stroke" remembers the ink it replaces, for new labels and lines; a colour clears it
    if (patch.strokeColor === NO_STROKE) next.textColor = style.strokeColor === NO_STROKE ? style.textColor : style.strokeColor;
    else if (patch.strokeColor) delete next.textColor;
    set({ style: next });
    if (selectedIds.length) {
      get().record();
      get().updateElements(selectedIds, (el) => {
        const p: Partial<XElement> = { ...patch } as Partial<XElement>;
        delete p.textColor;
        if (!isLinear(el)) {
          delete p.startArrowhead;
          delete p.endArrowhead;
          delete p.routing;
        }
        if (p.strokeColor === NO_STROKE) {
          // lines, freehand, icons and text keep their stroke; the rest keep their label's ink
          if (!canHaveNoStroke(el.type)) delete p.strokeColor;
          else if (!el.textColor && el.strokeColor !== NO_STROKE) p.textColor = el.strokeColor;
        }
        return p;
      });
    }
  },

  duplicateSelected: () => {
    const { elements, selectedIds } = get();
    const sel = elements.filter((e) => selectedIds.includes(e.id));
    if (!sel.length) return;
    const copies = duplicateElements(sel);
    get().addElements(copies);
  },

  bringForward: (toFront) => {
    const { elements, selectedIds } = get();
    const sel = new Set(selectedIds);
    if (!sel.size) return;
    get().record();
    let arr = [...elements];
    if (toFront) arr = [...arr.filter((e) => !sel.has(e.id)), ...arr.filter((e) => sel.has(e.id))];
    else
      for (let i = arr.length - 2; i >= 0; i--)
        if (sel.has(arr[i].id) && !sel.has(arr[i + 1].id)) [arr[i], arr[i + 1]] = [arr[i + 1], arr[i]];
    set({ elements: arr });
  },

  sendBackward: (toBack) => {
    const { elements, selectedIds } = get();
    const sel = new Set(selectedIds);
    if (!sel.size) return;
    get().record();
    let arr = [...elements];
    if (toBack) arr = [...arr.filter((e) => sel.has(e.id)), ...arr.filter((e) => !sel.has(e.id))];
    else
      for (let i = 1; i < arr.length; i++)
        if (sel.has(arr[i].id) && !sel.has(arr[i - 1].id)) [arr[i], arr[i - 1]] = [arr[i - 1], arr[i]];
    set({ elements: arr });
  },

  group: () => {
    const { selectedIds } = get();
    if (selectedIds.length < 2) return;
    get().record();
    const gid = newId();
    get().updateElements(selectedIds, (el) => ({ groupIds: [...el.groupIds, gid] }));
  },

  ungroup: () => {
    const { selectedIds, elements } = get();
    const sel = elements.filter((e) => selectedIds.includes(e.id) && e.groupIds.length);
    if (!sel.length) return;
    get().record();
    get().updateElements(
      sel.map((e) => e.id),
      (el) => ({ groupIds: el.groupIds.slice(0, -1) }),
    );
  },

  align: (mode) => {
    const { selectedIds, elements } = get();
    const sel = elements.filter((e) => selectedIds.includes(e.id));
    const b = getCommonBounds(sel);
    if (!b || sel.length < 2) return;
    get().record();
    get().updateElements(selectedIds, (el) => {
      const eb = getCommonBounds([el])!;
      switch (mode) {
        case 'left': return { x: el.x + (b.minX - eb.minX) };
        case 'right': return { x: el.x + (b.maxX - eb.maxX) };
        case 'hcenter': return { x: el.x + ((b.minX + b.maxX) / 2 - (eb.minX + eb.maxX) / 2) };
        case 'top': return { y: el.y + (b.minY - eb.minY) };
        case 'bottom': return { y: el.y + (b.maxY - eb.maxY) };
        case 'vcenter': return { y: el.y + ((b.minY + b.maxY) / 2 - (eb.minY + eb.maxY) / 2) };
      }
    });
  },

  distribute: (axis) => {
    const { selectedIds, elements } = get();
    const sel = elements.filter((e) => selectedIds.includes(e.id));
    if (sel.length < 3) return;
    get().record();
    const items = sel.map((e) => ({ e, b: getCommonBounds([e])! }));
    items.sort((a, b) => (axis === 'h' ? a.b.minX - b.b.minX : a.b.minY - b.b.minY));
    const size = (i: (typeof items)[0]) => (axis === 'h' ? i.b.maxX - i.b.minX : i.b.maxY - i.b.minY);
    const first = items[0].b;
    const last = items[items.length - 1].b;
    const span = axis === 'h' ? last.maxX - first.minX : last.maxY - first.minY;
    const gap = (span - items.reduce((s, i) => s + size(i), 0)) / (items.length - 1);
    let cursor = axis === 'h' ? first.minX : first.minY;
    const moves = new Map<string, number>();
    items.forEach((i) => {
      moves.set(i.e.id, cursor - (axis === 'h' ? i.b.minX : i.b.minY));
      cursor += size(i) + gap;
    });
    get().updateElements(selectedIds, (el) => (axis === 'h' ? { x: el.x + moves.get(el.id)! } : { y: el.y + moves.get(el.id)! }));
  },

  toggleLock: () => {
    const { selectedIds, elements } = get();
    const sel = elements.filter((e) => selectedIds.includes(e.id));
    if (!sel.length) return;
    get().record();
    const lock = !sel.every((e) => e.locked);
    get().updateElements(selectedIds, { locked: lock });
  },

  flipDirection: () => {
    const { selectedIds, elements } = get();
    const sel = new Set(selectedIds);
    const ids = new Set(elements.filter((e) => sel.has(e.id) && isLinear(e) && !e.locked).map((e) => e.id));
    if (!ids.size) return;
    get().record();
    // the reversed points are the route as drawn: not re-routed, so an elbow keeps its bends
    set({ elements: elements.map((e) => (ids.has(e.id) ? mutate(e, flipLinear(e)) : e)) });
  },

  toast: (message, kind = 'info') => {
    const t = { id: newId(), message, kind };
    set({ toasts: [...get().toasts, t] });
    // errors stay up longer so there's time to read them (they're also announced as alerts)
    setTimeout(() => set({ toasts: get().toasts.filter((x) => x.id !== t.id) }), kind === 'error' ? 8000 : 3500);
  },
})));

export const screenToWorld = (sx: number, sy: number, v: Viewport): [number, number] => [(sx - v.x) / v.zoom, (sy - v.y) / v.zoom];
export const worldToScreen = (wx: number, wy: number, v: Viewport): [number, number] => [wx * v.zoom + v.x, wy * v.zoom + v.y];

// The store holds the open board and the board list. A hot swap would leave a fresh, empty store behind
// (no board open, an empty board list, nothing saved), so a change here reloads the page instead.
if (import.meta.hot) import.meta.hot.accept(() => location.reload());
