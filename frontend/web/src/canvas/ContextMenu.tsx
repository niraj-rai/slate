import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronLeft, ChevronRight } from 'lucide-react';
import type { Point } from '../types';
import { getAction, isEnabled, runAction } from '../actions/registry';
import { useStore } from '../store/store';
import { platformKeys } from '../lib/keys';
import { pasteFromClipboard } from '../lib/paste';
import { t, useT } from '../i18n';
import type { MenuEntry } from './contextMenuModel';
import { placeMenu } from './gestures';
import { useFitInViewport } from '../ui/fitInViewport';

export interface ContextMenuState {
  /** Where it opens (screen coordinates). */
  at: Point;
  /** The canvas point under it (world coordinates), where Paste puts things. */
  world: Point;
  entries: MenuEntry[];
  label: string;
}

/**
 * The canvas context menu (right-click, long press, the Menu key or Shift+F10). Arrow keys move,
 * Enter or Space runs, Right opens a submenu and Left or Esc goes back; Esc or Tab closes it.
 */
export function ContextMenu({ menu, onClose }: { menu: ContextMenuState; onClose: (refocus: boolean) => void }) {
  useT();
  const ref = useRef<HTMLDivElement>(null);
  const [sub, setSub] = useState<Extract<MenuEntry, { kind: 'submenu' }> | null>(null);
  const [pos, setPos] = useState<Point>(menu.at);
  // The press that opened the menu (a long press, a Mac Ctrl-click) ends with a click right where the
  // menu now is: items only respond to a press that starts inside the menu, or to the keyboard.
  const armed = useRef(false);
  const pressed = (e: React.MouseEvent) => armed.current || e.detail === 0;
  const s = useStore();
  const entries = sub ? sub.items : menu.entries;

  const items = () => [...(ref.current?.querySelectorAll<HTMLElement>('[role^="menuitem"]:not([aria-disabled="true"])') ?? [])];

  // keep it on screen once its size is known, and put focus on the first item
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    setPos(placeMenu(menu.at, { width: el.offsetWidth, height: el.offsetHeight }, { width: window.innerWidth, height: window.innerHeight }));
    items()[0]?.focus();
  }, [menu, sub]);

  // and inside the safe area, above the on-screen keyboard
  useFitInViewport(ref, true, [pos[0], pos[1], sub]);

  // a press anywhere else closes it
  useEffect(() => {
    const away = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) onClose(false);
    };
    const blur = () => onClose(false);
    window.addEventListener('pointerdown', away, true);
    window.addEventListener('blur', blur);
    window.addEventListener('resize', blur);
    return () => {
      window.removeEventListener('pointerdown', away, true);
      window.removeEventListener('blur', blur);
      window.removeEventListener('resize', blur);
    };
  }, [onClose]);

  const run = (id: string) => {
    onClose(true);
    // Paste goes where the menu was opened
    if (id === 'paste') void pasteFromClipboard(menu.world);
    else runAction(id);
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    // the board's own shortcuts (Esc deselects, arrows nudge) must not see keys meant for the menu
    e.stopPropagation();
    e.nativeEvent.stopImmediatePropagation();
    const list = items();
    const i = list.indexOf(document.activeElement as HTMLElement);
    const rtl = document.documentElement.dir === 'rtl';
    const forward = rtl ? 'ArrowLeft' : 'ArrowRight';
    const back = rtl ? 'ArrowRight' : 'ArrowLeft';
    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault();
        list[(i + 1) % list.length]?.focus();
        return;
      case 'ArrowUp':
        e.preventDefault();
        list[(i - 1 + list.length) % list.length]?.focus();
        return;
      case 'Home':
        e.preventDefault();
        list[0]?.focus();
        return;
      case 'End':
        e.preventDefault();
        list[list.length - 1]?.focus();
        return;
      case 'Escape':
        e.preventDefault();
        if (sub) setSub(null);
        else onClose(true);
        return;
      case 'Tab':
        e.preventDefault();
        onClose(true);
        return;
      default:
        if (e.key === back && sub) {
          e.preventDefault();
          setSub(null);
        } else if (e.key === forward && document.activeElement?.getAttribute('aria-haspopup')) {
          e.preventDefault();
          (document.activeElement as HTMLElement).click();
        }
    }
  };

  const render = (entry: MenuEntry, i: number) => {
    if (entry.kind === 'separator') return <div key={`sep-${i}`} role="separator" className="context-menu-sep" />;
    if (entry.kind === 'submenu')
      return (
        <button key={entry.label} type="button" role="menuitem" aria-haspopup="menu" className="menu-item has-sub" tabIndex={-1} onClick={(e) => pressed(e) && setSub(entry)}>
          <span>{t(entry.label)}</span>
          <ChevronRight size={16} className="menu-chevron flip-rtl" aria-hidden="true" />
        </button>
      );
    const action = getAction(entry.id);
    if (!action) return null;
    const enabled = isEnabled(action, s);
    const Icon = action.icon;
    const checkable = entry.checked !== undefined;
    return (
      <button
        key={entry.id}
        type="button"
        role={checkable ? 'menuitemcheckbox' : 'menuitem'}
        aria-checked={checkable ? entry.checked : undefined}
        aria-disabled={!enabled || undefined}
        className="menu-item"
        tabIndex={-1}
        data-action={entry.id}
        onClick={(e) => enabled && pressed(e) && run(entry.id)}
      >
        {checkable ? <Check size={16} aria-hidden="true" style={{ visibility: entry.checked ? 'visible' : 'hidden' }} /> : <Icon size={16} aria-hidden="true" />}
        <span>{action.label}</span>
        {action.keys && <kbd>{platformKeys(action.keys.split(' · ')[0])}</kbd>}
      </button>
    );
  };

  return createPortal(
    <div
      ref={ref}
      className="context-menu island"
      role="menu"
      aria-label={sub ? t(sub.label) : menu.label}
      style={{ left: pos[0], top: pos[1] }}
      onKeyDown={onKeyDown}
      // keep presses inside from reaching the canvas underneath (React events bubble through portals)
      onPointerDown={(e) => {
        armed.current = true;
        e.stopPropagation();
      }}
      onPointerMove={(e) => e.stopPropagation()}
      onPointerUp={(e) => e.stopPropagation()}
      onDoubleClick={(e) => e.stopPropagation()}
      onContextMenu={(e) => {
        e.preventDefault();
        e.stopPropagation();
      }}
    >
      {sub && (
        <button type="button" role="menuitem" className="menu-item menu-back" tabIndex={-1} onClick={(e) => pressed(e) && setSub(null)}>
          <ChevronLeft size={16} className="flip-rtl" aria-hidden="true" />
          <span>{t(sub.label)}</span>
        </button>
      )}
      {entries.map(render)}
    </div>,
    document.body,
  );
}
