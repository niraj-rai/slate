import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useT, isRTL } from '../i18n';

/**
 * Drag handle on the left edge of the side panels (code, AI, library, frames). The width is shared
 * by all of them and remembered in this browser. Double-click resets it; arrow keys work too, and two
 * small buttons beside it step through a few widths, for people who can't drag (WCAG 2.5.7). A plain
 * click on the handle itself does nothing, so a stray click never changes the layout.
 */

const KEY = 'slate:panel-width';
export const PANEL_DEFAULT = 380;
const MIN = 320;
/** wide enough for long code lines, while leaving most of the board visible */
const maxWidth = () => Math.max(MIN, Math.min(820, Math.round(window.innerWidth * 0.6)));
const clamp = (w: number) => Math.round(Math.min(maxWidth(), Math.max(MIN, w)));

function stored(): number {
  try {
    const v = Number(localStorage.getItem(KEY));
    return v ? clamp(v) : PANEL_DEFAULT;
  } catch {
    return PANEL_DEFAULT;
  }
}

function apply(w: number) {
  document.documentElement.style.setProperty('--panel-w', `${w}px`);
}

/** Widths the wider / narrower buttons step through. */
const steps = () => [...new Set([MIN, PANEL_DEFAULT, Math.round((PANEL_DEFAULT + maxWidth()) / 2), maxWidth()].map(clamp))];

function save(w: number) {
  try {
    if (w === PANEL_DEFAULT) localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, String(w));
  } catch {
    /* private mode: the width just isn't remembered */
  }
}

export function PanelResizer() {
  const t = useT();
  const [width, setWidth] = useState(stored);
  const [dragging, setDragging] = useState(false);
  const start = useRef<{ x: number; w: number; moved: boolean } | null>(null);

  useEffect(() => apply(width), [width]);
  // keep it within bounds when the window gets smaller
  useEffect(() => {
    const onResize = () => setWidth((w) => clamp(w));
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const set = (w: number) => {
    const c = clamp(w);
    setWidth(c);
    save(c);
  };

  const wider = steps().find((x) => x > width + 1);
  const narrower = [...steps()].reverse().find((x) => x < width - 1);
  // the arrows point the way the panel's free edge moves (mirrored in right-to-left languages)
  const [WiderIcon, NarrowerIcon] = isRTL() ? [ChevronRight, ChevronLeft] : [ChevronLeft, ChevronRight];

  return (
    <>
      <div
        className={`panel-resizer${dragging ? ' dragging' : ''}`}
        role="separator"
        aria-orientation="vertical"
        aria-label={t('app.resizePanel')}
        aria-valuemin={MIN}
        aria-valuemax={maxWidth()}
        aria-valuenow={width}
        tabIndex={0}
        title={t('app.resizePanelTip')}
        onPointerDown={(e) => {
          if (e.button !== 0) return;
          e.preventDefault();
          e.currentTarget.setPointerCapture(e.pointerId);
          start.current = { x: e.clientX, w: width, moved: false };
          setDragging(true);
          document.body.classList.add('resizing-panel');
        }}
        onPointerMove={(e) => {
          if (!start.current) return;
          if (Math.abs(e.clientX - start.current.x) > 3) start.current.moved = true;
          if (!start.current.moved) return;
          // the panel is on the right (left in a right-to-left language), so dragging away from that edge makes it wider
          const away = isRTL() ? e.clientX - start.current.x : start.current.x - e.clientX;
          setWidth(clamp(start.current.w + away));
        }}
        onPointerUp={() => {
          if (!start.current) return;
          const moved = start.current.moved;
          start.current = null;
          setDragging(false);
          document.body.classList.remove('resizing-panel');
          if (moved) save(width);
        }}
        onLostPointerCapture={() => {
          start.current = null;
          setDragging(false);
          document.body.classList.remove('resizing-panel');
        }}
        onDoubleClick={() => set(PANEL_DEFAULT)}
        onKeyDown={(e) => {
          const step = e.shiftKey ? 80 : 20;
          const [widerKey, narrowerKey] = isRTL() ? ['ArrowRight', 'ArrowLeft'] : ['ArrowLeft', 'ArrowRight'];
          if (e.key === widerKey) set(width + step);
          else if (e.key === narrowerKey) set(width - step);
          else if (e.key === 'Home') set(maxWidth());
          else if (e.key === 'End') set(MIN);
          else return;
          e.preventDefault();
          e.stopPropagation();
        }}
      />
      <div className="panel-width-steps">
        <button className="icon-btn ghost" disabled={wider === undefined} onClick={() => wider !== undefined && set(wider)} title={t('app.panelWider')} aria-label={t('app.panelWider')}>
          <WiderIcon size={14} aria-hidden />
        </button>
        <button className="icon-btn ghost" disabled={narrower === undefined} onClick={() => narrower !== undefined && set(narrower)} title={t('app.panelNarrower')} aria-label={t('app.panelNarrower')}>
          <NarrowerIcon size={14} aria-hidden />
        </button>
      </div>
    </>
  );
}
