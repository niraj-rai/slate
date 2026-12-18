import {
  ArrowRight,
  Circle,
  Cylinder,
  Diamond,
  Eraser,
  Frame,
  Hand,
  Image as ImageIcon,
  Lock,
  LockOpen,
  Minus,
  MousePointer2,
  Pencil,
  Square,
  StickyNote,
  Table as TableIcon,
  BookKey,
  Type,
  Wand2,
  Shapes,
  MoreHorizontal,
} from 'lucide-react';
import { Fragment, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { ToolType } from '../types';
import { useStore } from '../store/store';
import { edgeInsets, useFitInViewport } from './fitInViewport';
import { PHONE_QUERY, toolbarAtBottom } from './layout';
import { useScrollFade } from './useScrollFade';
import { pickFile } from '../lib/export';
import { insertImageFile } from '../lib/insert';
import { useLanguage, useT, type TKey } from '../i18n';
import { canPlace } from '../a11y/canvasA11y';
import { announce } from '../a11y/announce';
import { onMenuKeyDown } from '../a11y/menu';

// tools in groups (navigate · shapes · connectors · draw & annotate · present), divided in the bar
const TOOLS: { tool: ToolType; icon: React.ElementType; label: TKey; key: string; group: number }[] = [
  { tool: 'hand', icon: Hand, label: 'toolbar.hand', key: 'H', group: 0 },
  { tool: 'selection', icon: MousePointer2, label: 'toolbar.select', key: 'V', group: 0 },
  { tool: 'rectangle', icon: Square, label: 'toolbar.rectangle', key: 'R', group: 1 },
  { tool: 'diamond', icon: Diamond, label: 'toolbar.diamond', key: 'D', group: 1 },
  { tool: 'ellipse', icon: Circle, label: 'toolbar.ellipse', key: 'O', group: 1 },
  { tool: 'cylinder', icon: Cylinder, label: 'toolbar.cylinder', key: 'C', group: 1 },
  { tool: 'arrow', icon: ArrowRight, label: 'toolbar.arrow', key: 'A', group: 2 },
  { tool: 'line', icon: Minus, label: 'toolbar.line', key: 'L', group: 2 },
  { tool: 'freedraw', icon: Pencil, label: 'toolbar.draw', key: 'P', group: 3 },
  { tool: 'text', icon: Type, label: 'toolbar.text', key: 'T', group: 3 },
  { tool: 'sticky', icon: StickyNote, label: 'toolbar.sticky', key: 'S', group: 3 },
  { tool: 'table', icon: TableIcon, label: 'toolbar.table', key: 'B', group: 3 },
  { tool: 'legend', icon: BookKey, label: 'toolbar.legend', key: 'Y', group: 4 },
  { tool: 'eraser', icon: Eraser, label: 'toolbar.eraser', key: 'E', group: 3 },
  { tool: 'frame', icon: Frame, label: 'toolbar.frame', key: 'F', group: 4 },
  { tool: 'laser', icon: Wand2, label: 'toolbar.laser', key: 'K', group: 4 },
];

const TOOL_TIPS: Partial<Record<ToolType, TKey>> = {
  hand: 'toolbar.tipHand',
  selection: 'toolbar.tipSelect',
  rectangle: 'toolbar.tipRectangle',
  diamond: 'toolbar.tipDiamond',
  ellipse: 'toolbar.tipEllipse',
  cylinder: 'toolbar.tipCylinder',
  arrow: 'toolbar.tipArrow',
  line: 'toolbar.tipLine',
  freedraw: 'toolbar.tipDraw',
  text: 'toolbar.tipText',
  sticky: 'toolbar.tipSticky',
  table: 'toolbar.tipTable',
  legend: 'toolbar.tipLegend',
  frame: 'toolbar.tipFrame',
  eraser: 'toolbar.tipEraser',
  laser: 'toolbar.tipLaser',
};

/** Tools moved into the "More tools" menu first when the bar runs out of room. */
// the last few only go on the smallest phones, where touch-sized buttons leave room for little else
const OVERFLOW_ORDER: ToolType[] = ['legend', 'table', 'laser', 'eraser', 'frame', 'cylinder', 'line', 'hand', 'sticky', 'diamond', 'ellipse', 'text', 'arrow', 'freedraw', 'rectangle'];
const GAP = 10; // breathing room to the side groups
const DIVIDER = 9; // 1px line + 2px margins + the 2px gaps around it

/** Button size from the stylesheet (it grows on big screens and touch screens), plus the 2px gap. */
function buttonSize() {
  return (parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--tool')) || 32) + 2;
}

/** Number of dividers between the groups that still have a visible tool. */
function groupDividers(hidden: Set<ToolType>) {
  return new Set(TOOLS.filter((t) => !hidden.has(t.tool)).map((t) => t.group)).size - 1;
}

interface Layout {
  /** null: centred by CSS on its real width (the estimate below can be a few pixels out) */
  left: number | null;
  hidden: Set<ToolType>;
  /** image + library buttons move into the menu when space is tight */
  compactExtras: boolean;
}

function computeLayout(): Layout {
  const W = window.innerWidth;
  const mobile = toolbarAtBottom();
  // phones: every tool stays in the bar, which swipes sideways, and CSS centres it
  if (mobile && matchMedia(PHONE_QUERY).matches) return { left: null, hidden: new Set(), compactExtras: false };
  // kept clear of the screen edges and the safe areas (notch, rounded corners)
  const edges = edgeInsets();
  // the board's own width, which is less than the window's while Copilot is docked beside it
  const board = document.querySelector('.app')?.clientWidth || W;
  // on desktop the bar sits between the left and right groups; on mobile it moves to the bottom
  // the groups swap sides in a right-to-left language, so take whichever is on the left
  const groups = ['.top-left', '.top-right'].map((s) => document.querySelector(s)?.getBoundingClientRect());
  const [onLeft, onRight] = groups[0] && groups[1] && groups[0].left > groups[1].left ? [groups[1], groups[0]] : groups;
  const leftEdge = mobile ? edges.left : (onLeft?.right ?? edges.left - GAP) + GAP;
  const rightEdge = mobile ? W - edges.right : (onRight?.left ?? board - edges.right + GAP) - GAP;
  const avail = rightEdge - leftEdge;
  const BTN = buttonSize();
  const fixed = 8 + BTN + DIVIDER; // padding + lock + divider
  const extras = DIVIDER + BTN * 2; // divider + image + library
  const width = (n: number, more: boolean, extrasShown: boolean, hiddenSet: Set<ToolType>) =>
    fixed + n * BTN + Math.max(0, groupDividers(hiddenSet)) * DIVIDER + (extrasShown ? extras : DIVIDER) + (more ? BTN : 0);

  let hidden = 0;
  let compactExtras = false;
  while (hidden <= OVERFLOW_ORDER.length) {
    const visible = TOOLS.length - hidden;
    const more = hidden > 0 || compactExtras;
    if (width(visible, more, !compactExtras, new Set(OVERFLOW_ORDER.slice(0, hidden))) <= avail) break;
    if (!compactExtras && hidden >= 2) compactExtras = true;
    else hidden++;
  }
  hidden = Math.min(hidden, OVERFLOW_ORDER.length);
  const total = width(TOOLS.length - hidden, hidden > 0 || compactExtras, !compactExtras, new Set(OVERFLOW_ORDER.slice(0, hidden)));
  // centre on the board when that fits, otherwise centre in the free space
  const centred = (mobile ? W : board) / 2 - total / 2;
  const left = centred >= leftEdge && centred + total <= rightEdge ? null : leftEdge + Math.max(0, (avail - total) / 2);
  return { left, hidden: new Set(OVERFLOW_ORDER.slice(0, hidden)), compactExtras };
}

export function Toolbar() {
  const t = useT();
  const tool = useStore((s) => s.tool);
  const locked = useStore((s) => s.toolLocked);
  const set = useStore((s) => s.set);
  const setTool = useStore((s) => s.setTool);
  const panel = useStore((s) => s.panel);
  const profile = useStore((s) => s.profile);
  const boardName = useStore((s) => s.boardName);
  // a new language can change the side groups' width and, for right-to-left, swap their sides
  const lang = useLanguage();
  const [layout, setLayout] = useState<Layout | null>(null);
  const [moreOpen, setMoreOpen] = useState(false);
  const moreRef = useRef<HTMLDivElement>(null);
  const moreMenu = useRef<HTMLDivElement>(null);
  useFitInViewport(moreMenu, moreOpen);
  const strip = useRef<HTMLDivElement>(null);
  useScrollFade(strip);

  // on a phone the bar swipes sideways: bring the picked tool into view (a shortcut, a menu, a tour)
  // (only the strip scrolls: scrollIntoView could also shift the board's own containers)
  useEffect(() => {
    const el = strip.current;
    const btn = el?.querySelector<HTMLElement>('.tool-btn[aria-pressed="true"]');
    if (!el || !btn || el.scrollWidth <= el.clientWidth) return;
    const s = el.getBoundingClientRect();
    const b = btn.getBoundingClientRect();
    const pad = 24; // clear of the faded edge
    if (b.left < s.left + pad) el.scrollBy({ left: b.left - s.left - pad, behavior: 'smooth' });
    else if (b.right > s.right - pad) el.scrollBy({ left: b.right - s.right + pad, behavior: 'smooth' });
  }, [tool]);

  // re-measure on resize, whenever the side groups or the board change size, and when they swap sides
  useLayoutEffect(() => {
    const update = () => setLayout(computeLayout());
    update();
    const ro = new ResizeObserver(update);
    document.querySelectorAll('.app, .top-left, .top-right').forEach((el) => ro.observe(el));
    window.addEventListener('resize', update);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', update);
    };
  }, [panel, profile, boardName, lang]);

  useEffect(() => {
    if (!moreOpen) return;
    const close = (e: PointerEvent) => !moreRef.current?.contains(e.target as Node) && setMoreOpen(false);
    window.addEventListener('pointerdown', close);
    return () => window.removeEventListener('pointerdown', close);
  }, [moreOpen]);

  const hidden = layout?.hidden ?? new Set<ToolType>();
  const overflowTools = TOOLS.filter((x) => hidden.has(x.tool));
  const activeHidden = overflowTools.find((x) => x.tool === tool);
  const showMore = overflowTools.length > 0 || !!layout?.compactExtras;
  const MoreIcon = activeHidden?.icon ?? MoreHorizontal;

  // picked from the keyboard: go to the canvas, where Enter places the shape (no dragging needed)
  const pickTool = (id: ToolType, label: string, keyboard: boolean) => {
    setTool(id);
    if (!keyboard || !canPlace(id)) return;
    document.querySelector<HTMLElement>('.canvas-container')?.focus();
    announce(t('a11y.toolPicked', { tool: label }));
  };

  const insertImage = async () => {
    const f = await pickFile('image/*');
    if (f) insertImageFile(f);
  };

  return (
    <div className="toolbar island" data-tour="toolbar" style={!layout ? { visibility: 'hidden' } : layout.left === null ? undefined : { left: layout.left, transform: 'none' }}>
      {/* a plain wrapper on wide screens; on phones the strip that swipes sideways */}
      <div className="bar-strip" ref={strip}>
      <button
        className={`tool-btn ${locked ? 'active' : ''}`}
        title={t('toolbar.keepActive', { key: 'Q' })}
        data-tip-desc={t('toolbar.keepActiveTip')}
        onClick={() => set({ toolLocked: !locked })}
        aria-label={t('toolbar.keepActive', { key: 'Q' })}
        aria-pressed={locked}
      >
        {locked ? <Lock size={17} /> : <LockOpen size={17} />}
      </button>
      <div className="divider" />
      {TOOLS.filter((x) => !hidden.has(x.tool)).map(({ tool: id, icon: Icon, label, key, group }, i, shown) => (
        <Fragment key={id}>
          {i > 0 && shown[i - 1].group !== group && <div className="divider" />}
          <button
            className={`tool-btn ${tool === id ? 'active' : ''}`}
            title={t('toolbar.toolWithKey', { tool: t(label), key })}
            // the name keeps the visible shortcut letter (WCAG 2.5.3)
            aria-label={`${t(label)} (${key})`}
            aria-keyshortcuts={key}
            aria-pressed={tool === id}
            data-tip-desc={TOOL_TIPS[id] && t(TOOL_TIPS[id])}
            data-tour={`tool-${id}`}
            onClick={(e) => pickTool(id, t(label), e.detail === 0)}
          >
            <Icon size={18} />
            <span className="kbd">{key}</span>
          </button>
        </Fragment>
      ))}
      <div className="divider" />
      {!layout?.compactExtras && (
        <>
          <button className="tool-btn" title={t('toolbar.insertImage')} data-tip-desc={t('toolbar.insertImageTip')} onClick={insertImage}>
            <ImageIcon size={18} />
          </button>
          <button
            className={`tool-btn ${panel === 'library' ? 'active' : ''}`}
            title={t('toolbar.library')}
            data-tip-desc={t('toolbar.libraryTip')}
            data-tour="library"
            onClick={() => set({ panel: panel === 'library' ? null : 'library' })}
          >
            <Shapes size={18} />
          </button>
        </>
      )}
      {showMore && (
        <div
          className="toolbar-more"
          ref={moreRef}
          onKeyDown={(e) => {
            if (!moreOpen) return;
            onMenuKeyDown(e);
            if (e.key !== 'Escape') return;
            e.stopPropagation();
            setMoreOpen(false);
            moreRef.current?.querySelector<HTMLElement>(':scope > button')?.focus();
          }}
        >
          <button
            className={`tool-btn ${activeHidden || moreOpen ? 'active' : ''}`}
            title={activeHidden ? t('toolbar.moreToolsActive', { tool: t(activeHidden.label) }) : t('toolbar.moreTools')}
            data-tip-desc={t('toolbar.moreToolsTip')}
            onClick={() => setMoreOpen(!moreOpen)}
            aria-expanded={moreOpen}
          >
            <MoreIcon size={18} />
          </button>
          {moreOpen && (
            <div className="dropdown island toolbar-more-menu" ref={moreMenu}>
              {overflowTools.map(({ tool: id, icon: Icon, label, key }) => (
                <button
                  key={id}
                  className={`menu-item ${tool === id ? 'active' : ''}`}
                  onClick={(e) => {
                    pickTool(id, t(label), e.detail === 0);
                    setMoreOpen(false);
                  }}
                >
                  <Icon size={16} />
                  <span>{t(label)}</span>
                  <kbd>{key}</kbd>
                </button>
              ))}
              {layout?.compactExtras && (
                <>
                  {overflowTools.length > 0 && <hr />}
                  <button
                    className="menu-item"
                    onClick={() => {
                      setMoreOpen(false);
                      insertImage();
                    }}
                  >
                    <ImageIcon size={16} />
                    <span>{t('toolbar.insertImage')}</span>
                  </button>
                  <button
                    className="menu-item"
                    onClick={() => {
                      setMoreOpen(false);
                      set({ panel: 'library' });
                    }}
                  >
                    <Shapes size={16} />
                    <span>{t('toolbar.library')}</span>
                  </button>
                </>
              )}
            </div>
          )}
        </div>
      )}
      </div>
    </div>
  );
}
