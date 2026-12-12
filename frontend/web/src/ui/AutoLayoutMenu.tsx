import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, ChevronUp, LayoutArrowDown, LayoutArrowRight, Wand } from 'lucide-react';
import { isRTL, useT } from '../i18n';
import { runAction } from '../actions/registry';
import { useFitInViewport } from './fitInViewport';

const ITEMS = [
  { id: 'layout.auto', icon: Wand, label: 'canvas.layoutAuto', keys: '⌥⇧L' },
  { id: 'layout.vertical', icon: LayoutArrowDown, label: 'canvas.layoutVertical', keys: '⌥⇧V' },
  { id: 'layout.horizontal', icon: LayoutArrowRight, label: 'canvas.layoutHorizontal', keys: '⌥⇧H' },
] as const;
const POP_WIDTH = 250;

/**
 * The auto-layout button, in the toolbar above a selection and in the bar at the bottom: a small menu
 * with Auto (the way the diagram already flows) and the two directions. `up` opens it above the button.
 * The menu is placed by the window, outside the toolbar (like the text colour palette): the toolbar
 * scrolls sideways on a phone and is moved with a transform, which would clip and shift it.
 */
export function AutoLayoutButton({ up = false, className = 'qt-layout', testId = 'auto-layout' }: { up?: boolean; className?: string; testId?: string } = {}) {
  const t = useT();
  const [pos, setPos] = useState<{ left: number; top?: number; bottom?: number } | null>(null);
  const open = !!pos;
  const btn = useRef<HTMLButtonElement>(null);
  const pop = useRef<HTMLDivElement>(null);
  const id = useId();
  useFitInViewport(pop, open, [pos?.left, pos?.top, pos?.bottom]);

  const close = (refocus: boolean) => {
    setPos(null);
    if (refocus) btn.current?.focus();
  };

  useEffect(() => {
    if (!open) return;
    pop.current?.querySelector<HTMLElement>('button')?.focus();
    const away = (e: PointerEvent) => {
      const target = e.target as Node;
      if (!pop.current?.contains(target) && !btn.current?.contains(target)) close(false);
    };
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopImmediatePropagation();
      close(true);
    };
    window.addEventListener('pointerdown', away, true);
    window.addEventListener('keydown', key, true);
    return () => {
      window.removeEventListener('pointerdown', away, true);
      window.removeEventListener('keydown', key, true);
    };
  }, [open]);

  const toggle = () => {
    if (open) return close(false);
    const r = btn.current!.getBoundingClientRect();
    const left = isRTL() ? r.right - POP_WIDTH : r.left;
    // above the button: placed by its bottom edge, so the menu's own height doesn't matter
    setPos({ left: Math.max(8, Math.min(left, window.innerWidth - POP_WIDTH - 8)), ...(up ? { bottom: window.innerHeight - r.top + 6 } : { top: r.bottom + 6 }) });
  };

  // arrow keys move between the two items, as in any menu
  const onMenuKey = (e: React.KeyboardEvent) => {
    const items = [...(pop.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [])];
    const i = items.indexOf(document.activeElement as HTMLElement);
    const step = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0;
    if (e.key === 'Home' || e.key === 'End') {
      e.preventDefault();
      items[e.key === 'Home' ? 0 : items.length - 1]?.focus();
    } else if (step) {
      e.preventDefault();
      items[(i + step + items.length) % items.length]?.focus();
    } else if (e.key === 'Tab') close(false);
  };

  return (
    <>
      <button
        ref={btn}
        type="button"
        className={`${className} ${open ? (up ? 'on' : 'active') : ''}`}
        title={t('canvas.autoLayout')}
        aria-label={t('canvas.autoLayout')}
        data-tip-desc={t('canvas.autoLayoutTip')}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        data-testid={testId}
        onClick={toggle}
      >
        <LayoutArrowDown size={15} />
        {up ? <ChevronUp size={10} aria-hidden="true" /> : <ChevronDown size={10} aria-hidden="true" />}
      </button>
      {pos &&
        createPortal(
        <div ref={pop} id={id} role="menu" aria-label={t('canvas.autoLayout')} className="qt-layout-pop island" style={{ ...pos, width: POP_WIDTH }} onKeyDown={onMenuKey}>
          {ITEMS.map((it) => (
            <button
              key={it.id}
              type="button"
              role="menuitem"
              className="menu-item"
              onClick={() => {
                close(true);
                runAction(it.id);
              }}
            >
              <it.icon size={16} aria-hidden="true" />
              <span className="menu-label">{t(it.label)}</span>
              <kbd className="menu-hint" dir="ltr">
                {it.keys}
              </kbd>
            </button>
          ))}
        </div>,
        document.body,
      )}
    </>
  );
}
