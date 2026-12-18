import { useEffect, useRef, useState } from 'react';
import { canRotate } from '../lib/rotation';
import { ROTATE_HANDLE_OFFSET } from './handles';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Circle, Copy, Cylinder, Diamond, Lock, Palette, Square, StickyNote, Trash2, Type } from 'lucide-react';
import { useMediaQuery } from '../ui/useMediaQuery';
import { useFitInViewport } from '../ui/fitInViewport';
import { COMPACT_QUERY } from '../ui/layout';
import type { ElementType, Point } from '../types';
import { useStore, screenToWorld, worldToScreen } from '../store/store';
import { bindingAt, findBindTarget, getCommonBounds, getElementBounds } from '../lib/geometry';
import { addConnected, addConnectedAt, canQuickConnect, changeShapeType, connect, placeNext, QUICK_SHAPES, type Direction } from '../lib/quick';
import { isShape } from '../lib/element';
import { useActiveTheme } from '../themes/apply';
import { useT, type TKey } from '../i18n';
import { hasFormattableText } from '../lib/textFormat';
import { FontSizeSelect, FormatToggles, ListControls, TextColorButton } from '../ui/TextFormatControls';
import { canHoldRich } from '../lib/richText';
import { AutoLayoutButton } from '../ui/AutoLayoutMenu';

const SHAPE_ICONS: Partial<Record<ElementType, React.ElementType>> = {
  rectangle: Square,
  ellipse: Circle,
  diamond: Diamond,
  cylinder: Cylinder,
  sticky: StickyNote,
  text: Type,
};
const SHAPE_LABELS: Partial<Record<ElementType, TKey>> = {
  rectangle: 'canvas.shapeRectangle',
  ellipse: 'canvas.shapeEllipse',
  diamond: 'canvas.shapeDecision',
  cylinder: 'canvas.shapeDatabase',
  sticky: 'canvas.shapeSticky',
  text: 'canvas.shapeText',
};
const CHANGE_TO: Partial<Record<ElementType, TKey>> = {
  rectangle: 'canvas.changeToRectangle',
  ellipse: 'canvas.changeToEllipse',
  diamond: 'canvas.changeToDiamond',
  cylinder: 'canvas.changeToCylinder',
};
const ADD_CONNECTED: Record<Direction, TKey> = { right: 'canvas.addConnectedRight', down: 'canvas.addConnectedDown', left: 'canvas.addConnectedLeft', up: 'canvas.addConnectedUp' };
const ARROWS: Record<Direction, React.ElementType> = { right: ArrowRight, down: ArrowDown, left: ArrowLeft, up: ArrowUp };
const OFFSET = 30; // screen px between the shape and its + handles
const TOP_OFFSET = 60; // the up handle sits above the rotate handle (24px over the box), clear of a finger on it

interface Drag {
  dir: Direction;
  start: Point;
  cur: Point;
  moved: boolean;
  target: string | null;
}

interface Picker {
  sourceId: string;
  world: Point;
  screen: Point;
  /** set: place the new shape next to the source in this direction */
  dir?: Direction;
  /** side of the source the connector leaves from */
  side?: Direction;
}

/** Shape picker shown after dragging a connector into empty space (or Shift-clicking a + handle). */
function ShapePicker({ picker, onClose }: { picker: Picker; onClose: () => void }) {
  const t = useT();
  const ref = useRef<HTMLDivElement>(null);
  useFitInViewport(ref, true, [picker.screen[0], picker.screen[1]]);
  const choose = (type: ElementType) => {
    if (picker.dir) addConnected(picker.sourceId, picker.dir, type);
    else addConnectedAt(picker.sourceId, picker.world, type, picker.side);
    onClose();
  };
  useEffect(() => {
    const away = (e: PointerEvent) => !ref.current?.contains(e.target as Node) && onClose();
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopImmediatePropagation();
        onClose();
      }
      const n = Number(e.key);
      if (n >= 1 && n <= QUICK_SHAPES.length) {
        e.preventDefault();
        e.stopImmediatePropagation();
        choose(QUICK_SHAPES[n - 1].type);
      }
    };
    window.addEventListener('pointerdown', away, true);
    window.addEventListener('keydown', key, true);
    return () => {
      window.removeEventListener('pointerdown', away, true);
      window.removeEventListener('keydown', key, true);
    };
  });
  return (
    <div
      ref={ref}
      className="quick-picker island"
      // keep the picker fully on screen
      style={{ left: Math.max(8, Math.min(picker.screen[0], window.innerWidth - 248)), top: Math.max(8, Math.min(picker.screen[1], window.innerHeight - 150)) }}
      onPointerDown={(e) => e.stopPropagation()}
    >
      <span className="quick-picker-title">{t('canvas.addConnected')}</span>
      <div className="quick-picker-grid">
        {QUICK_SHAPES.map((s, i) => {
          const Icon = SHAPE_ICONS[s.type] ?? Square;
          const key = SHAPE_LABELS[s.type];
          const label = key ? t(key) : s.label;
          return (
            <button key={s.type} title={t('canvas.pickShape', { shape: label, n: i + 1 })} onClick={() => choose(s.type)}>
              <Icon size={18} />
              <small>{label}</small>
            </button>
          );
        })}
      </div>
    </div>
  );
}

/**
 * + handles on the four sides of a selected shape: click to add a connected copy in that
 * direction, Shift-click to choose the shape, drag to connect to another shape or drop
 * into empty space to pick a new one.
 */
export function QuickConnect() {
  const t = useT();
  const selectedIds = useStore((s) => s.selectedIds);
  const elements = useStore((s) => s.elements);
  const viewport = useStore((s) => s.viewport);
  const tool = useStore((s) => s.tool);
  const editingId = useStore((s) => s.editingId);
  const [hover, setHover] = useState<Direction | null>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const [picker, setPicker] = useState<Picker | null>(null);

  const el = selectedIds.length === 1 ? elements.find((e) => e.id === selectedIds[0]) : undefined;
  const active = tool === 'selection' && !editingId && canQuickConnect(el);

  // a new selection starts without a hovered handle
  const [hoverFor, setHoverFor] = useState(selectedIds);
  if (hoverFor !== selectedIds) {
    setHoverFor(selectedIds);
    setHover(null);
  }

  if (!active && !picker) return null;
  if (!el) return picker ? <ShapePicker picker={picker} onClose={() => setPicker(null)} /> : null;

  const b = getElementBounds(el);
  const [l, tp] = worldToScreen(b.minX, b.minY, viewport);
  const [r, btm] = worldToScreen(b.maxX, b.maxY, viewport);
  const cx = (l + r) / 2;
  const cy = (tp + btm) / 2;
  const handles: Record<Direction, Point> = {
    right: [r + OFFSET, cy],
    down: [cx, btm + OFFSET],
    left: [l - OFFSET, cy],
    up: [cx, tp - TOP_OFFSET],
  };
  const tiny = r - l < 24 || btm - tp < 16;

  // ghost preview of where the next shape will go
  let ghost: { x: number; y: number; w: number; h: number } | null = null;
  if (hover && !drag && active) {
    const kind = el.type === 'icon' || el.type === 'image' ? 'rectangle' : el.type;
    const w = kind === el.type && kind !== 'text' ? el.width : kind === 'text' ? 120 : 160;
    const h = kind === el.type && kind !== 'text' ? el.height : kind === 'text' ? 30 : 80;
    const [gx, gy] = placeNext(b, hover, w, h, elements);
    const [sx, sy] = worldToScreen(gx, gy, viewport);
    ghost = { x: sx, y: sy, w: w * viewport.zoom, h: h * viewport.zoom };
  }

  const onDown = (dir: Direction) => (e: React.PointerEvent) => {
    e.stopPropagation();
    e.preventDefault();
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    setDrag({ dir, start: [e.clientX, e.clientY], cur: [e.clientX, e.clientY], moved: false, target: null });
  };
  const onMove = (e: React.PointerEvent) => {
    if (!drag) return;
    const cur: Point = [e.clientX, e.clientY];
    const moved = drag.moved || Math.hypot(cur[0] - drag.start[0], cur[1] - drag.start[1]) > 6;
    const world = screenToWorld(cur[0], cur[1], useStore.getState().viewport);
    const target = moved ? findBindTarget(useStore.getState().elements, world, viewport.zoom, new Set([el.id])) : null;
    setDrag({ ...drag, cur, moved, target: target?.id ?? null });
  };
  const onUp = (e: React.PointerEvent) => {
    if (!drag) return;
    const d = drag;
    setDrag(null);
    if (!d.moved) {
      if (e.shiftKey) setPicker({ sourceId: el.id, world: [0, 0], screen: [handles[d.dir][0] + 14, handles[d.dir][1] + 14], dir: d.dir });
      else addConnected(el.id, d.dir);
      return;
    }
    const world = screenToWorld(d.cur[0], d.cur[1], useStore.getState().viewport);
    const target = d.target ? useStore.getState().elements.find((x) => x.id === d.target) : undefined;
    // leave from the side whose handle was dragged; attach where it was dropped (a connection point snaps)
    if (target) return connect(el.id, target.id, d.dir, bindingAt(target, world, viewport.zoom));
    setPicker({ sourceId: el.id, world, screen: [d.cur[0] + 8, d.cur[1] + 8], side: d.dir });
  };

  const targetEl = drag?.target ? elements.find((x) => x.id === drag.target) : undefined;
  const targetRect = targetEl
    ? (() => {
        const tb = getElementBounds(targetEl);
        const [a, c] = worldToScreen(tb.minX, tb.minY, viewport);
        const [z, w] = worldToScreen(tb.maxX, tb.maxY, viewport);
        return { x: a - 6, y: c - 6, w: z - a + 12, h: w - c + 12 };
      })()
    : null;
  const edgeStart: Record<Direction, Point> = { right: [r, cy], down: [cx, btm], left: [l, cy], up: [cx, tp] };

  return (
    <>
      {(ghost || (drag && drag.moved)) && (
        <svg className="quick-overlay" width="100%" height="100%">
          {ghost && <rect x={ghost.x} y={ghost.y} width={ghost.w} height={ghost.h} rx={8} className="quick-ghost" />}
          {drag?.moved && (
            <>
              <line x1={edgeStart[drag.dir][0]} y1={edgeStart[drag.dir][1]} x2={drag.cur[0]} y2={drag.cur[1]} className="quick-line" />
              <circle cx={drag.cur[0]} cy={drag.cur[1]} r={4} className="quick-dot" />
              {targetRect && <rect x={targetRect.x} y={targetRect.y} width={targetRect.w} height={targetRect.h} rx={8} className="quick-target" />}
            </>
          )}
        </svg>
      )}
      {active &&
        !tiny &&
        (Object.keys(handles) as Direction[]).map((dir) => {
          const Icon = ARROWS[dir];
          const [x, y] = handles[dir];
          return (
            <button
              key={dir}
              className={`quick-handle ${hover === dir ? 'hover' : ''}`}
              style={{ left: x, top: y }}
              title={t(ADD_CONNECTED[dir], { key: `Alt+${dir === 'right' ? '→' : dir === 'left' ? '←' : dir === 'up' ? '↑' : '↓'}` })}
              data-tip-desc={t('canvas.addConnectedTip')}
              onPointerEnter={() => setHover(dir)}
              onPointerLeave={() => setHover((h) => (h === dir ? null : h))}
              onPointerDown={onDown(dir)}
              onPointerMove={onMove}
              onPointerUp={onUp}
              onPointerCancel={() => setDrag(null)}
              onDoubleClick={(e) => e.stopPropagation()}
            >
              <Icon size={13} strokeWidth={2.5} />
            </button>
          );
        })}
      {picker && <ShapePicker picker={picker} onClose={() => setPicker(null)} />}
    </>
  );
}

/** Floating toolbar above the selection with the most common quick actions. */
export function QuickToolbar() {
  const t = useT();
  const compact = useMediaQuery(COMPACT_QUERY);
  const coarse = useMediaQuery('(pointer: coarse)');
  const sheetOpen = useStore((st) => st.styleSheet);
  const selectedIds = useStore((s) => s.selectedIds);
  const elements = useStore((s) => s.elements);
  const viewport = useStore((s) => s.viewport);
  const tool = useStore((s) => s.tool);
  const editingId = useStore((s) => s.editingId);
  const theme = useActiveTheme();
  // a finger-sized bar can be wider than the estimate below: keep it inside the screen
  const bar = useRef<HTMLDivElement>(null);
  useFitInViewport(bar, true, [selectedIds, viewport, compact, sheetOpen]);
  const selected = elements.filter((e) => selectedIds.includes(e.id));
  if (tool !== 'selection' || editingId || !selected.length || selected.some((e) => e.locked && selected.length > 1)) return null;

  const b = getCommonBounds(selected)!;
  const [l, minY] = worldToScreen(b.minX, b.minY, viewport);
  const [r] = worldToScreen(b.maxX, b.maxY, viewport);
  const single = selected.length === 1 ? selected[0] : null;
  const showHandles = !!single && canQuickConnect(single);
  // above the rotate handle when there is one (it sits ROTATE_HANDLE_OFFSET px over the box)
  // (the offsets are for the 36 px bar; on a touch screen its buttons are 44 px and the bar 16 px taller)
  const top = minY - (showHandles ? TOP_OFFSET + 50 : canRotate(selected) ? ROTATE_HANDLE_OFFSET + 60 : 54) - (coarse ? 16 : 0);
  const allShapes = selected.every(isShape);
  const allSticky = selected.every((e) => e.type === 'sticky');
  const colors = allSticky ? theme.sticky.slice(0, 6) : theme.fill.slice(0, 7);
  const s = useStore.getState();
  const current = single?.backgroundColor;
  // text actions when everything selected has text that can be formatted (a text box, or a labelled shape)
  const textEls = selected.every((e) => hasFormattableText(e) && !e.locked) ? selected : [];
  // auto-layout for several shapes, or a diagram drawn from code
  const canLayout = !s.viewOnly && !selected.every((e) => e.locked) && (selected.length > 1 || selected.some((e) => e.meta?.source === 'code'));
  // keep the toolbar inside the window: centred on the selection, nudged in from the edges
  const estWidth = Math.min(
    window.innerWidth - 16,
    (allShapes ? 4 * 30 + 8 : 0) + (allShapes || allSticky ? colors.length * 26 + 8 : 0) + (textEls.length ? 5 * 30 + 58 + 8 : 0) + (textEls.some(canHoldRich) ? 3 * 30 : 0) + (compact ? 30 : 0) + (canLayout ? 46 : 0) + 3 * 30 + 8,
  );
  const centre = Math.min(Math.max((l + r) / 2, estWidth / 2 + 8), window.innerWidth - estWidth / 2 - 8);

  return (
    <div ref={bar} className="quick-toolbar island" style={{ left: centre, top: `max(var(--below-bar), ${Math.round(top)}px)` }} onPointerDown={(e) => e.stopPropagation()} onDoubleClick={(e) => e.stopPropagation()}>
      {allShapes && (
        <>
          {(['rectangle', 'ellipse', 'diamond', 'cylinder'] as ElementType[]).map((type) => {
            const Icon = SHAPE_ICONS[type]!;
            return (
              <button key={type} className={selected.every((e) => e.type === type) ? 'active' : ''} title={t(CHANGE_TO[type]!)} onClick={() => changeShapeType(selectedIds, type)}>
                <Icon size={15} />
              </button>
            );
          })}
          <span className="qt-divider" />
        </>
      )}
      {(allShapes || allSticky) &&
        colors.map((c) => (
          <button
            key={c}
            className={`qt-swatch ${current === c ? 'active' : ''} ${c === 'transparent' ? 'transparent' : ''}`}
            style={{ background: c === 'transparent' ? undefined : c }}
            title={c === 'transparent' ? t('canvas.noFill') : t('canvas.fillColor', { color: c })}
            onClick={() => {
              s.record();
              s.updateElements(selectedIds, { backgroundColor: c, ...(c !== 'transparent' && allShapes ? { fillStyle: 'solid' } : {}) });
            }}
          />
        ))}
      {(allShapes || allSticky) && <span className="qt-divider" />}
      {textEls.length > 0 && (
        <>
          <span role="group" aria-label={t('canvas.textActions')} className="qt-group">
            <TextColorButton els={textEls} colors={theme.stroke} />
            <FormatToggles els={textEls} />
            <ListControls els={textEls} />
            <FontSizeSelect els={textEls} className="qt-size" />
          </span>
          <span className="qt-divider" />
        </>
      )}
      {compact && (
        <button title={t('canvas.style')} className={sheetOpen ? 'active' : ''} onClick={() => s.set({ styleSheet: !sheetOpen })}>
          <Palette size={15} />
        </button>
      )}
      {canLayout && (
        <>
          <AutoLayoutButton />
          <span className="qt-divider" />
        </>
      )}
      <button title={t('canvas.duplicate', { key: '⌘D' })} onClick={() => s.duplicateSelected()}>
        <Copy size={15} />
      </button>
      <button title={selected.every((e) => e.locked) ? t('canvas.unlock', { key: '⌘⇧L' }) : t('canvas.lock', { key: '⌘⇧L' })} className={selected.every((e) => e.locked) ? 'active' : ''} onClick={() => s.toggleLock()}>
        <Lock size={15} />
      </button>
      <button title={t('canvas.delete', { key: 'Delete' })} onClick={() => s.deleteElements(selectedIds)}>
        <Trash2 size={15} />
      </button>
    </div>
  );
}
