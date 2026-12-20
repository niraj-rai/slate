import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Point, StyleDefaults, XElement } from '../types';
import { useStore, screenToWorld, expandGroups } from '../store/store';
import { interaction as interactionFlag, createBoard } from '../store/boards';
import { ElementView } from '../render/ElementView';
import { useCopilotDraft } from '../ai/draft';
import { ANIMATION_CSS } from '../lib/animation';
import { liveCamera } from '../lib/presentation';
import { NO_STROKE, absolutePoints, createElement, duplicateElements, fitTextElement, isLinear, mutate, normalizeLinear, styleInk } from '../lib/element';
import {
  ANCHORS,
  anchorTarget,
  bindingAt,
  boundsContain,
  boundsIntersect,
  nearestAnchor,
  dist,
  findBindTarget,
  getCommonBounds,
  getElementBounds,
  hitTest,
  rotate,
  snap,
  updateBoundArrows,
  type Bounds,
} from '../lib/geometry';
import { GRID_SIZE, HANDLE_SIZE, MAX_ZOOM, MIN_ZOOM } from '../lib/constants';
import { SelectionOverlay } from './SelectionOverlay';
import { getTransformHandles, type HandleType } from './handles';
import { TextEditor } from './TextEditor';
import { setPendingFocus } from './richEditing';
import { TableHandles } from './TableHandles';
import { tableCellAt } from './tableCells';
import { placeLegend } from '../lib/legendActions';
import { legendItemAt } from '../render/legendLayout';
import { openLegendEditor } from '../ui/legendEditorControl';
import { CanvasBackground } from './CanvasBackground';
import { QuickConnect, QuickToolbar } from './QuickConnect';
import { useAppPalette } from '../themes/useAppPalette';
import { activeTheme } from '../themes/apply';
import { luminance } from '../themes/themes';
import { insertElementsAt, insertIcon, insertImageFile, parseXDrawFile } from '../lib/insert';
import { readImageSource } from '../lib/sourceImage';
import { findPart } from '../parts/sets';
import { placePart } from '../parts/place';
import { parseExcalidrawJSON } from '../lib/excalidraw';
import { openExcalidrawScene } from '../store/importExcalidraw';
import { readDrawioFile } from '../lib/drawio';
import { openDrawioDiagram } from '../store/importDrawio';
import { applyCode } from '../dsl/apply';
import { safeLink } from '../lib/safe';
import { FollowFrame, LiveLasers, LiveOverlay } from '../ui/Live';
import { setLivePointer } from '../collab/controller';
import { t, useLanguage } from '../i18n';
import { canvasHelp, onCanvasKeyDown } from '../a11y/canvasA11y';
import { IS_MAC } from '../lib/keys';
import { rotateElements, rotationCenter, snapAngle, toDegrees, turnsByPoints } from '../lib/rotation';
import { ContextMenu, type ContextMenuState } from './ContextMenu';
import { buildContextMenu } from './contextMenuModel';
import { clearLaser, laserDown, laserMove, laserUp, pruneLaser, useLaserClock, useLaserTrail } from './laserTrail';
import { LaserStrokes } from './LaserStrokes';
import { trailAnimating } from '../lib/laser';
import { LONG_PRESS_MS, LONG_PRESS_SLOP, SNAP_HOLD_MS, fingerPans, handleSlop, holdSlop, isMacSecondaryClick, longPressTool, movedBeyond, toggleInSelection, togglesSelection } from './gestures';
import { inkToShape, snapsOnLift, tidyStroke } from '../lib/inkToShape';
import { announce } from '../a11y/announce';
import { DISTANCE_REACH, SNAP_REACH, guideTargets, guidesFor, nearView, shiftBounds, snapMove, snapResize, viewBounds, type Guide, type GuideTarget } from '../lib/smartGuides';
import { SmartGuides } from './SmartGuides';
import { kindName } from '../a11y/canvasA11y';

type Interaction =
  | { kind: 'none' }
  | {
      kind: 'pan';
      start: Point;
      vx: number;
      vy: number;
      /** past the click threshold: a pan, not a click */
      moved: boolean;
      /** started on empty canvas with the Select tool: a click without moving clears the selection */
      clearOnClick: boolean;
      touch: boolean;
      /** a right-button press: released without moving, it opens the context menu */
      menu: boolean;
      /** recent pointer velocity in px/ms, for the glide after a touch pan */
      vel: Point;
      last: { x: number; y: number; t: number };
    }
  | { kind: 'pinch'; dist: number; mid: Point; vx: number; vy: number; zoom: number }
  | { kind: 'create'; id: string; origin: Point; /** smart-guide targets, gathered once per press */ targets?: GuideTarget[] }
  | { kind: 'linear'; id: string; origin: Point }
  | { kind: 'freedraw'; id: string }
  /** the stroke snapped to a shape while the pointer is still down: the rest of the press does nothing */
  | { kind: 'snapped' }
  | {
      kind: 'move';
      start: Point;
      originals: Map<string, XElement>;
      recorded: boolean;
      /** Alt-drag: the originals are fresh copies */
      copied: boolean;
      /** the bounds of everything moving, where it started */
      box: Bounds;
      targets?: GuideTarget[];
    }
  | { kind: 'resize'; handle: HandleType; start: Point; originals: Map<string, XElement>; bounds: Bounds; recorded: boolean; targets?: GuideTarget[] }
  | {
      kind: 'rotate';
      center: Point;
      startAngle: number;
      originals: Map<string, XElement>;
      /** one shape turning around its own centre: Shift snaps its angle, not just the turn */
      single: XElement | null;
      recorded: boolean;
    }
  | { kind: 'marquee'; start: Point; base: string[]; before: string[] }
  | { kind: 'erase'; ids: Set<string> }
  | { kind: 'point'; id: string; index: number; recorded: boolean; original: XElement; end?: 'start' | 'end' }
  | { kind: 'laser' };

const SNAP_ANGLE = Math.PI / 12;
/** How long the snap highlight shows (the CSS animations in index.css run within it). */
const SNAP_FX_MS = 600;
/** Pointer travel (screen px) before a press on a shape starts moving it; more for a finger, so a long press doesn't nudge it. */
const MOVE_THRESHOLD: Record<string, number> = { touch: 6, pen: 3 };
/** Distance from the viewport edge (px) where dragging scrolls the canvas, and the top speed (px per frame). */
const EDGE = 40;
const EDGE_SPEED = 16;
/** Pointer travel (px) before a press on empty canvas counts as a drag instead of a click. */
const DRAG_THRESHOLD = 3;
const AUTO_PAN_KINDS = new Set<Interaction['kind']>(['create', 'linear', 'move', 'resize', 'marquee', 'point']);

/** The parts of a pointer event that move handling reads, so edge auto-pan can replay the last one. */
type MoveEvent = { clientX: number; clientY: number; shiftKey: boolean; metaKey?: boolean; ctrlKey?: boolean; pointerType: string; pressure: number; timeStamp: number; pointerId?: number };

/** Holding ⌘ (Ctrl off a Mac) while dragging places freely: no smart guides, no grid. */
const placesFreely = (e: { metaKey?: boolean; ctrlKey?: boolean }) => !!(IS_MAC ? e.metaKey : e.ctrlKey);

function orderForRender(elements: XElement[]) {
  return [...elements.filter((e) => e.type === 'frame'), ...elements.filter((e) => e.type !== 'frame')];
}

export function Canvas() {
  // re-render the canvas's accessible name and instructions when the language changes
  useLanguage();
  const elements = useStore((s) => s.elements);
  const viewport = useStore((s) => s.viewport);
  const tool = useStore((s) => s.tool);
  const selectedIds = useStore((s) => s.selectedIds);
  const editingId = useStore((s) => s.editingId);
  const theme = useStore((s) => s.theme);
  const grid = useStore((s) => s.grid);
  const canvasStyle = useStore((s) => s.canvas);
  const sel = useAppPalette().selection;
  const presenting = useStore((s) => s.presenting !== null);
  const viewOnly = useStore((s) => s.viewOnly);
  const boardId = useStore((s) => s.boardId);
  const animationsPaused = useStore((s) => s.animationsPaused);
  const buildHidden = useStore((s) => s.buildHidden);
  const hiddenSet = useMemo(() => new Set(buildHidden), [buildHidden]);
  const sceneRef = useRef<SVGSVGElement>(null);

  const containerRef = useRef<HTMLDivElement>(null);
  const action = useRef<Interaction>({ kind: 'none' });
  const spaceDown = useRef(false);
  // active touch points (screen coordinates), for two-finger pinch and pan
  const touches = useRef(new Map<number, Point>());
  // pens touching the screen: while one is down, fingers and palms are ignored
  const pens = useRef(new Set<number>());
  // the pointer driving the current interaction; other pointers (a resting palm, a second pen) don't steer it
  const actionPointer = useRef<number | null>(null);
  const longPress = useRef<{ timer: number; at: Point; pointerId: number } | null>(null);
  // shape recognition: the pen stroke being held still at its end, and where (screen px)
  const hold = useRef<{ timer: number; at: Point; pointerType: string } | null>(null);
  // the moment a stroke snaps to a shape: the ink fading out and the shape lighting up
  const [snapFx, setSnapFx] = useState<{ ink: XElement; shape: XElement } | null>(null);
  const snapFxTimer = useRef(0);
  const [menu, setMenu] = useState<ContextMenuState | null>(null);
  // the angle shown next to the pointer while rotating (container coordinates)
  const [readout, setReadout] = useState<{ x: number; y: number; deg: number; touch: boolean } | null>(null);
  // where the current press started, and the latest move (replayed while edge auto-panning)
  const downAt = useRef<Point>([0, 0]);
  const lastMove = useRef<MoveEvent | null>(null);
  const moveRef = useRef<(e: MoveEvent) => void>(() => {});
  const autoPanFrame = useRef(0);
  const glideFrame = useRef(0);
  const [panning, setPanning] = useState(false);
  const [marquee, setMarquee] = useState<Bounds | null>(null);
  // smart guides for the shape being moved, resized or drawn
  const [guides, setGuides] = useState<Guide[]>([]);
  const showGuides = (next: Guide[]) => setGuides((cur) => (cur.length || next.length ? next : cur));
  // shape an arrow end would attach to, and the connection point it would snap to
  const [bindTarget, setBindTarget] = useState<{ id: string; anchor: Point | null } | null>(null);
  const hoverBind = (target: XElement | null, p: Point) =>
    setBindTarget(target ? { id: target.id, anchor: nearestAnchor(target, p, 16 / useStore.getState().viewport.zoom) } : null);
  // switching tools clears the hint
  const [hintTool, setHintTool] = useState(tool);
  if (hintTool !== tool) {
    setHintTool(tool);
    setBindTarget(null);
  }
  const [erasing, setErasing] = useState<Set<string>>(new Set());
  const laser = useLaserTrail((s) => s.trail);
  const laserPrefs = useStore((s) => s.laser);
  const [cursor, setCursor] = useState<string>('default');
  const [spacePan, setSpacePan] = useState(false);

  const ordered = useMemo(() => orderForRender(elements), [elements]);

  // travelling dots are SVG motion, which CSS can't pause: pause the scene's clock instead
  useEffect(() => {
    const svg = sceneRef.current;
    if (!svg?.pauseAnimations) return;
    if (animationsPaused) svg.pauseAnimations();
    else svg.unpauseAnimations();
  }, [animationsPaused]);

  // Space-to-pan
  useEffect(() => {
    // pressing or letting go of the free-placement key mid-drag takes effect without moving
    const replay = (e: KeyboardEvent) => {
      if (e.key !== 'Meta' && e.key !== 'Control') return;
      const last = lastMove.current;
      const kind = action.current.kind;
      if (last && (kind === 'move' || kind === 'resize' || kind === 'create')) moveRef.current({ ...last, metaKey: e.metaKey, ctrlKey: e.ctrlKey });
    };
    const down = (e: KeyboardEvent) => {
      replay(e);
      if (e.code === 'Space' && !(e.target as HTMLElement).closest('input,textarea,[contenteditable]')) {
        spaceDown.current = true;
        setSpacePan(true);
        setCursor('grab');
      }
    };
    const up = (e: KeyboardEvent) => {
      replay(e);
      if (e.code === 'Space') {
        spaceDown.current = false;
        setSpacePan(false);
        setCursor('default');
      }
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  }, []);

  // Wheel: pan, ctrl/cmd+wheel or pinch: zoom
  useEffect(() => {
    const el = containerRef.current!;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      cancelAnimationFrame(glideFrame.current);
      const s = useStore.getState();
      if (s.presenting !== null) return;
      if (e.ctrlKey || e.metaKey) {
        const factor = Math.exp(-e.deltaY * (e.deltaMode === 1 ? 0.05 : 0.01));
        s.zoomAt(factor, [e.clientX, e.clientY]);
      } else {
        const dx = e.shiftKey && !e.deltaX ? e.deltaY : e.deltaX;
        const dy = e.shiftKey && !e.deltaX ? 0 : e.deltaY;
        s.setViewport({ x: s.viewport.x - dx, y: s.viewport.y - dy });
      }
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, []);

  // Laser trail fade (a trail held until cleared needs no clock)
  const laserNow = useLaserClock(trailAnimating(laser, laserPrefs.duration));
  useEffect(() => pruneLaser(laserPrefs.duration), [laserNow, laserPrefs.duration]);
  // a new board starts without the last one's trail
  useEffect(() => clearLaser(), [boardId]);
  useEffect(
    () => () => {
      window.clearTimeout(hold.current?.timer);
      window.clearTimeout(snapFxTimer.current);
    },
    [],
  );

  const toWorld = (e: { clientX: number; clientY: number }): Point => screenToWorld(e.clientX, e.clientY, useStore.getState().viewport);

  const hitAt = (p: Point): XElement | null => {
    const { elements, viewport } = useStore.getState();
    const ord = orderForRender(elements);
    for (let i = ord.length - 1; i >= 0; i--) if (hitTest(ord[i], p, 6 / viewport.zoom)) return ord[i];
    return null;
  };

  /** The link on text under the pointer, if any (the scene draws each linked run's box). */
  const textLinkAt = (x: number, y: number): string | null => {
    for (const n of document.elementsFromPoint(x, y)) {
      if (!n.closest('svg.scene')) continue;
      const a = n.closest('[data-href]');
      if (a) return safeLink(a.getAttribute('data-href'));
    }
    return null;
  };

  /** Topmost element whose link badge (top-right corner) is under the pointer. */
  const linkBadgeAt = (p: Point, zoom: number): XElement | null => {
    const els = orderForRender(useStore.getState().elements);
    for (let i = els.length - 1; i >= 0; i--) {
      const el = els[i];
      if (!el.link) continue;
      const b = getElementBounds(el);
      if (dist(p, [b.maxX, b.minY]) < 12 / zoom) return el;
    }
    return null;
  };

  const maybeSnap = (p: Point): Point => (useStore.getState().snap ? [snap(p[0], GRID_SIZE), snap(p[1], GRID_SIZE)] : p);

  /**
   * Smart guides for this drag: the shapes near the view to line up with (gathered once per press,
   * leaving out the ones being dragged), the pull in board units for this pointer, and how close
   * counts as lined up. Null when smart guides are off or ⌘/Ctrl is held.
   */
  const guideContext = (holder: { targets?: GuideTarget[] }, dragging: Iterable<string>, e: { pointerType: string; metaKey?: boolean; ctrlKey?: boolean }) => {
    const s = useStore.getState();
    if (!s.smartGuides || placesFreely(e)) return null;
    holder.targets ??= guideTargets(s.elements, new Set(dragging));
    const r = containerRef.current?.getBoundingClientRect();
    const z = s.viewport.zoom;
    const view = viewBounds(r?.width || window.innerWidth, r?.height || window.innerHeight, s.viewport);
    return { targets: nearView(holder.targets, view).map((t) => t.b), reach: (SNAP_REACH[e.pointerType] ?? SNAP_REACH.mouse) / z, eps: 0.5 / z, distances: DISTANCE_REACH / z };
  };

  /** Where a new shape starts: on a nearby shape's edge or centre line, else on the grid when that's on. */
  const placeStart = (p: Point, e: { pointerType: string; metaKey?: boolean; ctrlKey?: boolean }, holder: { targets?: GuideTarget[] }): Point => {
    const g = guideContext(holder, [], e);
    const r = g ? snapMove({ minX: p[0], minY: p[1], maxX: p[0], maxY: p[1] }, g.targets, g.reach, { spacing: false }) : null;
    const q: Point = r ? [p[0] + r.dx, p[1] + r.dy] : p;
    if (!useStore.getState().snap || placesFreely(e)) return q;
    return [r?.snappedX ? q[0] : snap(q[0], GRID_SIZE), r?.snappedY ? q[1] : snap(q[1], GRID_SIZE)];
  };

  /** Elements fully inside the given frames (moved together with the frame). */
  const frameChildren = (frames: XElement[], all: XElement[]) => {
    const out: XElement[] = [];
    frames.forEach((f) => {
      const fb = getElementBounds(f);
      all.forEach((e) => {
        if (e.id !== f.id && e.type !== 'frame' && boundsContain(fb, getElementBounds(e))) out.push(e);
      });
    });
    return out;
  };

  /** fromTop: a note's top edge is being dragged, so a note that grows to fit its text grows upwards, keeping its bottom edge put. */
  const replace = (updates: Map<string, Partial<XElement>>, changed?: Set<string>, fromTop = false) => {
    const s = useStore.getState();
    let next = s.elements.map((el) => {
      if (!updates.has(el.id)) return el;
      const moved = mutate(el, updates.get(el.id)!);
      const fit = fitTextElement(moved);
      return fromTop && fit.type === 'sticky' && fit.height > moved.height ? { ...fit, y: moved.y - (fit.height - moved.height) } : fit;
    });
    next = updateBoundArrows(next, changed ?? new Set(updates.keys()));
    s.setElements(next);
  };

  const startPan = (x: number, y: number, opts: { touch: boolean; clearOnClick?: boolean; moved?: boolean; menu?: boolean }) => {
    const { viewport } = useStore.getState();
    action.current = {
      kind: 'pan',
      start: [x, y],
      vx: viewport.x,
      vy: viewport.y,
      moved: opts.moved ?? false,
      clearOnClick: opts.clearOnClick ?? false,
      touch: opts.touch,
      menu: opts.menu ?? false,
      vel: [0, 0],
      last: { x, y, t: performance.now() },
    };
    setPanning(true);
  };

  const startPinch = () => {
    const [a, b] = [...touches.current.values()];
    const { viewport } = useStore.getState();
    action.current = { kind: 'pinch', dist: Math.max(1, dist(a, b)), mid: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], vx: viewport.x, vy: viewport.y, zoom: viewport.zoom };
    setPanning(false);
  };

  /**
   * Undoes whatever the current press has done so far, leaving the board as it was before it:
   * a second finger turns the gesture into pinch/pan, a pen takes over from a palm, or a long press
   * opens the context menu.
   */
  const revertAction = () => {
    const a = action.current;
    const s = useStore.getState();
    // the step recorded at the start of the press, now empty
    const dropStep = () => {
      const now = useStore.getState();
      if (!now.liveHistory && now.past.length) now.set({ past: now.past.slice(0, -1) });
    };
    const restore = (originals: Map<string, XElement>) => {
      const now = useStore.getState();
      now.setElements(updateBoundArrows(now.elements.map((x) => originals.get(x.id) ?? x), new Set(originals.keys())));
    };
    cancelHold();
    switch (a.kind) {
      case 'create':
      case 'linear':
      case 'freedraw':
        s.setElements(s.elements.filter((x) => x.id !== a.id));
        dropStep();
        break;
      case 'move':
        if (a.copied) {
          // Alt-drag made copies: take them away again
          const ids = new Set(a.originals.keys());
          s.set({ elements: s.elements.filter((x) => !ids.has(x.id)), selectedIds: s.selectedIds.filter((id) => !ids.has(id)) });
          dropStep();
        } else if (a.recorded) {
          restore(a.originals);
          dropStep();
        }
        break;
      case 'resize':
      case 'rotate':
        if (a.recorded) {
          restore(a.originals);
          dropStep();
        }
        break;
      case 'point':
        if (a.recorded) {
          restore(new Map([[a.id, a.original]]));
          dropStep();
        }
        break;
      case 'marquee':
        s.set({ selectedIds: a.before });
        break;
      case 'erase':
        setErasing(new Set());
        break;
    }
    action.current = { kind: 'none' };
    cancelAnimationFrame(autoPanFrame.current);
    autoPanFrame.current = 0;
    lastMove.current = null;
    setMarquee(null);
    showGuides([]);
    setBindTarget(null);
    setReadout(null);
    setPanning(false);
  };

  const cancelLongPress = () => {
    if (longPress.current) window.clearTimeout(longPress.current.timer);
    longPress.current = null;
  };

  /**
   * Shape recognition. A pen stroke held still at its end for a moment snaps to the shape it looks
   * like, whatever it is; every move past the slop starts the wait again. Lifting without holding
   * snaps it too when it is clearly a drawn shape (a box, circle, diamond, triangle or arrow of some
   * size); small marks and plain lines stay ink, so handwriting isn't turned into shapes.
   */
  const armHold = (e: { clientX: number; clientY: number; pointerType: string }) => {
    cancelHold();
    if (!useStore.getState().shapeRecognition) return;
    hold.current = { timer: window.setTimeout(snapStroke, SNAP_HOLD_MS), at: [e.clientX, e.clientY], pointerType: e.pointerType };
  };
  const cancelHold = () => {
    if (hold.current) window.clearTimeout(hold.current.timer);
    hold.current = null;
  };
  /** The stroke has been held still: if it looks like a shape it becomes that shape, and one Undo brings the ink back. */
  const snapStroke = () => {
    const pointerType = hold.current?.pointerType;
    hold.current = null;
    const a = action.current;
    if (a.kind !== 'freedraw') return;
    // not a shape: the ink stays, and drawing on starts the wait again
    if (snapInk(a.id, pointerType, false)) action.current = { kind: 'snapped' };
  };
  /** Turns the pen stroke `id` into the shape it looks like, as one undo step; false (ink kept) when it isn't one. */
  const snapInk = (id: string, pointerType: string | undefined, onLift: boolean): boolean => {
    const s = useStore.getState();
    if (!s.shapeRecognition) return false;
    const drawn = s.elements.find((x) => x.id === id);
    if (!drawn) return false;
    const ink = tidyStroke(drawn);
    const shape = inkToShape(ink, { style: s.style, elements: s.elements, zoom: s.viewport.zoom });
    if (!shape || (onLift && !snapsOnLift(shape, s.viewport.zoom))) return false;
    // the undo step: the board with the ink as drawn
    s.setElements(s.elements.map((x) => (x.id === ink.id ? ink : x)));
    useStore.getState().record();
    const now = useStore.getState();
    now.setElements(updateBoundArrows(now.elements.map((x) => (x.id === ink.id ? shape : x)), new Set([shape.id])));
    if (pointerType !== 'mouse') navigator.vibrate?.(10);
    announce(t('canvas.shapeRecognised', { kind: kindName(shape) }));
    window.clearTimeout(snapFxTimer.current);
    setSnapFx({ ink, shape });
    snapFxTimer.current = window.setTimeout(() => setSnapFx(null), SNAP_FX_MS);
    return true;
  };

  /** Opens the context menu at a screen point, for the selection or for the empty canvas. */
  const openMenu = (client: Point, world: Point) => {
    const s = useStore.getState();
    const target = s.selectedIds.length ? 'selection' : 'canvas';
    setMenu({ at: client, world, entries: buildContextMenu(target, s), label: t(target === 'selection' ? 'canvas.menuSelection' : 'canvas.menuCanvas') });
  };

  /** Right-click or long press at a point: a shape there is selected first (unless it already is), empty canvas clears the selection. */
  const menuAt = (client: Point) => {
    const s = useStore.getState();
    const world = screenToWorld(client[0], client[1], s.viewport);
    const hit = hitAt(world);
    if (hit) {
      if (s.tool !== 'selection') s.set({ tool: 'selection', editingId: null });
      if (!s.selectedIds.includes(hit.id)) useStore.getState().select([hit.id]);
    } else if (s.selectedIds.length) s.set({ selectedIds: [] });
    openMenu(client, world);
  };

  /** The Menu key or Shift+F10: the menu opens over the selection, or the middle of the view. */
  const menuFromKeyboard = () => {
    const s = useStore.getState();
    const r = containerRef.current!.getBoundingClientRect();
    const b = getCommonBounds(s.elements.filter((x) => s.selectedIds.includes(x.id)));
    const world: Point = b ? [(b.minX + b.maxX) / 2, (b.minY + b.maxY) / 2] : screenToWorld(r.left + r.width / 2, r.top + r.height / 2, s.viewport);
    const client: Point = [world[0] * s.viewport.zoom + s.viewport.x, world[1] * s.viewport.zoom + s.viewport.y];
    openMenu([Math.min(Math.max(client[0], r.left), r.right), Math.min(Math.max(client[1], r.top), r.bottom)], world);
  };

  const closeMenu = useCallback((refocus: boolean) => {
    setMenu(null);
    if (refocus) containerRef.current?.focus({ preventScroll: true });
  }, []);

  /** A touch or pen held still on the Select or Hand tool opens the context menu, instead of dragging or box-selecting. */
  const startLongPress = (e: React.PointerEvent) => {
    cancelLongPress();
    const s = useStore.getState();
    if (e.pointerType === 'mouse' || !longPressTool(s.tool) || s.presenting !== null) return;
    const at: Point = [e.clientX, e.clientY];
    const timer = window.setTimeout(() => {
      longPress.current = null;
      const a = action.current;
      if (a.kind !== 'move' && a.kind !== 'pan' && a.kind !== 'marquee' && a.kind !== 'none') return;
      if (a.kind === 'pan' && a.moved) return;
      revertAction();
      // the lift that follows belongs to the menu now: it must not click, pan or select
      interactionFlag.active = false;
      navigator.vibrate?.(10);
      menuAt(at);
    }, LONG_PRESS_MS);
    longPress.current = { timer, at, pointerId: e.pointerId };
  };

  /** After a flick on a touch screen the board keeps moving briefly and slows to a stop. */
  const glide = ([vx, vy]: Point) => {
    if (Math.hypot(vx, vy) < 0.15) return;
    let t = performance.now();
    const step = (now: number) => {
      const dt = Math.min(48, now - t);
      t = now;
      const s = useStore.getState();
      s.setViewport({ x: s.viewport.x + vx * dt, y: s.viewport.y + vy * dt });
      const friction = Math.pow(0.94, dt / 16);
      vx *= friction;
      vy *= friction;
      if (Math.hypot(vx, vy) > 0.02) glideFrame.current = requestAnimationFrame(step);
    };
    glideFrame.current = requestAnimationFrame(step);
  };

  /** While dragging near the viewport edge, scroll the canvas and replay the move at the new position. */
  const autoPanStep = () => {
    autoPanFrame.current = 0;
    const ev = lastMove.current;
    const el = containerRef.current;
    if (!ev || !el || !AUTO_PAN_KINDS.has(action.current.kind)) return;
    const r = el.getBoundingClientRect();
    const push = (d: number) => (d < EDGE ? Math.ceil(((EDGE - Math.max(d, 0)) / EDGE) * EDGE_SPEED) : 0);
    const dx = push(ev.clientX - r.left) - push(r.right - ev.clientX);
    const dy = push(ev.clientY - r.top) - push(r.bottom - ev.clientY);
    if (!dx && !dy) return;
    const s = useStore.getState();
    s.setViewport({ x: s.viewport.x + dx, y: s.viewport.y + dy });
    onPointerMove(ev);
  };

  const onPointerDown = (e: React.PointerEvent) => {
    cancelAnimationFrame(glideFrame.current);
    const s = useStore.getState();
    if (e.pointerType === 'pen') {
      pens.current.add(e.pointerId);
      // the first pen touch: from now on the pen draws and a single finger pans
      if (!s.penMode) {
        s.set({ penMode: true });
        s.toast(t('canvas.penModeOn'));
      }
      // a palm or finger landed first: drop what it started, the pen takes over
      if (touches.current.size) {
        cancelLongPress();
        revertAction();
        touches.current.clear();
        interactionFlag.active = false;
      }
    }
    if (e.pointerType === 'touch') {
      // a palm or fingers resting on the screen while the pen writes
      if (pens.current.size) return;
      touches.current.set(e.pointerId, [e.clientX, e.clientY]);
      if (touches.current.size > 2) return;
      if (touches.current.size === 2 && s.presenting === null) {
        // a second finger: two-finger pan and pinch-zoom with any tool, and whatever the first
        // finger started (a stroke, a shape, a move) is undone rather than left half-made
        cancelLongPress();
        containerRef.current?.setPointerCapture?.(e.pointerId);
        revertAction();
        startPinch();
        actionPointer.current = null;
        interactionFlag.active = true;
        return;
      }
    }
    if (e.button === 2 && s.presenting !== null) return;
    actionPointer.current = e.pointerId;
    downAt.current = [e.clientX, e.clientY];
    if (s.editingId) {
      s.set({ editingId: null });
    }
    (e.target as Element).setPointerCapture?.(e.pointerId);
    interactionFlag.active = true;
    const p = toWorld(e);

    if (s.presenting !== null) {
      // presenting: the pointer is only a laser
      laserDown(p);
      action.current = { kind: 'laser' };
      return;
    }

    // Ctrl-click on a Mac is a right-click
    if (isMacSecondaryClick(e, IS_MAC)) {
      action.current = { kind: 'none' };
      interactionFlag.active = false;
      menuAt([e.clientX, e.clientY]);
      return;
    }

    // a touch or pen held still opens the context menu (Select and Hand tools)
    startLongPress(e);

    // middle or right button, Space, or the Hand tool: pan with any tool; in pen mode a finger pans too
    if (e.button === 1 || e.button === 2 || spaceDown.current || s.tool === 'hand' || (e.pointerType === 'touch' && fingerPans(s.tool, s.penMode))) {
      startPan(e.clientX, e.clientY, { touch: e.pointerType === 'touch', moved: e.pointerType === 'mouse' && e.button !== 2, menu: e.button === 2 });
      return;
    }

    switch (s.tool) {
      case 'selection': {
        const zoom = s.viewport.zoom;
        const reach = (HANDLE_SIZE + handleSlop(e.pointerType)) / zoom;
        const selected = s.elements.filter((x) => s.selectedIds.includes(x.id));
        // linear point handles
        if (selected.length === 1 && isLinear(selected[0]) && !selected[0].locked) {
          const el = selected[0];
          const pts = absolutePoints(el);
          // elbow connectors are routed automatically: only their two ends can be dragged
          const idx = pts.findIndex((pt, i) => (el.routing !== 'elbow' || i === 0 || i === pts.length - 1) && dist(pt, p) < reach);
          if (idx >= 0) {
            action.current = { kind: 'point', id: el.id, index: idx, recorded: false, original: el, end: idx === 0 ? 'start' : idx === pts.length - 1 ? 'end' : undefined };
            return;
          }
          if (el.routing !== 'elbow') {
            for (let i = 1; i < pts.length; i++) {
              const mid: Point = [(pts[i - 1][0] + pts[i][0]) / 2, (pts[i - 1][1] + pts[i][1]) / 2];
              if (dist(mid, p) < reach) {
                s.record();
                pts.splice(i, 0, mid);
                replace(new Map([[el.id, normalizeLinear(el, pts)]]));
                action.current = { kind: 'point', id: el.id, index: i, recorded: true, original: el };
                return;
              }
            }
          }
        }
        // transform handles
        const unlocked = selected.filter((x) => !x.locked);
        if (unlocked.length && unlocked.length === selected.length) {
          // the nearest handle in reach (a finger's reach can cover two)
          const h = getTransformHandles(selected, zoom)
            .map((hd) => ({ hd, d: dist(hd.p, p) }))
            .filter((x) => x.d < reach)
            .sort((x, y) => x.d - y.d)[0]?.hd;
          if (h) {
            cancelLongPress();
            if (h.type === 'rotation') {
              const c = rotationCenter(selected);
              action.current = {
                kind: 'rotate',
                center: c,
                startAngle: Math.atan2(p[1] - c[1], p[0] - c[0]),
                originals: new Map(selected.map((x) => [x.id, x])),
                single: selected.length === 1 && !turnsByPoints(selected[0]) ? selected[0] : null,
                recorded: false,
              };
              setCursor('grabbing');
            } else {
              const originals = new Map(selected.map((x) => [x.id, x]));
              action.current = { kind: 'resize', handle: h.type, start: p, originals, bounds: getCommonBounds(selected)!, recorded: false };
            }
            return;
          }
        }
        const hit = hitAt(p);
        // links on text: Cmd/Ctrl+click them (just click, on a board only to look at)
        const textLink = e.metaKey || e.ctrlKey || s.viewOnly ? textLinkAt(e.clientX, e.clientY) : null;
        // element links: click the link badge, or Cmd/Ctrl+click the element
        const linked = linkBadgeAt(p, s.viewport.zoom) ?? (hit?.link && (e.metaKey || e.ctrlKey) ? hit : null);
        const href = textLink ?? safeLink(linked?.link);
        if (href) {
          window.open(href, '_blank', 'noopener,noreferrer');
          action.current = { kind: 'none' };
          interactionFlag.active = false;
          return;
        }
        if (hit) {
          let ids = s.selectedIds;
          if (togglesSelection(e, IS_MAC)) {
            // Shift-click, or ⌘-click (Ctrl-click off a Mac), adds the shape or takes it out of the selection
            ids = toggleInSelection(ids, hit.id, s.elements);
            s.set({ selectedIds: ids });
            if (!ids.includes(hit.id)) {
              // taken out: nothing to drag
              action.current = { kind: 'none' };
              return;
            }
          } else if (!ids.includes(hit.id)) {
            s.select([hit.id]);
            ids = useStore.getState().selectedIds;
          }
          let current = useStore.getState().elements;
          let moving = current.filter((x) => ids.includes(x.id) && !x.locked);
          if (e.altKey && moving.length) {
            const copies = duplicateElements(moving, 0);
            s.addElements(copies);
            current = useStore.getState().elements;
            moving = copies;
          }
          const withChildren = [...moving, ...frameChildren(moving.filter((x) => x.type === 'frame'), current).filter((c) => !moving.some((m) => m.id === c.id))];
          action.current = {
            kind: 'move',
            start: p,
            originals: new Map(withChildren.map((x) => [x.id, x])),
            recorded: e.altKey,
            copied: e.altKey && moving.length > 0,
            box: getCommonBounds(withChildren) ?? { minX: p[0], minY: p[1], maxX: p[0], maxY: p[1] },
          };
          setCursor('move');
        } else if (s.dragPan && !e.shiftKey && !e.metaKey && !e.ctrlKey) {
          // empty canvas: drag to pan; Shift- or Cmd/Ctrl-drag draws a selection box
          startPan(e.clientX, e.clientY, { touch: e.pointerType === 'touch', clearOnClick: true });
        } else {
          // Shift or ⌘/Ctrl adds the boxed shapes to the selection
          const additive = togglesSelection(e, IS_MAC);
          const before = s.selectedIds;
          const base = additive ? before : [];
          if (!additive) s.set({ selectedIds: [] });
          action.current = { kind: 'marquee', start: p, base, before };
        }
        return;
      }
      case 'rectangle':
      case 'ellipse':
      case 'diamond':
      case 'cylinder':
      case 'sticky':
      case 'table':
      case 'frame': {
        const holder: { targets?: GuideTarget[] } = {};
        const o = placeStart(p, e, holder);
        const el = createElement(s.tool, { x: o[0], y: o[1], width: 1, height: 1, ...(s.tool === 'sticky' ? { backgroundColor: activeTheme().sticky[0], ...stickyInk(s.style) } : {}) }, s.style);
        s.addElements([el], false);
        // the new shape itself isn't a target
        action.current = { kind: 'create', id: el.id, origin: o, targets: holder.targets };
        return;
      }
      case 'legend': {
        // a click places a legend, made from the diagram, at the pointer
        e.preventDefault();
        placeLegend(p);
        action.current = { kind: 'none' };
        return;
      }
      case 'text': {
        // the canvas can take focus (for keyboard use); without this the browser focuses it right after
        // this press, the new text box loses focus and, being empty, is removed
        e.preventDefault();
        const el = createElement('text', { x: p[0], y: p[1] - s.style.fontSize * 0.6, text: '' }, s.style);
        s.addElements([fitTextElement(el)]);
        s.set({ editingId: el.id, tool: s.toolLocked ? 'text' : 'selection' });
        action.current = { kind: 'none' };
        return;
      }
      case 'arrow':
      case 'line': {
        const o = maybeSnap(p);
        const target = s.tool === 'arrow' ? findBindTarget(s.elements, p, s.viewport.zoom, new Set()) : null;
        const el = createElement(s.tool, { x: o[0], y: o[1], points: [[0, 0], [0, 0]], startBinding: target ? bindingAt(target, p, s.viewport.zoom) : null }, s.style);
        s.addElements([el], false);
        action.current = { kind: 'linear', id: el.id, origin: o };
        return;
      }
      case 'freedraw': {
        const el = createElement('freedraw', { x: p[0], y: p[1], points: [[0, 0]], pressures: e.pointerType === 'pen' ? [e.pressure] : [] }, s.style);
        s.addElements([el], false);
        action.current = { kind: 'freedraw', id: el.id };
        armHold(e);
        return;
      }
      case 'eraser': {
        const ids = new Set<string>();
        const hit = hitAt(p);
        if (hit && !hit.locked) ids.add(hit.id);
        setErasing(new Set(ids));
        action.current = { kind: 'erase', ids };
        return;
      }
      case 'laser': {
        laserDown(p);
        action.current = { kind: 'laser' };
        return;
      }
    }
  };

  const onPointerMove = (e: MoveEvent) => {
    setLivePointer(toWorld(e));
    if (e.pointerType === 'touch' && e.pointerId !== undefined && touches.current.has(e.pointerId)) touches.current.set(e.pointerId, [e.clientX, e.clientY]);
    if (longPress.current && e.pointerId === longPress.current.pointerId && movedBeyond(longPress.current.at, [e.clientX, e.clientY], LONG_PRESS_SLOP)) cancelLongPress();
    const s = useStore.getState();
    const a = action.current;
    // only the pointer that started the interaction steers it (not a resting palm or another finger)
    if (a.kind !== 'none' && a.kind !== 'pinch' && actionPointer.current !== null && e.pointerId !== undefined && e.pointerId !== actionPointer.current) return;
    const p = toWorld(e);
    if (AUTO_PAN_KINDS.has(a.kind) && dist([e.clientX, e.clientY], downAt.current) > 4) {
      lastMove.current = { clientX: e.clientX, clientY: e.clientY, shiftKey: e.shiftKey, metaKey: e.metaKey, ctrlKey: e.ctrlKey, pointerType: e.pointerType, pressure: e.pressure, timeStamp: e.timeStamp };
      if (!autoPanFrame.current) autoPanFrame.current = requestAnimationFrame(autoPanStep);
    }

    switch (a.kind) {
      case 'none': {
        // arrow tool: show where a new arrow would attach
        if (s.tool === 'arrow' && !spaceDown.current) return hoverBind(findBindTarget(s.elements, p, s.viewport.zoom, new Set()), p);
        if (s.tool !== 'selection' || spaceDown.current) return;
        const zoom = s.viewport.zoom;
        const selected = s.elements.filter((x) => s.selectedIds.includes(x.id));
        const h = getTransformHandles(selected, zoom).find((hd) => dist(hd.p, p) < (HANDLE_SIZE + handleSlop(e.pointerType)) / zoom);
        if (h) setCursor(h.type === 'rotation' ? 'grab' : `${h.cursor}-resize`);
        else setCursor(hitAt(p) ? 'move' : s.dragPan ? 'grab' : 'default');
        return;
      }
      case 'pan': {
        // event time shares performance.now()'s clock
        const now = e.timeStamp;
        const dt = Math.max(1, now - a.last.t);
        // smoothed velocity, used for the glide when a touch pan is released
        a.vel = [a.vel[0] * 0.3 + ((e.clientX - a.last.x) / dt) * 0.7, a.vel[1] * 0.3 + ((e.clientY - a.last.y) / dt) * 0.7];
        a.last = { x: e.clientX, y: e.clientY, t: now };
        if (!a.moved) {
          if (Math.hypot(e.clientX - a.start[0], e.clientY - a.start[1]) < DRAG_THRESHOLD) return;
          a.moved = true;
        }
        s.setViewport({ x: a.vx + e.clientX - a.start[0], y: a.vy + e.clientY - a.start[1] });
        return;
      }
      case 'pinch': {
        if (touches.current.size < 2) return;
        const [t1, t2] = [...touches.current.values()];
        const mid: Point = [(t1[0] + t2[0]) / 2, (t1[1] + t2[1]) / 2];
        const zoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, (a.zoom * dist(t1, t2)) / a.dist));
        // keep the point that was under the fingers' midpoint under it, so pinch also pans
        s.setViewport({ zoom, x: mid[0] - ((a.mid[0] - a.vx) / a.zoom) * zoom, y: mid[1] - ((a.mid[1] - a.vy) / a.zoom) * zoom });
        return;
      }
      case 'create': {
        // the dragged corner snaps to nearby shapes' edges and centres, or to their width or height
        const o = a.origin;
        const g = guideContext(a, [a.id], e);
        let q = p;
        let snapped = { x: false, y: false };
        if (g) {
          const box: Bounds = { minX: Math.min(o[0], p[0]), minY: Math.min(o[1], p[1]), maxX: Math.max(o[0], p[0]), maxY: Math.max(o[1], p[1]) };
          const r = snapResize(box, { x: p[0] >= o[0] ? 1 : -1, y: p[1] >= o[1] ? 1 : -1 }, g.targets, g.reach);
          q = [p[0] + r.dx, p[1] + r.dy];
          snapped = { x: r.snappedX, y: r.snappedY };
        }
        if (s.snap && !placesFreely(e)) q = [snapped.x ? q[0] : snap(q[0], GRID_SIZE), snapped.y ? q[1] : snap(q[1], GRID_SIZE)];
        let w = q[0] - o[0];
        let h = q[1] - o[1];
        if (e.shiftKey) {
          const m = Math.max(Math.abs(w), Math.abs(h));
          w = Math.sign(w || 1) * m;
          h = Math.sign(h || 1) * m;
        }
        const patch = { x: Math.min(o[0], o[0] + w), y: Math.min(o[1], o[1] + h), width: Math.abs(w), height: Math.abs(h) };
        replace(new Map([[a.id, patch]]));
        showGuides(g ? guidesFor({ minX: patch.x, minY: patch.y, maxX: patch.x + patch.width, maxY: patch.y + patch.height }, g.targets, g.eps, { sizes: true }) : []);
        return;
      }
      case 'linear': {
        const el = s.elements.find((x) => x.id === a.id);
        if (!el) return;
        let q = maybeSnap(p);
        if (e.shiftKey) {
          const ang = Math.round(Math.atan2(q[1] - a.origin[1], q[0] - a.origin[0]) / SNAP_ANGLE) * SNAP_ANGLE;
          const d = dist(q, a.origin);
          q = [a.origin[0] + d * Math.cos(ang), a.origin[1] + d * Math.sin(ang)];
        }
        const target = el.type === 'arrow' ? findBindTarget(s.elements, p, s.viewport.zoom, new Set([el.id])) : null;
        hoverBind(target, p);
        replace(new Map([[a.id, { ...normalizeLinear(el, [a.origin, q]), endBinding: target ? bindingAt(target, p, s.viewport.zoom) : null }]]));
        return;
      }
      case 'freedraw': {
        const el = s.elements.find((x) => x.id === a.id);
        if (!el) return;
        const pts = [...(el.points ?? []), [p[0] - el.x, p[1] - el.y] as Point];
        const pressures = e.pointerType === 'pen' ? [...(el.pressures ?? []), e.pressure] : el.pressures;
        const xs = pts.map((x) => x[0]);
        const ys = pts.map((x) => x[1]);
        s.setElements(
          s.elements.map((x) => (x.id === a.id ? mutate(x, { points: pts, pressures, width: Math.max(...xs) - Math.min(...xs), height: Math.max(...ys) - Math.min(...ys) }) : x)),
        );
        if (!hold.current || movedBeyond(hold.current.at, [e.clientX, e.clientY], holdSlop(e.pointerType))) armHold(e);
        return;
      }
      case 'snapped':
        return;
      case 'move': {
        let dx = p[0] - a.start[0];
        let dy = p[1] - a.start[1];
        if (e.shiftKey) {
          if (Math.abs(dx) > Math.abs(dy)) dy = 0;
          else dx = 0;
        }
        if (!a.recorded) {
          if (Math.hypot(dx, dy) * s.viewport.zoom < (MOVE_THRESHOLD[e.pointerType] ?? 2)) return;
          s.record();
          a.recorded = true;
        }
        // smart guides: line up with nearby shapes' edges and centres, or even out the spacing;
        // Shift keeps the drag straight, so the held axis stays put
        const g = guideContext(a, a.originals.keys(), e);
        let snapped = { x: false, y: false };
        if (g) {
          const r = snapMove(shiftBounds(a.box, dx, dy), g.targets, g.reach, { lockX: e.shiftKey && dx === 0, lockY: e.shiftKey && dy === 0 });
          dx += r.dx;
          dy += r.dy;
          snapped = { x: r.snappedX, y: r.snappedY };
        }
        if (s.snap && !placesFreely(e)) {
          const first = a.originals.values().next().value!;
          if (!snapped.x) dx = snap(first.x + dx, GRID_SIZE) - first.x;
          if (!snapped.y) dy = snap(first.y + dy, GRID_SIZE) - first.y;
        }
        const updates = new Map<string, Partial<XElement>>();
        a.originals.forEach((o, id) => updates.set(id, { x: o.x + dx, y: o.y + dy }));
        replace(updates);
        showGuides(g ? guidesFor(shiftBounds(a.box, dx, dy), g.targets, g.eps, { distances: g.distances }) : []);
        return;
      }
      case 'resize': {
        if (!a.recorded) {
          s.record();
          a.recorded = true;
        }
        const g = guideContext(a, a.originals.keys(), e);
        const originals = [...a.originals.values()];
        let q = p;
        // a turned shape resizes along its own sides: its guides show, but it isn't pulled
        if (g && !(originals.length === 1 && originals[0].angle)) {
          const raw = resizedBounds(originals, computeResize(a, p, e.shiftKey));
          // the dragged edges are the ones under the pointer (they swap when dragged past the other side)
          const side = (axis: 'x' | 'y'): -1 | 0 | 1 => {
            const i = axis === 'x' ? 0 : 1;
            if (!(axis === 'x' ? /[ew]/ : /[ns]/).test(a.handle)) return 0;
            return Math.abs((axis === 'x' ? raw.maxX : raw.maxY) - p[i]) <= Math.abs((axis === 'x' ? raw.minX : raw.minY) - p[i]) ? 1 : -1;
          };
          const r = snapResize(raw, { x: side('x'), y: side('y') }, g.targets, g.reach);
          let { dx, dy } = r;
          // keeping the proportions, one axis leads: the one nearer its guide
          const single = originals.length === 1 ? originals[0] : null;
          const ratio = e.shiftKey || !single || single.type === 'icon' || single.type === 'image' || single.type === 'text';
          if (ratio && r.snappedX && r.snappedY) {
            if (Math.abs(dx) <= Math.abs(dy)) dy = 0;
            else dx = 0;
          }
          q = [p[0] + dx, p[1] + dy];
        }
        const updates = computeResize(a, q, e.shiftKey);
        replace(updates, undefined, a.handle.includes('n'));
        showGuides(g ? guidesFor(resizedBounds(originals, updates), g.targets, g.eps, { sizes: true }) : []);
        return;
      }
      case 'rotate': {
        if (!a.recorded) {
          s.record();
          a.recorded = true;
        }
        const turn = Math.atan2(p[1] - a.center[1], p[0] - a.center[0]) - a.startAngle;
        // Shift snaps to 15°: a single shape's own angle, or the turn of a multi-selection
        const delta = !e.shiftKey ? turn : a.single ? snapAngle(a.single.angle + turn) - a.single.angle : snapAngle(turn);
        replace(rotateElements(a.originals.values(), a.center, delta));
        const r = containerRef.current?.getBoundingClientRect();
        setReadout({ x: e.clientX - (r?.left ?? 0), y: e.clientY - (r?.top ?? 0), deg: toDegrees(a.single ? a.single.angle + delta : delta), touch: e.pointerType === 'touch' });
        return;
      }
      case 'marquee': {
        const b: Bounds = {
          minX: Math.min(a.start[0], p[0]),
          minY: Math.min(a.start[1], p[1]),
          maxX: Math.max(a.start[0], p[0]),
          maxY: Math.max(a.start[1], p[1]),
        };
        setMarquee(b);
        const inside = s.elements.filter((x) => boundsContain(b, getElementBounds(x))).map((x) => x.id);
        s.set({ selectedIds: expandGroups(s.elements, [...new Set([...a.base, ...inside])]) });
        return;
      }
      case 'point': {
        const el = s.elements.find((x) => x.id === a.id);
        if (!el) return;
        if (!a.recorded) {
          s.record();
          a.recorded = true;
        }
        let pts = absolutePoints(el);
        const isStart = a.end === 'start';
        const isEnd = a.end === 'end';
        const elbow = el.routing === 'elbow';
        // an elbow connector is re-routed from its two ends
        if (elbow && (isStart || isEnd)) pts = isStart ? [maybeSnap(p), pts[pts.length - 1]] : [pts[0], maybeSnap(p)];
        else pts[a.index] = maybeSnap(p);
        const patch: Partial<XElement> = normalizeLinear(el, pts);
        if ((isStart || isEnd) && el.type === 'arrow') {
          const target = findBindTarget(s.elements, p, s.viewport.zoom, new Set([el.id]));
          hoverBind(target, p);
          const binding = target ? bindingAt(target, p, s.viewport.zoom) : null;
          if (isStart) patch.startBinding = binding;
          if (isEnd) patch.endBinding = binding;
        }
        const next = s.elements.map((x) => (x.id === a.id ? mutate(x, patch) : x));
        // straight/curved: avoid snapping the dragged point back while dragging; elbow: route live
        s.setElements(elbow ? updateBoundArrows(next, new Set([a.id])) : next);
        return;
      }
      case 'erase': {
        const r = 8 / s.viewport.zoom;
        const area: Bounds = { minX: p[0] - r, minY: p[1] - r, maxX: p[0] + r, maxY: p[1] + r };
        s.elements.forEach((x) => {
          if (!x.locked && !a.ids.has(x.id) && boundsIntersect(area, getElementBounds(x)) && hitTest(x, p, r)) a.ids.add(x.id);
        });
        setErasing(new Set(a.ids));
        return;
      }
      case 'laser':
        laserMove(p);
        return;
    }
  };

  const onPointerUp = (e: React.PointerEvent) => {
    const s = useStore.getState();
    const a = action.current;
    if (e.pointerType === 'pen') pens.current.delete(e.pointerId);
    if (longPress.current?.pointerId === e.pointerId) cancelLongPress();
    if (e.pointerType === 'touch') {
      touches.current.delete(e.pointerId);
      if (a.kind === 'pinch') {
        // one finger lifted: keep panning with the other
        if (touches.current.size === 1) {
          const [[id, rest]] = [...touches.current.entries()];
          startPan(rest[0], rest[1], { touch: true, moved: true });
          actionPointer.current = id;
        } else if (touches.current.size >= 2) startPinch();
        else {
          action.current = { kind: 'none' };
          interactionFlag.active = false;
        }
        return;
      }
    }
    // a finger, palm or pen other than the one driving the interaction
    if (actionPointer.current !== null && e.pointerId !== actionPointer.current) return;
    actionPointer.current = null;
    cancelHold();
    action.current = { kind: 'none' };
    interactionFlag.active = false;
    if (a.kind === 'laser') laserUp();
    cancelAnimationFrame(autoPanFrame.current);
    autoPanFrame.current = 0;
    lastMove.current = null;
    setPanning(false);
    setBindTarget(null);
    setMarquee(null);
    showGuides([]);
    const finishTool = (id: string) => {
      if (!s.toolLocked) s.set({ tool: 'selection', selectedIds: [id] });
    };
    switch (a.kind) {
      case 'pan':
        // right-click without dragging: the context menu
        if (a.menu && !a.moved) {
          menuAt(a.start);
          setCursor(spaceDown.current || (s.tool === 'selection' && s.dragPan) ? 'grab' : 'default');
          return;
        }
        if (a.clearOnClick && !a.moved) s.set({ selectedIds: [] });
        // glide only after a flick: the finger was still moving when it lifted
        if (a.touch && a.moved && performance.now() - a.last.t < 60) glide(a.vel);
        setCursor(spaceDown.current || (s.tool === 'selection' && s.dragPan) ? 'grab' : 'default');
        return;
      case 'create': {
        const el = s.elements.find((x) => x.id === a.id);
        if (!el) return;
        if (el.width < 5 && el.height < 5) {
          const size: Record<string, [number, number]> = { sticky: [200, 200], table: [360, 120], frame: [480, 320], rectangle: [140, 80], diamond: [140, 100], ellipse: [120, 80], cylinder: [100, 120] };
          const [w, h] = size[el.type] ?? [120, 80];
          replace(new Map([[el.id, { x: el.x - w / 2, y: el.y - h / 2, width: w, height: h }]]));
        }
        finishTool(el.id);
        if (el.type === 'sticky' || el.type === 'table') s.set({ editingId: el.id, selectedIds: [el.id] });
        return;
      }
      case 'linear': {
        const el = s.elements.find((x) => x.id === a.id);
        if (!el) return;
        const pts = absolutePoints(el);
        if (dist(pts[0], pts[pts.length - 1]) < 8 && !el.startBinding) {
          // too small, discard
          s.setElements(s.elements.filter((x) => x.id !== el.id));
          s.set({ past: s.past.slice(0, -1) });
          return;
        }
        s.setElements(updateBoundArrows(s.elements, new Set([el.id])));
        finishTool(el.id);
        return;
      }
      case 'freedraw': {
        // lifted without holding still: a clearly drawn shape snaps all the same
        if (snapInk(a.id, e.pointerType, true)) return;
        const el = s.elements.find((x) => x.id === a.id);
        if (el?.points) {
          const { x, y, points } = tidyStroke(el);
          replace(new Map([[el.id, { x, y, points }]]));
        }
        return;
      }
      case 'move': {
        if (!a.recorded) return;
        // unbind arrows that were moved without their targets
        const moved = new Set(a.originals.keys());
        const updates = new Map<string, Partial<XElement>>();
        a.originals.forEach((o) => {
          if (!isLinear(o)) return;
          const sb = o.startBinding && !moved.has(o.startBinding.elementId);
          const eb = o.endBinding && !moved.has(o.endBinding.elementId);
          if (sb || eb) updates.set(o.id, { startBinding: sb ? null : o.startBinding, endBinding: eb ? null : o.endBinding });
        });
        if (updates.size) s.setElements(s.elements.map((x) => (updates.has(x.id) ? mutate(x, updates.get(x.id)!) : x)));
        setCursor('move');
        return;
      }
      case 'point':
        s.setElements(updateBoundArrows(s.elements, new Set([a.id])));
        return;
      case 'rotate':
        setReadout(null);
        setCursor('grab');
        return;
      case 'erase':
        setErasing(new Set());
        if (a.ids.size) s.deleteElements([...a.ids]);
        return;
    }
  };

  // the latest move handler, for the key listeners set up once
  useEffect(() => {
    moveRef.current = onPointerMove;
  });

  const onDoubleClick = (e: React.MouseEvent) => {
    const s = useStore.getState();
    if (s.tool !== 'selection' || s.presenting !== null) return;
    const p = toWorld(e);
    const hit = hitAt(p);
    if (hit && !hit.locked) {
      if (hit.type === 'freedraw' || hit.type === 'image') return;
      // a legend opens its editor at the item that was double-clicked
      if (hit.type === 'legend') {
        s.set({ selectedIds: [hit.id] });
        openLegendEditor(legendItemAt(hit, p) ?? undefined);
        return;
      }
      // a table shape opens at the cell that was double-clicked
      if (hit.type === 'table') {
        const cell = tableCellAt(hit, p);
        if (cell) setPendingFocus({ kind: 'shape', row: cell[0], col: cell[1], select: true });
      }
      s.record();
      s.set({ selectedIds: [hit.id], editingId: hit.id });
      return;
    }
    const el = createElement('text', { x: p[0], y: p[1] - s.style.fontSize * 0.6 }, s.style);
    s.addElements([fitTextElement(el)]);
    s.set({ editingId: el.id });
  };

  const onDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    const p = toWorld(e);
    const iconId = e.dataTransfer.getData('application/x-xdraw-icon');
    if (iconId) return insertIcon(iconId, p);
    const shapeId = e.dataTransfer.getData('application/x-xdraw-shape');
    if (shapeId) {
      const part = findPart(shapeId);
      if (part) await placePart(part.item, part.set, p);
      return;
    }
    const libId = e.dataTransfer.getData('application/x-xdraw-library');
    if (libId) {
      const item = useStore.getState().library.find((l) => l.id === libId);
      if (item) insertElementsAt(item.elements, p);
      return;
    }
    const file = e.dataTransfer.files[0];
    if (!file) return;
    // editable draw.io exports (.drawio.png / .drawio.svg) and .drawio files open as diagrams
    const drawio = /\.(drawio|dio|xml)$|\.drawio\.(png|svg)$/i.test(file.name) ? await readDrawioFile(file) : null;
    if (drawio) return openDrawioDiagram(drawio, file.name.replace(/(\.drawio)?\.\w+$/, '')).catch((err: Error) => useStore.getState().toast(err.message, 'error'));
    // a picture exported with its board inside (lib/sourceImage.ts) comes back as the board, to edit
    const kept = file.type === 'image/png' || file.type === 'image/svg+xml' ? await readImageSource(file) : null;
    if (kept?.elements.length) {
      insertElementsAt(kept.elements, p);
      return useStore.getState().toast(t('canvas.boardFromPicture'));
    }
    if (file.type.startsWith('image/')) return insertImageFile(file, p);
    if (/\.(mmd|mermaid)$/i.test(file.name)) {
      const res = await applyCode(await file.text(), useStore.getState().style.roughness > 0, 'insert');
      if (res.errors.length) useStore.getState().toast(res.errors[0].message, 'error');
      return;
    }
    const text = await file.text();
    const data = parseXDrawFile(text);
    const excalidraw = !data && parseExcalidrawJSON(text);
    if (data) await createBoard(data.name || file.name.replace(/\.\w+$/, ''), data.elements, data.code ?? '', { themeId: data.themeId, canvas: data.canvas, presentation: data.presentation });
    else if (excalidraw) await openExcalidrawScene(excalidraw, file.name.replace(/\.\w+$/, '')).catch((err: Error) => useStore.getState().toast(err.message, 'error'));
    else useStore.getState().toast(t('canvas.unsupportedFile'), 'error');
  };

  const toolCursor: Record<string, string> = {
    hand: 'grab',
    text: 'text',
    eraser: 'cell',
    laser: 'crosshair',
    selection: cursor,
  };
  const effectiveCursor = panning ? 'grabbing' : spacePan ? cursor : toolCursor[tool] ?? 'crosshair';

  const canvasBg = canvasStyle.background;
  // a slide transition in flight moves the camera itself (see lib/presentation.ts)
  const cam = liveCamera() ?? viewport;
  const cameraTransform = `translate(${cam.x} ${cam.y}) scale(${cam.zoom})`;
  const selected = elements.filter((x) => selectedIds.includes(x.id));

  return (
    <div
      ref={containerRef}
      className="canvas-container"
      // drawings keep their own layout whatever the interface language
      dir="ltr"
      style={{ cursor: effectiveCursor }}
      // keyboard and screen-reader access: see src/a11y/canvasA11y.ts
      tabIndex={0}
      role="application"
      aria-roledescription={t('a11y.canvasRole')}
      aria-label={t('a11y.canvas')}
      aria-describedby="canvas-help"
      onKeyDown={(e) => {
        if (e.key === 'ContextMenu' || (e.shiftKey && e.key === 'F10')) {
          e.preventDefault();
          return menuFromKeyboard();
        }
        onCanvasKeyDown(e);
      }}
      onPointerDownCapture={(e) => {
        // a second finger that lands on a floating control (the + handles, the shape toolbar) still
        // starts two-finger pan and zoom, rather than pressing that control
        if (e.pointerType !== 'touch' || touches.current.size !== 1 || touches.current.has(e.pointerId) || pens.current.size) return;
        const target = e.target as Element;
        if (target === e.currentTarget || target.closest('svg.scene, svg.overlay')) return;
        e.stopPropagation();
        e.preventDefault();
        onPointerDown(e);
      }}
      onPointerDown={onPointerDown}
      onClickCapture={(e) => {
        // links drawn on the canvas open from the pointer press above, never by the browser
        if ((e.target as Element).closest?.('svg.scene a[data-href]')) e.preventDefault();
      }}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onPointerLeave={() => setLivePointer(null)}
      onDoubleClick={onDoubleClick}
      onDragOver={(e) => e.preventDefault()}
      onDrop={onDrop}
      onContextMenu={(e) => e.preventDefault()}
    >
      <svg ref={sceneRef} className={`scene ${theme === 'dark' ? 'dark' : ''} ${animationsPaused ? 'xd-paused' : ''}`} width="100%" height="100%" aria-hidden="true">
        <style>{ANIMATION_CSS}</style>
        <CanvasBackground canvas={canvasStyle} viewport={viewport} showPattern={grid && !presenting} />
        <g data-camera="" transform={cameraTransform}>
          {ordered.map((el) =>
            hiddenSet.has(el.id) ? (
              // a presentation build that hasn't been reached yet
              <g key={el.id} className="xd-build-hidden">
                <ElementView el={el} canvasBg={canvasBg} />
              </g>
            ) : erasing.has(el.id) ? (
              <g key={el.id} opacity={0.25}>
                <ElementView el={el} editing={el.id === editingId} canvasBg={canvasBg} />
              </g>
            ) : (
              <ElementView key={el.id} el={el} editing={el.id === editingId} canvasBg={canvasBg} />
            ),
          )}
          {!presenting && <CopilotDraftLayer canvasBg={canvasBg} />}
          {snapFx && <SnapFlash ink={snapFx.ink} shape={snapFx.shape} color={sel} canvasBg={canvasBg} zoom={viewport.zoom} />}
        </g>
      </svg>
      <svg className="overlay" width="100%" height="100%" aria-hidden="true">
        <g data-camera="" transform={cameraTransform}>
          {!presenting && <LiveOverlay zoom={viewport.zoom} />}
          {tool === 'selection' && !editingId && <SelectionOverlay selected={selected} zoom={viewport.zoom} />}
          {!presenting &&
            elements
              .filter((el) => el.link)
              .map((el) => {
                const b = getElementBounds(el);
                return (
                  <g key={`link-${el.id}`} transform={`translate(${b.maxX} ${b.minY}) scale(${1 / viewport.zoom})`}>
                    <title>{el.link}</title>
                    <circle r={9} fill={sel} stroke="#fff" strokeWidth={1.5} />
                    <path d="M-2.5 1.5 L1.5 -2.5 M-0.5 -3.2 l1.6 -1.6 a2.1 2.1 0 0 1 3 3 l-1.6 1.6 M0.5 3.2 l-1.6 1.6 a2.1 2.1 0 0 1 -3 -3 l1.6 -1.6" fill="none" stroke="#fff" strokeWidth={1.4} strokeLinecap="round" />
                  </g>
                );
              })}
          {bindTarget &&
            (() => {
              const t = elements.find((x) => x.id === bindTarget.id);
              if (!t) return null;
              const b = getElementBounds(t);
              const pad = 6 / viewport.zoom;
              const z = viewport.zoom;
              return (
                <g className="bind-hint">
                  <rect
                    x={b.minX - pad}
                    y={b.minY - pad}
                    width={b.maxX - b.minX + pad * 2}
                    height={b.maxY - b.minY + pad * 2}
                    fill="none"
                    stroke={sel}
                    strokeOpacity={bindTarget.anchor ? 0.25 : 0.6}
                    strokeWidth={4 / z}
                    rx={6 / z}
                  />
                  {/* connection points: drop on one to attach there, anywhere else to float */}
                  {ANCHORS.map((an) => {
                    const [cx, cy] = anchorTarget(t, an);
                    const on = !!bindTarget.anchor && bindTarget.anchor[0] === an[0] && bindTarget.anchor[1] === an[1];
                    return <circle key={an.join()} cx={cx} cy={cy} r={(on ? 6.5 : 4.5) / z} fill={on ? sel : '#fff'} stroke={sel} strokeWidth={1.75 / z} />;
                  })}
                </g>
              );
            })()}
          {marquee && (
            <rect
              x={marquee.minX}
              y={marquee.minY}
              width={marquee.maxX - marquee.minX}
              height={marquee.maxY - marquee.minY}
              fill={sel} fillOpacity={0.08}
              stroke={sel}
              strokeWidth={1 / viewport.zoom}
            />
          )}
          <SmartGuides guides={guides} zoom={viewport.zoom} />
          <LiveLasers zoom={viewport.zoom} />
          <LaserStrokes trail={laser} prefs={laserPrefs} zoom={viewport.zoom} now={laserNow} />
        </g>
      </svg>
      <p id="canvas-help" className="sr-only">
        {canvasHelp()}
      </p>
      {!presenting && <FollowFrame />}
      {readout && (
        <div className="rotate-readout" aria-hidden="true" style={readout.touch ? { left: readout.x - 24, top: readout.y - 64 } : { left: readout.x + 18, top: readout.y + 18 }}>
          {readout.deg}°
        </div>
      )}
      {menu && <ContextMenu menu={menu} onClose={closeMenu} />}
      <TextEditor />
      {!presenting && !viewOnly && tool === 'selection' && !editingId && selected.length === 1 && selected[0].type === 'table' && !selected[0].locked && <TableHandles el={selected[0]} />}
      {!presenting && !viewOnly && <QuickToolbar />}
      {!presenting && <QuickConnect />}
    </div>
  );
}

/** The bounds of the shapes being resized once the resize's changes are applied. */
function resizedBounds(originals: XElement[], updates: Map<string, Partial<XElement>>): Bounds {
  return getCommonBounds(originals.map((o) => ({ ...o, ...updates.get(o.id) })))!;
}

function computeResize(a: Extract<Interaction, { kind: 'resize' }>, p: Point, keepRatio: boolean): Map<string, Partial<XElement>> {
  const updates = new Map<string, Partial<XElement>>();
  const originals = [...a.originals.values()];
  const h = a.handle;
  const single = originals.length === 1 && !isLinear(originals[0]) && originals[0].type !== 'freedraw' ? originals[0] : null;

  if (single) {
    const o = single;
    const c: Point = [o.x + o.width / 2, o.y + o.height / 2];
    const lp = rotate(p, c, -o.angle);
    let l = o.x;
    let t = o.y;
    let r = o.x + o.width;
    let b = o.y + o.height;
    if (h.includes('w')) l = lp[0];
    if (h.includes('e')) r = lp[0];
    if (h.includes('n')) t = lp[1];
    if (h.includes('s')) b = lp[1];
    const lockRatio = keepRatio || o.type === 'icon' || o.type === 'image' || o.type === 'text';
    if (lockRatio && o.width && o.height) {
      const ratio = o.width / o.height;
      let w = r - l;
      let hh = b - t;
      if (h.length === 1) {
        if (h === 'e' || h === 'w') hh = Math.abs(w) / ratio;
        else w = Math.abs(hh) * ratio * Math.sign(w || 1);
      } else if (Math.abs(w) / ratio > Math.abs(hh)) hh = (Math.abs(w) / ratio) * Math.sign(hh || 1);
      else w = Math.abs(hh) * ratio * Math.sign(w || 1);
      if (h.includes('w')) l = r - w;
      else r = l + w;
      if (h.includes('n')) t = b - hh;
      else if (h.includes('s') || h.length === 1) b = t + hh;
    }
    const nl = Math.min(l, r);
    const nt = Math.min(t, b);
    const nw = Math.max(Math.abs(r - l), 4);
    const nh = Math.max(Math.abs(b - t), 4);
    const nc = rotate([nl + nw / 2, nt + nh / 2], c, o.angle);
    const patch: Partial<XElement> = { x: nc[0] - nw / 2, y: nc[1] - nh / 2, width: nw, height: nh };
    if (o.type === 'text') {
      const scale = nh / o.height;
      patch.fontSize = Math.max(4, o.fontSize * scale);
    }
    updates.set(o.id, patch);
    return updates;
  }

  // multi / linear: scale within the common bounds
  const B = a.bounds;
  let l = B.minX;
  let t = B.minY;
  let r = B.maxX;
  let b = B.maxY;
  if (h.includes('w')) l = p[0];
  if (h.includes('e')) r = p[0];
  if (h.includes('n')) t = p[1];
  if (h.includes('s')) b = p[1];
  const bw = B.maxX - B.minX || 1;
  const bh = B.maxY - B.minY || 1;
  let sx = (r - l) / bw;
  let sy = (b - t) / bh;
  if (keepRatio || originals.length > 1) {
    const sc = h.length === 1 ? (h === 'e' || h === 'w' ? sx : sy) : Math.max(Math.abs(sx), Math.abs(sy));
    sx = Math.sign(sx || 1) * Math.abs(sc);
    sy = Math.sign(sy || 1) * Math.abs(sc);
    if (h.includes('w')) l = r - bw * sx;
    else r = l + bw * sx;
    if (h.includes('n')) t = b - bh * sy;
    else b = t + bh * sy;
  }
  if (h === 'n' || h === 's') sx = originals.length > 1 ? sx : 1;
  if (h === 'e' || h === 'w') sy = originals.length > 1 ? sy : 1;
  const ox = h.includes('w') ? r - bw * sx : l;
  const oy = h.includes('n') ? b - bh * sy : t;
  originals.forEach((o) => {
    if (o.points && (isLinear(o) || o.type === 'freedraw')) {
      const abs = absolutePoints(o).map(([x, y]) => [ox + (x - B.minX) * sx, oy + (y - B.minY) * sy] as Point);
      if (isLinear(o)) updates.set(o.id, normalizeLinear(o, abs));
      else {
        const nx = ox + (o.x - B.minX) * sx;
        const ny = oy + (o.y - B.minY) * sy;
        updates.set(o.id, { x: nx, y: ny, points: abs.map(([x, y]) => [x - nx, y - ny] as Point), width: o.width * Math.abs(sx), height: o.height * Math.abs(sy) });
      }
    } else {
      const nx = ox + (o.x - B.minX) * sx;
      const ny = oy + (o.y - B.minY) * sy;
      const w = o.width * sx;
      const hh = o.height * sy;
      const patch: Partial<XElement> = { x: Math.min(nx, nx + w), y: Math.min(ny, ny + hh), width: Math.abs(w), height: Math.abs(hh) };
      if (o.type === 'text' || o.text) patch.fontSize = Math.max(4, o.fontSize * Math.abs(sy));
      updates.set(o.id, patch);
    }
  });
  return updates;
}

/**
 * The diagram Copilot is still writing, drawn faintly where it will go (ai/draft.ts). Not part of
 * the board: nothing here can be selected, saved or undone, and it goes when the real one lands.
 */
function CopilotDraftLayer({ canvasBg }: { canvasBg: string }) {
  const elements = useCopilotDraft((s) => s.elements);
  if (!elements.length) return null;
  return (
    <g className="xd-copilot-draft" opacity={0.6} pointerEvents="none" data-testid="copilot-draft">
      {elements.map((el) => (
        <ElementView key={el.id} el={el} canvasBg={canvasBg} />
      ))}
    </g>
  );
}

/**
 * A stroke snapping to a shape: the ink as drawn fades away while the new shape's outline glows for
 * a moment in the selection colour. With reduced motion the glow just shows, without fading (index.css).
 */
function SnapFlash({ ink, shape, color, canvasBg, zoom }: { ink: XElement; shape: XElement; color: string; canvasBg: string; zoom: number }) {
  const glow: XElement = { ...shape, strokeColor: color, strokeWidth: shape.strokeWidth + 6 / zoom, strokeStyle: 'solid', fillStyle: 'none', backgroundColor: 'transparent', opacity: 100, roughness: 0, text: '', icon: null, animation: undefined };
  return (
    <g className="snap-fx" pointerEvents="none" data-testid="snap-fx">
      <g className="snap-ink">
        <ElementView el={ink} canvasBg={canvasBg} still />
      </g>
      <g className="snap-glow">
        <ElementView el={glow} canvasBg={canvasBg} still />
      </g>
    </g>
  );
}

/** A new sticky note's stroke and text colour: notes stay light, so their text stays dark even on dark-canvas themes. */
function stickyInk(style: StyleDefaults): Partial<XElement> {
  const ink = styleInk(style);
  const dark = luminance(ink) > 0.5 ? '#1e1e1e' : ink;
  return style.strokeColor === NO_STROKE ? { strokeColor: NO_STROKE, textColor: dark } : { strokeColor: dark };
}
