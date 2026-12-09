/**
 * Dialog behaviour for every modal in the app (WCAG 2.1.2, 2.4.3, 4.1.2). Modals are plain
 * `.modal` elements rendered by many components, so instead of wiring each one this watches the
 * page for them and:
 *  - gives them role="dialog", aria-modal and a name from their heading,
 *  - moves focus inside when one opens (unless something inside already took it),
 *  - keeps Tab and Shift+Tab inside the top-most dialog,
 *  - puts focus back where it was when the dialog closes.
 */

const FOCUSABLE =
  'a[href], area[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), iframe, [tabindex]:not([tabindex="-1"]), [contenteditable="true"]';

interface Open {
  el: HTMLElement;
  opener: Element | null;
}

const open: Open[] = [];
let ids = 0;

function visible(el: HTMLElement) {
  return !!(el.offsetWidth || el.offsetHeight || el.getClientRects().length) && getComputedStyle(el).visibility !== 'hidden';
}

export function focusableIn(root: HTMLElement): HTMLElement[] {
  return [...root.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => visible(el) && !el.closest('[inert]'));
}

function name(el: HTMLElement) {
  if (el.hasAttribute('aria-label') || el.hasAttribute('aria-labelledby')) return;
  const heading = el.querySelector<HTMLElement>('header h1, header h2, header h3, h1, h2, h3');
  if (heading) {
    heading.id ||= `dialog-title-${++ids}`;
    el.setAttribute('aria-labelledby', heading.id);
  }
}

function opened(el: HTMLElement) {
  if (open.some((o) => o.el === el)) return;
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-modal', 'true');
  name(el);
  // the element that had focus, or the one the pointer used to open the dialog
  let opener = document.activeElement && document.activeElement !== document.body ? document.activeElement : lastPointerTarget;
  // an item in a drop-down menu disappears with the menu: return to the button that opened the menu
  const menu = opener?.closest('[role="menu"], .dropdown')?.parentElement?.querySelector<HTMLElement>(':scope > button');
  if (menu) opener = menu;
  open.push({ el, opener });
  // autoFocus inside runs before this; otherwise focus the first control (after the close button when possible)
  queueMicrotask(() => {
    if (el.contains(document.activeElement)) return;
    const items = focusableIn(el);
    const first = items.find((i) => !i.closest('.dialog-close')) ?? items[0];
    if (first) first.focus();
    else {
      el.tabIndex = -1;
      el.focus();
    }
  });
}

function closed(entry: Open) {
  open.splice(open.indexOf(entry), 1);
  const back = entry.opener as HTMLElement | null;
  // only take focus back if it was lost with the dialog (not if the dialog moved it on purpose)
  const lost = !document.activeElement || document.activeElement === document.body || !document.activeElement.isConnected;
  if (!lost) return;
  if (back?.isConnected && typeof back.focus === 'function' && !back.closest('[hidden], [inert]')) back.focus();
  // the opener is gone (e.g. a menu item in a menu that closed): the canvas is the next best place
  if (document.activeElement !== back) document.querySelector<HTMLElement>('.canvas-container')?.focus();
}

/*
 * Side panels (code, AI, library, frames, elements) aren't modal, but they open at the end of the
 * page. When one is opened from the keyboard, focus moves into it, and goes back when it closes.
 */
const panels: Open[] = [];
const PANEL_START = '.cm-content, textarea, input:not([type="checkbox"], [type="range"], [type="hidden"], [type="file"]), .element-row[aria-pressed="true"], .element-row';

function panelOpened(el: HTMLElement) {
  if (panels.some((p) => p.el === el)) return;
  const active = document.activeElement as HTMLElement | null;
  panels.push({ el, opener: active });
  // a mouse click on a button leaves focus there; a shortcut or a key press moves into the panel
  const fromKeyboard = !active || active === document.body || active.matches('.canvas-container, :focus-visible');
  if (!fromKeyboard) return;
  requestAnimationFrame(() => {
    if (el.contains(document.activeElement) || open.length) return;
    const start = el.querySelector<HTMLElement>(PANEL_START) ?? focusableIn(el).find((i) => i.getAttribute('role') !== 'separator' && !i.closest('.panel-width-steps'));
    start?.focus();
  });
}

function panelClosed(entry: Open) {
  panels.splice(panels.indexOf(entry), 1);
  const lost = !document.activeElement || document.activeElement === document.body || !document.activeElement.isConnected;
  const back = entry.opener as HTMLElement | null;
  if (lost && back?.isConnected && back !== document.body) back.focus();
}

function scan() {
  for (const entry of [...open]) if (!entry.el.isConnected) closed(entry);
  for (const entry of [...panels]) if (!entry.el.isConnected) panelClosed(entry);
  document.querySelectorAll<HTMLElement>('.side-panel').forEach(panelOpened);
  document.querySelectorAll<HTMLElement>('.modal-backdrop > .modal, .tour[role="dialog"], .palette[role="dialog"]').forEach(opened);
}

let lastPointerTarget: Element | null = null;

function onKey(e: KeyboardEvent) {
  if (e.key !== 'Tab' || !open.length) return;
  const top = open[open.length - 1].el;
  const items = focusableIn(top);
  if (!items.length) {
    e.preventDefault();
    return;
  }
  const first = items[0];
  const last = items[items.length - 1];
  const active = document.activeElement as HTMLElement | null;
  if (!top.contains(active)) {
    e.preventDefault();
    first.focus();
  } else if (e.shiftKey && active === first) {
    e.preventDefault();
    last.focus();
  } else if (!e.shiftKey && active === last) {
    e.preventDefault();
    first.focus();
  }
}

let started = false;

/** Starts watching for dialogs. Safe to call more than once. */
export function setupDialogs() {
  if (started) return;
  started = true;
  new MutationObserver(scan).observe(document.body, { childList: true, subtree: true });
  window.addEventListener('keydown', onKey, true);
  // remember what a click opened a dialog from, for buttons that don't keep focus (Safari)
  window.addEventListener('pointerdown', (e) => (lastPointerTarget = (e.target as Element | null)?.closest?.('button, a, [tabindex]') ?? null), true);
  // focus that wanders outside the top dialog (e.g. a click on the backdrop) is brought back
  document.addEventListener('focusin', (e) => {
    const top = open[open.length - 1]?.el;
    const target = e.target as HTMLElement;
    if (!top || top.contains(target) || target.closest('.cm-tooltip, .tooltip, [role="listbox"]')) return;
    if (target.closest('.modal, .tour, .palette')) return; // another dialog stacked above
    focusableIn(top)[0]?.focus();
  });
  scan();
}

/** Open dialogs, newest last (for tests). */
export const openDialogs = () => open.map((o) => o.el);
