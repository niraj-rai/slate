/**
 * WCAG contrast helpers. Application themes (and a custom accent) are run through
 * `accessiblePalette` before they become CSS variables, so text stays at 4.5:1 and borders, focus
 * rings and icons at 3:1 (WCAG 1.4.3 and 1.4.11) whichever look someone picks. Colours that already
 * pass are left exactly as designed; the rest are nudged darker or lighter only as far as needed.
 */

const channels = (hex: string) => {
  const h = hex.replace('#', '');
  const full = h.length === 3 ? [...h].map((c) => c + c).join('') : h.slice(0, 6);
  return [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16));
};

const toHex = (rgb: number[]) => `#${rgb.map((v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, '0')).join('')}`;

/** Relative luminance (WCAG 2.x). */
export function luminance(hex: string): number {
  const [r, g, b] = channels(hex).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Contrast ratio between two colours, 1 to 21. */
export function contrast(a: string, b: string): number {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}

/** Mixes `a` towards `b` by `t` (0 = a, 1 = b). */
export function mix(a: string, b: string, t: number): string {
  const [x, y] = [channels(a), channels(b)];
  return toHex(x.map((v, i) => v + (y[i] - v) * t));
}

const isHex = (c: string) => /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(c);

/**
 * Returns `fg`, moved towards black on light backgrounds (white on dark ones) just enough to reach
 * `min` against every background. Colours that aren't plain hex are returned unchanged.
 */
export function ensureContrast(fg: string, backgrounds: string[], min: number): string {
  if (!isHex(fg) || !backgrounds.every(isHex)) return fg;
  const passes = (c: string) => backgrounds.every((bg) => contrast(c, bg) >= min);
  if (passes(fg)) return fg;
  const dark = backgrounds.reduce((s, bg) => s + luminance(bg), 0) / backgrounds.length > 0.18;
  const target = dark ? '#000000' : '#ffffff';
  for (let t = 0.02; t <= 1; t += 0.02) {
    const c = mix(fg, target, t);
    if (passes(c)) return c;
  }
  return target;
}

/** The smallest step from `from` towards `to` that reaches `min` against `bg` (for borders). */
export function towardsContrast(from: string, to: string, bg: string, min: number): string {
  if (![from, to, bg].every(isHex)) return from;
  for (let t = 0; t <= 1; t += 0.02) {
    const c = mix(from, to, t);
    if (contrast(c, bg) >= min) return c;
  }
  return ensureContrast(to, [bg], min);
}

export interface PaletteColours {
  bg: string;
  island: string;
  border: string;
  text: string;
  muted: string;
  hover: string;
  accent: string;
  accentSoft: string;
  accentText: string;
  accentInk: string;
  codeBg: string;
  selection: string;
}

/** Extra colours derived for accessibility, set as CSS variables beside the palette. */
export interface AccessibleExtras {
  /** Outline of text fields, selects and other controls identified by their border (3:1). */
  controlBorder: string;
  /** Keyboard focus ring (3:1 against the surfaces it sits on). */
  focusRing: string;
  /** Destructive actions' text and icons (4.5:1). */
  danger: string;
}

/** Makes a palette meet WCAG AA contrast, changing only the colours that fall short. */
export function accessiblePalette<P extends PaletteColours>(p: P, dark: boolean): P & AccessibleExtras {
  const surfaces = [p.island, p.bg, p.hover];
  const text = ensureContrast(p.text, [...surfaces, p.accentSoft, p.codeBg], 4.5);
  const muted = ensureContrast(p.muted, [...surfaces, p.codeBg], 4.5);
  const accentInk = ensureContrast(p.accentInk, [p.island, p.bg, p.hover, p.accentSoft], 4.5);
  const accentText = ensureContrast(p.accentText, [p.accent], 4.5);
  const selection = ensureContrast(p.selection, [p.bg], 3);
  return {
    ...p,
    text,
    muted,
    accentInk,
    accentText,
    selection,
    controlBorder: towardsContrast(p.border, muted, p.island, 3),
    focusRing: ensureContrast(accentInk, [p.island, p.bg, p.hover], 3),
    danger: ensureContrast(dark ? '#ff6b6b' : '#c92a2a', [p.island, p.hover, p.bg], 4.5),
  };
}
