import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Search } from 'lucide-react';
import { useStore, screenToWorld } from '../store/store';
import { loadIcons } from '../icons/registry';
import { ElementView } from '../render/ElementView';
import { getCommonBounds } from '../lib/geometry';
import type { XElement } from '../types';
import { useLanguage, useT } from '../i18n';
import { ALL_PARTS, PART_SETS, buildPart, partName, partSet, type PartItem, type PartSet, type PartSetId } from '../parts/sets';
import { detectDiagramType, type DetectedFrom } from '../parts/detect';
import { placePart } from '../parts/place';
import { LoadingRegion, Skeleton } from './Skeleton';

/*
 * The library panel's Shapes tab: the parts of the board's kind of diagram (parts/detect.ts works
 * the kind out), another kind picked from the list, or a search through every kind's parts. A part
 * is placed by a click, a tap, Enter or Space (in the middle of the view), or dragged onto the board
 * with a mouse, a pen, or a finger (press and hold, then drag). parts/place.ts fits it to what's
 * there: a card into a column, a message between lifelines, a box joined to the selected shape.
 */

const FROM_KEYS = {
  template: 'parts.fromTemplate',
  code: 'parts.fromCode',
  parts: 'parts.fromParts',
  content: 'parts.fromContent',
  none: 'parts.fromNone',
} as const satisfies Record<DetectedFrom, string>;

/** How long a finger rests on a part before it can be dragged (a quicker move scrolls the list). */
const HOLD_MS = 300;
/** How far a mouse or pen moves before a press becomes a drag. */
const DRAG_PX = 6;

function Preview({ elements }: { elements: XElement[] }) {
  const b = getCommonBounds(elements);
  if (!b) return null;
  const pad = Math.max(8, Math.max(b.maxX - b.minX, b.maxY - b.minY) * 0.04);
  const w = b.maxX - b.minX + pad * 2;
  // tall parts (a lifeline, a column) show their top, big enough to make out
  const h = Math.min(b.maxY - b.minY + pad * 2, w * 1.4);
  return (
    <svg viewBox={`${b.minX - pad} ${b.minY - pad} ${w} ${h}`} width="100%" height="72" direction="ltr" aria-hidden="true">
      {elements.map((el) => (
        <ElementView key={el.id} el={el} still />
      ))}
    </svg>
  );
}

interface Drag {
  item: PartItem;
  set: PartSet;
  pointerId: number;
  touch: boolean;
  start: [number, number];
  active: boolean;
  timer?: number;
}

export function PartsTab({ onMoreIcons }: { onMoreIcons: (group: NonNullable<PartSet['moreIcons']>) => void }) {
  const t = useT();
  const lang = useLanguage();
  const style = useStore((s) => s.style);
  const elements = useStore((s) => s.elements);
  const code = useStore((s) => s.code);
  const selectedIds = useStore((s) => s.selectedIds);
  const chosen = useStore((s) => s.partsSet);
  const set = useStore((s) => s.set);
  const [query, setQuery] = useState('');
  const [built, setBuilt] = useState<Map<string, XElement[]> | null>(null);
  const [ghost, setGhost] = useState<{ item: PartItem; x: number; y: number } | null>(null);
  const drag = useRef<Drag | null>(null);
  const dragged = useRef(false);
  const gridRef = useRef<HTMLDivElement>(null);
  const hintId = useId();
  const selectId = useId();

  const detected = useMemo(() => detectDiagramType(elements, code, selectedIds), [elements, code, selectedIds]);
  const current = partSet(chosen ?? detected.set);

  // previews in the current look and language; parts use icons, so the icon sets load first
  useEffect(() => {
    let cancelled = false;
    loadIcons().then(() => {
      if (!cancelled) setBuilt(new Map(ALL_PARTS.map(({ item }) => [item.id, buildPart(item, style)])));
    });
    return () => {
      cancelled = true;
    };
  }, [style, lang]);

  // a finger held on a part drags it: stop the list scrolling under it (touch-action is fixed at touchstart)
  useEffect(() => {
    const grid = gridRef.current;
    if (!grid) return;
    const hold = (e: TouchEvent) => drag.current?.active && e.cancelable && e.preventDefault();
    grid.addEventListener('touchmove', hold, { passive: false });
    return () => grid.removeEventListener('touchmove', hold);
  });

  const q = query.toLowerCase().trim();
  const sections: { set: PartSet; items: PartItem[] }[] = q
    ? PART_SETS.map((s) => ({
        set: s,
        items: ALL_PARTS.filter((p) => p.set === s && q.split(/\s+/).every((w) => `${partName(p.item)} ${p.item.tags ?? ''} ${t(s.labelKey)} ${s.tags} ${p.item.id}`.toLowerCase().includes(w))).map((p) => p.item),
      })).filter((s) => s.items.length)
    : [{ set: current, items: current.items }];

  const stopDrag = () => {
    if (drag.current?.timer) window.clearTimeout(drag.current.timer);
    drag.current = null;
    setGhost(null);
    document.body.classList.remove('dragging-part');
  };
  const begin = (d: Drag, x: number, y: number) => {
    d.active = true;
    dragged.current = true;
    document.body.classList.add('dragging-part');
    setGhost({ item: d.item, x, y });
  };

  const onPointerDown = (e: React.PointerEvent<HTMLButtonElement>, item: PartItem, s: PartSet) => {
    if (e.button !== 0) return;
    dragged.current = false;
    const d: Drag = { item, set: s, pointerId: e.pointerId, touch: e.pointerType === 'touch', start: [e.clientX, e.clientY], active: false };
    drag.current = d;
    if (d.touch) {
      const [x, y] = d.start;
      d.timer = window.setTimeout(() => drag.current === d && begin(d, x, y), HOLD_MS);
    } else e.currentTarget.setPointerCapture?.(e.pointerId);
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d || d.pointerId !== e.pointerId) return;
    const moved = Math.hypot(e.clientX - d.start[0], e.clientY - d.start[1]);
    if (!d.active) {
      // a finger that moves before the hold is up scrolls the list
      if (d.touch) {
        if (moved > 10) stopDrag();
        return;
      }
      if (moved < DRAG_PX) return;
      begin(d, e.clientX, e.clientY);
    }
    setGhost({ item: d.item, x: e.clientX, y: e.clientY });
  };
  const onPointerUp = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d || d.pointerId !== e.pointerId) return;
    if (d.active) {
      const target = document.elementFromPoint(e.clientX, e.clientY);
      if (target?.closest('.canvas-container') && !target.closest('.side-panel')) {
        void placePart(d.item, d.set, screenToWorld(e.clientX, e.clientY, useStore.getState().viewport), 'drop');
      }
    }
    stopDrag();
  };

  /** Arrow keys move between parts, row by row as laid out. */
  const onGridKey = (e: React.KeyboardEvent) => {
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(e.key)) return;
    const items = [...(gridRef.current?.querySelectorAll<HTMLButtonElement>('.lib-item') ?? [])];
    const i = items.indexOf(document.activeElement as HTMLButtonElement);
    if (i < 0) return;
    e.preventDefault();
    e.stopPropagation();
    const perRow = Math.max(1, items.filter((b) => b.offsetTop === items[0].offsetTop).length);
    const rtl = getComputedStyle(e.currentTarget).direction === 'rtl';
    const step = { ArrowLeft: rtl ? 1 : -1, ArrowRight: rtl ? -1 : 1, ArrowUp: -perRow, ArrowDown: perRow, Home: -i, End: items.length - 1 - i }[e.key]!;
    items[Math.min(items.length - 1, Math.max(0, i + step))]?.focus();
  };

  return (
    <>
      <div className="parts-type">
        <label htmlFor={selectId}>{t('parts.diagramType')}</label>
        <select
          id={selectId}
          value={current.id}
          onChange={(e) => set({ partsSet: e.target.value === detected.set ? null : (e.target.value as PartSetId) })}
          onKeyDown={(e) => e.stopPropagation()}
          aria-describedby={`${selectId}-from`}
        >
          {PART_SETS.map((s) => (
            <option key={s.id} value={s.id}>
              {s.id === detected.set && detected.from !== 'none' ? t('parts.thisBoard', { name: t(s.labelKey) }) : t(s.labelKey)}
            </option>
          ))}
        </select>
      </div>
      <p className="hint parts-from" id={`${selectId}-from`}>
        {chosen && chosen !== detected.set ? (
          <>
            {t('parts.chosen')}{' '}
            <button className="link-btn" onClick={() => set({ partsSet: null })}>
              {t('parts.useDetected')}
            </button>
          </>
        ) : (
          t(FROM_KEYS[detected.from])
        )}
      </p>
      <div className="search">
        <Search size={14} />
        <input aria-label={t('parts.search')} placeholder={t('parts.search')} value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => e.stopPropagation()} />
      </div>
      <LoadingRegion className="panel-scroll shapes-tab" busy={!built} label={t('loading.icons')}>
        <div ref={gridRef} onKeyDown={onGridKey} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={stopDrag}>
          {sections.map(({ set: s, items }) => (
            <section key={s.id} aria-label={t(s.labelKey)} data-set={s.id}>
              {q && <h4>{t(s.labelKey)}</h4>}
              <div className="lib-grid">
                {items.map((item) => {
                  const els = built?.get(item.id);
                  return els ? (
                    <button
                      key={item.id}
                      className="lib-item"
                      data-shape={item.id}
                      aria-describedby={hintId}
                      onPointerDown={(e) => onPointerDown(e, item, s)}
                      onContextMenu={(e) => e.preventDefault()}
                      onClick={() => {
                        // the click that ends a drag isn't a tap
                        if (dragged.current) return void (dragged.current = false);
                        void placePart(item, s);
                      }}
                    >
                      <Preview elements={els} />
                      <div className="lib-meta">
                        <span>{partName(item)}</span>
                      </div>
                    </button>
                  ) : (
                    <Skeleton key={item.id} className="lib-item" radius={8} />
                  );
                })}
              </div>
              {!q && s.moreIcons && (
                <button className="pill show-more" onClick={() => onMoreIcons(s.moreIcons!)}>
                  {t('parts.moreIcons')}
                </button>
              )}
            </section>
          ))}
        </div>
        {!sections.length && <p className="hint">{t('parts.noMatch', { query })}</p>}
        <p className="hint" id={hintId}>
          {t('parts.hint')}
        </p>
      </LoadingRegion>
      {ghost &&
        built?.get(ghost.item.id) &&
        createPortal(
          <div className="part-ghost" style={{ left: ghost.x, top: ghost.y }} aria-hidden="true">
            <Preview elements={built.get(ghost.item.id)!} />
          </div>,
          document.body,
        )}
    </>
  );
}
