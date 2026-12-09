/** Keyboard-shortcut display helpers: shortcuts are written Mac-style (⌘ ⇧ ⌥) and shown per platform. */
export const IS_MAC = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);

/** Converts "⌘⇧E" / "Ctrl+Shift+E" into the current platform's notation. */
export function platformKeys(s: string): string {
  if (IS_MAC) return s.replace(/Ctrl\+Shift\+/gi, '⌘⇧').replace(/Ctrl\+/gi, '⌘').replace(/Shift\+/gi, '⇧').replace(/Alt\+/gi, '⌥');
  return s.replace(/⌘\s\+/g, 'Ctrl +').replace(/⌘/g, 'Ctrl+').replace(/⌥/g, 'Alt+').replace(/⇧/g, 'Shift+');
}

/** Splits "⌘Z  ·  ⌘⇧Z" style strings into individual shortcut combos. */
export function splitCombos(s: string): string[] {
  return s
    .split(/\s*(?:·|,|\bor\b)\s*/)
    .map((x) => x.trim())
    .filter(Boolean);
}

const SHORTCUT_IN_PARENS = /^(.*?)\s*\(([^()]*(?:⌘|⇧|⌥|Ctrl|Shift|Alt|Esc|Space|Enter|Del|Wheel)[^()]*|[A-Z0-9?]{1,2}|[←→↑↓][^()]*)\)\s*$/;
const SHORTCUT_AFTER_DASH = /^(.*?)\s+—\s+([^—]{1,24})$/;

/** Parses a title like "Undo (⌘Z)" or "Rectangle — R" into a label and shortcut. */
export function parseTitle(title: string): { label: string; keys?: string } {
  const p = title.match(SHORTCUT_IN_PARENS);
  if (p && p[1]) return { label: p[1], keys: p[2] };
  const d = title.match(SHORTCUT_AFTER_DASH);
  if (d && d[1] && d[2].length <= 24 && !/\s{2,}/.test(d[2])) return { label: d[1], keys: d[2] };
  return { label: title };
}
