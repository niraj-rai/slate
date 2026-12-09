/**
 * Single-key shortcuts (R for rectangle, G for grid…) can be switched off, so speech-input users
 * don't trigger commands by accident (WCAG 2.1.4). When off, they still work while the canvas has
 * focus — the criterion allows shortcuts that are active only on a focused component.
 */
const KEY = 'slate:single-key-shortcuts';

export function singleKeyShortcuts(): boolean {
  try {
    return localStorage.getItem(KEY) !== 'off';
  } catch {
    return true;
  }
}

export function setSingleKeyShortcuts(on: boolean) {
  try {
    if (on) localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, 'off');
  } catch {
    /* private mode: the choice lasts until reload */
  }
}

/** True for a key press that types a character with no ⌘, Ctrl or Alt (Shift doesn't count). */
export const isCharacterKey = (e: KeyboardEvent) => e.key.length === 1 && !e.metaKey && !e.ctrlKey && !e.altKey;

/** Whether a single-character shortcut may run for this key press. */
export function allowCharacterShortcut(e: KeyboardEvent): boolean {
  if (!isCharacterKey(e) || singleKeyShortcuts()) return true;
  return !!(e.target as Element | null)?.closest?.('.canvas-container');
}

/**
 * Looping animations can be paused (WCAG 2.2.2: anything that moves for more than 5 seconds needs
 * a way to stop it). The choice is kept on this device.
 */
const ANIM_KEY = 'slate:animations';

export function animationsPausedPref(): boolean {
  try {
    return localStorage.getItem(ANIM_KEY) === 'paused';
  } catch {
    return false;
  }
}

export function setAnimationsPausedPref(paused: boolean) {
  try {
    if (paused) localStorage.setItem(ANIM_KEY, 'paused');
    else localStorage.removeItem(ANIM_KEY);
  } catch {
    /* private mode: the choice lasts until reload */
  }
}
