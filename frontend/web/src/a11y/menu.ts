import type React from 'react';

/**
 * Arrow-key movement for drop-down menus (WAI-ARIA menu pattern, also used for plain drop-downs): Up/Down move between items,
 * Home/End jump to the ends. From the menu's own button, Down enters the menu.
 */
export function onMenuKeyDown(e: React.KeyboardEvent<HTMLElement>) {
  if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) return;
  const target = e.target as HTMLElement;
  // ARIA menus, and plain drop-downs of buttons (disclosure pattern)
  const menu = target.closest<HTMLElement>('[role="menu"], .dropdown') ?? e.currentTarget.querySelector<HTMLElement>('[role="menu"], .dropdown');
  if (!menu) return;
  const items = [...menu.querySelectorAll<HTMLElement>(':scope > button:not([disabled]), :scope > [role="menuitem"]:not([disabled])')];
  if (!items.length) return;
  const i = items.indexOf(target);
  const next =
    e.key === 'Home' ? 0 : e.key === 'End' ? items.length - 1 : i < 0 ? (e.key === 'ArrowUp' ? items.length - 1 : 0) : (i + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
  e.preventDefault();
  e.stopPropagation();
  items[next].focus();
}

/** Focuses the first item of the menu inside `root` once it has rendered. */
export function focusFirstItem(root: HTMLElement | null, selector = '[role="menu"]') {
  requestAnimationFrame(() => root?.querySelector<HTMLElement>(`${selector} > button:not([disabled])`)?.focus());
}
