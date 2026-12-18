import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { parseTitle, platformKeys, splitCombos } from '../lib/keys';

/**
 * One app-wide tooltip. Any element with a `title` (or `data-tip`) gets a styled tooltip
 * that shows its label, keyboard shortcut chips and an optional description
 * (`data-tip-desc`). Native browser tooltips are suppressed by moving `title` to `data-tip`.
 */
interface Tip {
  label: string;
  keys?: string;
  desc?: string;
  rect: DOMRect;
}

const SHOW_DELAY = 450;
const WARM_WINDOW = 400;

export function Kbd({ keys }: { keys: string }) {
  return (
    <span className="kbd-group">
      {splitCombos(platformKeys(keys)).map((combo, i) => (
        <kbd key={i} className="kbd-chip">
          {combo}
        </kbd>
      ))}
    </span>
  );
}

export function TooltipLayer() {
  const [tip, setTip] = useState<Tip | null>(null);
  const [pos, setPos] = useState<{ left: number; top: number; below: boolean; arrowX: number } | null>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const timer = useRef<number | undefined>(undefined);
  const current = useRef<Element | null>(null);
  const lastHidden = useRef(0);
  const grace = useRef<number | undefined>(undefined);

  useEffect(() => {
    const hide = () => {
      window.clearTimeout(timer.current);
      if (current.current) lastHidden.current = performance.now();
      current.current = null;
      setTip(null);
    };

    const consider = (el: HTMLElement | null) => {
      if (!el || el.closest('svg title')) return hide();
      if (el === current.current) return;
      // take over the native tooltip, keeping it as the accessible name of icon-only buttons
      const native = el.getAttribute('title');
      if (native) {
        el.setAttribute('data-tip', native);
        el.removeAttribute('title');
        if (!el.hasAttribute('aria-label') && !el.hasAttribute('aria-labelledby') && !el.textContent?.trim()) el.setAttribute('aria-label', native);
      }
      const text = el.getAttribute('data-tip');
      if (!text) return hide();
      current.current = el;
      window.clearTimeout(timer.current);
      // data-tip-plain: the text is shown as it is (a board name, say), never read as a shortcut
      const { label, keys } = el.dataset.tipKeys ? { label: text, keys: el.dataset.tipKeys } : el.hasAttribute('data-tip-plain') ? { label: text } : parseTitle(text);
      const show = () => {
        if (current.current !== el || !el.isConnected) return;
        setTip({ label, keys, desc: el.dataset.tipDesc, rect: el.getBoundingClientRect() });
      };
      const warm = performance.now() - lastHidden.current < WARM_WINDOW;
      if (warm) show();
      else timer.current = window.setTimeout(show, SHOW_DELAY);
    };

    const onOver = (e: PointerEvent) => {
      if (e.pointerType === 'touch' || e.buttons) return;
      window.clearTimeout(grace.current);
      // the pointer may rest on the tooltip itself without it closing (WCAG 1.4.13)
      if (boxRef.current?.contains(e.target as Node)) return;
      consider((e.target as Element | null)?.closest?.('[title],[data-tip]') as HTMLElement | null);
    };

    // keyboard users get the same tooltip when a control takes focus (WCAG 1.4.13: Esc hides it)
    const onFocusIn = (e: FocusEvent) => {
      const el = e.target as HTMLElement | null;
      if (!el?.matches?.(':focus-visible') || !el.matches('[title],[data-tip]')) return;
      consider(el);
    };

    const onOut = (e: PointerEvent) => {
      const to = e.relatedTarget as Element | null;
      if (current.current && to && (current.current.contains(to) || boxRef.current?.contains(to))) return;
      // a moment's grace to cross the gap onto the tooltip
      window.clearTimeout(grace.current);
      grace.current = window.setTimeout(hide, 150);
    };

    document.addEventListener('pointerover', onOver);
    document.addEventListener('pointerout', onOut);
    document.addEventListener('focusin', onFocusIn);
    document.addEventListener('focusout', hide);
    window.addEventListener('pointerdown', hide, true);
    window.addEventListener('keydown', hide, true);
    window.addEventListener('wheel', hide, { passive: true });
    window.addEventListener('blur', hide);
    return () => {
      document.removeEventListener('pointerover', onOver);
      document.removeEventListener('pointerout', onOut);
      document.removeEventListener('focusin', onFocusIn);
      document.removeEventListener('focusout', hide);
      window.removeEventListener('pointerdown', hide, true);
      window.removeEventListener('keydown', hide, true);
      window.removeEventListener('wheel', hide);
      window.removeEventListener('blur', hide);
    };
  }, []);

  // place below the target (above when near the bottom), clamped to the viewport
  useLayoutEffect(() => {
    if (!tip || !boxRef.current) return setPos(null);
    const box = boxRef.current.getBoundingClientRect();
    const r = tip.rect;
    const below = r.bottom + box.height + 12 < window.innerHeight;
    const left = Math.min(window.innerWidth - box.width - 8, Math.max(8, r.left + r.width / 2 - box.width / 2));
    const top = below ? r.bottom + 8 : r.top - box.height - 8;
    const arrowX = Math.min(Math.max(r.left + r.width / 2 - left, 10), box.width - 10);
    setPos({ left, top, below, arrowX });
  }, [tip]);

  if (!tip) return null;
  return (
    <div
      ref={boxRef}
      role="tooltip"
      className={`tooltip ${pos?.below === false ? 'above' : 'below'}`}
      style={{ left: pos?.left ?? -9999, top: pos?.top ?? -9999, ['--arrow-x' as string]: `${pos?.arrowX ?? 0}px` }}
    >
      <div className="tooltip-row">
        <span>{tip.label}</span>
        {tip.keys && <Kbd keys={tip.keys} />}
      </div>
      {tip.desc && <div className="tooltip-desc">{tip.desc}</div>}
    </div>
  );
}
