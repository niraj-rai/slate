import { t, type TKey } from '../i18n';
import { accessiblePalette, ensureContrast, luminance } from '../a11y/contrast';
import { PLATFORM_BRANDS, brandFromPalettes, paletteFromBrand, type BrandConfig } from './brands';

/**
 * Application (UI) themes: colours of the toolbar, panels, dialogs, buttons and selection.
 * Independent of the canvas theme, which styles the board and its shapes.
 */
export interface AppPalette {
  bg: string;
  island: string;
  border: string;
  text: string;
  muted: string;
  hover: string;
  accent: string;
  accentSoft: string;
  /** Text on accent-coloured buttons. */
  accentText: string;
  /** Accent for text and icons on panel surfaces (readable contrast). */
  accentInk: string;
  codeBg: string;
  /** Selection / handles colour on the canvas. */
  selection: string;
}

export interface AppTheme {
  id: string;
  name: string;
  /** In the current language. */
  readonly description: string;
  /**
   * platform = the the platform's brands (@slate/ui), the default group; featured;
   * slate = Slate design-system schemes; more = extra looks
   */
  group?: 'platform' | 'featured' | 'classic' | 'more';
  light: AppPalette;
  dark: AppPalette;
  /** The platform brand this theme is. Absent for Canvas's own themes: see `brandOf`. */
  brand?: BrandConfig;
}

function mixHex(a: string, b: string, t: number) {
  const p = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const [x, y] = [p(a), p(b)];
  return `#${x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join('')}`;
}

const NEUTRAL_DARK = { bg: '#121212', island: '#232329', border: '#34343c', text: '#e4e4e8', muted: '#9a9aa5', codeBg: '#1b1b20' };
const NEUTRAL_LIGHT = { bg: '#ffffff', island: '#ffffff', border: '#e5e7eb', text: '#1b1b1f', muted: '#6b7280', codeBg: '#f8f9fb' };

/* Official Slate design-system schemes (the design system's palette). Each row is:
   background, surface, surface_alt, border, text, text_muted, accent, on_accent, ai, ok, warn, error, link */
type Row = [string, string, string, string, string, string, string, string, string, string, string, string, string];

/** dark: true makes the selected-state tint stronger, since dark surfaces swallow a faint tint. */
function fromRow(r: Row, dark = false): AppPalette {
  const [background, surface, surfaceAlt, border, text, muted, accent, onAccent, , , , , link] = r;
  return {
    bg: background,
    island: surface,
    border,
    text,
    muted,
    hover: surfaceAlt,
    accent,
    // selected-state background: must stand apart from surfaceAlt, which backs segmented controls
    accentSoft: mixHex(accent, surface, dark ? 0.6 : 0.78),
    accentText: onAccent,
    accentInk: link,
    codeBg: surfaceAlt,
    selection: accent,
  };
}

function scheme(id: string, name: string, descriptionKey: TKey, light: Row, dark: Row): AppTheme {
  return {
    id,
    name,
    get description() {
      return t(descriptionKey);
    },
    group: 'classic',
    light: fromRow(light),
    dark: fromRow(dark, true),
  };
}

const CLASSIC_SCHEMES: AppTheme[] = [
  scheme(
    'petrol',
    'Petrol',
    'themes.appPetrol',
    ['#F7F9FA', '#FFFFFF', '#EFF3F4', '#E2E8EA', '#1A242B', '#5F6D73', '#0E5F73', '#FFFFFF', '#6E59E2', '#177544', '#985D06', '#B42318', '#0C4C5D'],
    ['#0E161B', '#1A242B', '#2B3841', '#42525B', '#EFF3F4', '#9EACB2', '#6EBACB', '#051F27', '#897EF3', '#34C285', '#E0A83C', '#F0685C', '#A5D7E1'],
  ),
  scheme(
    'xp-kesari',
    'Kesari',
    'themes.appXpKesari',
    ['#F7F5F2', '#FFFFFF', '#EFEBE6', '#DDD6CD', '#1D1B2E', '#5F5C70', '#B84E16', '#FFFFFF', '#A85A00', '#15803D', '#A16207', '#B91C1C', '#2E3A8C'],
    ['#12131F', '#1B1D2E', '#252840', '#343857', '#F2EFE9', '#A7A6B8', '#F2873A', '#1A0E05', '#F4A300', '#4ADE80', '#FACC15', '#F87171', '#9AA5F5'],
  ),
  scheme(
    'xp-mor',
    'Mor',
    'themes.appXpMor',
    ['#F2F7F7', '#FFFFFF', '#E6EFEF', '#CFDEDF', '#0E2329', '#4F6A72', '#0A6E86', '#FFFFFF', '#8A6810', '#15803D', '#A16207', '#B91C1C', '#0F4C81'],
    ['#071A20', '#0E262E', '#15333D', '#224955', '#E6F2F1', '#8FB0B4', '#38B6C9', '#04161B', '#E0B84A', '#4ADE80', '#FACC15', '#F87171', '#7CCFE0'],
  ),
  scheme(
    'xp-gulaal',
    'Gulaal',
    'themes.appXpGulaal',
    ['#FAF5F9', '#FFFFFF', '#F2E8EF', '#E5D3E0', '#2A1025', '#6E5670', '#C2185B', '#FFFFFF', '#9A6200', '#00796B', '#A16207', '#B91C1C', '#7B1FA2'],
    ['#1A0C17', '#251322', '#341C30', '#4A2A43', '#FBEFF6', '#C3A3BA', '#F0629A', '#2A0618', '#FFC93C', '#3CC7B5', '#FACC15', '#FF8A80', '#D9A2E6'],
  ),
  scheme(
    'xp-mitti',
    'Mitti',
    'themes.appXpMitti',
    ['#F5F0EA', '#FFFDFA', '#ECE3D8', '#DCCEBF', '#2B1E16', '#6E5A48', '#A3412A', '#FFFFFF', '#8F5500', '#46722F', '#A16207', '#B91C1C', '#1F3A5F'],
    ['#1B1410', '#261C16', '#33261E', '#4A3A2E', '#F3E9DE', '#B9A595', '#E07B5B', '#2B0F06', '#E8B04A', '#8DBA6F', '#FACC15', '#F87171', '#8FB0DB'],
  ),
  scheme(
    'xp-kajal',
    'Kajal',
    'themes.appXpKajal',
    ['#F2F3F7', '#FFFFFF', '#E6E8F0', '#D3D7E3', '#151826', '#565B70', '#5B3A8C', '#FFFFFF', '#985F00', '#15803D', '#A16207', '#B91C1C', '#3F4FA0'],
    ['#0B0D14', '#131622', '#1C2030', '#2B3046', '#E9EAF2', '#9599AE', '#A88BE0', '#140A26', '#F2B441', '#4FC2B4', '#FACC15', '#F87171', '#B3A4F0'],
  ),
  scheme(
    'xp-indigo',
    'Indigo',
    'themes.appXpIndigo',
    ['#F4F4FB', '#FFFFFF', '#EBEBF5', '#D6D6E4', '#17172B', '#5A5A72', '#4F46E5', '#FFFFFF', '#B45309', '#15803D', '#A16207', '#B91C1C', '#4338CA'],
    ['#0E0E1A', '#181828', '#232338', '#33334D', '#ECECF7', '#A3A3BD', '#8B8DF8', '#0E0E1A', '#F5A524', '#4ADE80', '#FACC15', '#F87171', '#A5B4FC'],
  ),
];

/** The platform's brands as application themes: the same colours the platform's own products wear. */
const PLATFORM_THEMES: AppTheme[] = PLATFORM_BRANDS.map(({ id, brand, descriptionKey }) => ({
  id,
  name: brand.name,
  get description() {
    return t(descriptionKey);
  },
  group: 'platform',
  light: paletteFromBrand(brand.colors.light, false),
  dark: paletteFromBrand(brand.colors.dark, true),
  brand,
}));

export const APP_THEMES: AppTheme[] = [
  // the platform's Deep Petrol is the default: first entry
  ...PLATFORM_THEMES,
  ...CLASSIC_SCHEMES,
  {
    id: 'wealth',
    name: 'Gold',
    group: 'more',
    get description() {
      return t('themes.appWealth');
    },
    light: {
      bg: '#fbf7ec',
      island: '#fffdf6',
      border: '#ece2c6',
      text: '#2a2416',
      muted: '#7a6f57',
      hover: '#fbf0d2',
      accent: '#e0a800',
      accentSoft: '#fbe8a6',
      accentText: '#241a02',
      accentInk: '#8a6100',
      codeBg: '#f8f1de',
      selection: '#c58f00',
    },
    dark: {
      bg: '#14120d',
      island: '#1f1c15',
      border: '#3a3426',
      text: '#efe9da',
      muted: '#a89f8a',
      hover: '#2c271c',
      accent: '#f2c14e',
      accentSoft: '#4a3b14',
      accentText: '#1b1405',
      accentInk: '#f2c14e',
      codeBg: '#191610',
      selection: '#f2c14e',
    },
  },
  {
    id: 'slate-ember',
    name: 'Ember',
    get description() {
      return t('themes.appEmber');
    },
    light: {
      bg: '#fcf5ef',
      island: '#fffaf6',
      border: '#f0dccd',
      text: '#2b1d14',
      muted: '#80644f',
      hover: '#fbeadd',
      accent: '#d2622a',
      accentSoft: '#f9dcc8',
      accentText: '#ffffff',
      accentInk: '#a8461a',
      codeBg: '#f8ece2',
      selection: '#d2622a',
    },
    dark: {
      bg: '#16100c',
      island: '#211813',
      border: '#3d2d23',
      text: '#f3e6dc',
      muted: '#b39a88',
      hover: '#2e2119',
      accent: '#f08a4b',
      accentSoft: '#4a2a18',
      accentText: '#1a0e06',
      accentInk: '#f4a06c',
      codeBg: '#1b130e',
      selection: '#f08a4b',
    },
  },
  {
    id: 'slate-sage',
    name: 'Sage',
    get description() {
      return t('themes.appSage');
    },
    light: {
      bg: '#f4f6f0',
      island: '#fbfcf8',
      border: '#dfe5d5',
      text: '#1f261b',
      muted: '#66705c',
      hover: '#eaf0e2',
      accent: '#5b7f4b',
      accentSoft: '#dbe8cf',
      accentText: '#ffffff',
      accentInk: '#46663a',
      codeBg: '#eef2e8',
      selection: '#5b7f4b',
    },
    dark: {
      bg: '#10130e',
      island: '#191e16',
      border: '#2f3829',
      text: '#e3eadb',
      muted: '#9aa68f',
      hover: '#222a1d',
      accent: '#9cc287',
      accentSoft: '#2b3a23',
      accentText: '#0d130a',
      accentInk: '#a9cd95',
      codeBg: '#151a12',
      selection: '#9cc287',
    },
  },
  {
    id: 'slate-royal',
    name: 'Royal',
    get description() {
      return t('themes.appRoyal');
    },
    light: {
      bg: '#f8f5fb',
      island: '#fdfbff',
      border: '#e4dcef',
      text: '#221a2e',
      muted: '#6f6480',
      hover: '#f1ebf8',
      accent: '#5b2a86',
      accentSoft: '#e8dcf4',
      accentText: '#fff6dd',
      accentInk: '#5b2a86',
      codeBg: '#f3eef9',
      selection: '#7a3fb0',
    },
    dark: {
      bg: '#120e18',
      island: '#1c1624',
      border: '#352b44',
      text: '#ece6f4',
      muted: '#a79bb8',
      hover: '#271f33',
      accent: '#e0b84f',
      accentSoft: '#3a2c4f',
      accentText: '#1a1205',
      accentInk: '#e8c56a',
      codeBg: '#17121e',
      selection: '#c9a2f0',
    },
  },
  {
    id: 'slate-midnight',
    name: 'Midnight',
    get description() {
      return t('themes.appMidnight');
    },
    light: {
      bg: '#f3f5f9',
      island: '#fbfcfe',
      border: '#dde2ec',
      text: '#141b2d',
      muted: '#5f6a80',
      hover: '#e9edf5',
      accent: '#1b2a4e',
      accentSoft: '#dfe5f1',
      accentText: '#f2c14e',
      accentInk: '#1b2a4e',
      codeBg: '#eef1f7',
      selection: '#2f4a87',
    },
    dark: {
      bg: '#0b1020',
      island: '#131a2e',
      border: '#26304a',
      text: '#e6ebf5',
      muted: '#95a0b8',
      hover: '#1b2440',
      accent: '#f2c14e',
      accentSoft: '#2a3352',
      accentText: '#141b2d',
      accentInk: '#f2c14e',
      codeBg: '#0f1528',
      selection: '#f2c14e',
    },
  },
  {
    id: 'slate-sand',
    name: 'Sand',
    get description() {
      return t('themes.appSand');
    },
    light: {
      bg: '#f7f4ef',
      island: '#fdfbf8',
      border: '#e7e0d4',
      text: '#2a2722',
      muted: '#7a7266',
      hover: '#f1ebe1',
      accent: '#3d3a35',
      accentSoft: '#ebe3d6',
      accentText: '#fdfbf8',
      accentInk: '#3d3a35',
      codeBg: '#f2ede5',
      selection: '#8a7a5c',
    },
    dark: {
      bg: '#14120f',
      island: '#1e1b17',
      border: '#363029',
      text: '#ece6dc',
      muted: '#a59d90',
      hover: '#29241e',
      accent: '#d8c7a6',
      accentSoft: '#3a3328',
      accentText: '#1a1610',
      accentInk: '#dccdb0',
      codeBg: '#191612',
      selection: '#d8c7a6',
    },
  },
  {
    id: 'violet',
    name: 'Classic violet',
    get description() {
      return t('themes.appViolet');
    },
    light: { ...NEUTRAL_LIGHT, hover: '#f1f0ff', accent: '#6965db', accentSoft: '#e0dfff', accentText: '#ffffff', accentInk: '#5753c9', selection: '#6965db' },
    dark: { ...NEUTRAL_DARK, hover: '#31303b', accent: '#a8a5ff', accentSoft: '#403e6a', accentText: '#121212', accentInk: '#a8a5ff', selection: '#a8a5ff' },
  },
  {
    id: 'ocean',
    name: 'Ocean',
    get description() {
      return t('themes.appOcean');
    },
    light: { ...NEUTRAL_LIGHT, hover: '#eef5ff', accent: '#1c7ed6', accentSoft: '#d6e8fb', accentText: '#ffffff', accentInk: '#1864ab', selection: '#1c7ed6' },
    dark: { ...NEUTRAL_DARK, hover: '#1e2a38', accent: '#74c0fc', accentSoft: '#1c3b5a', accentText: '#0b1724', accentInk: '#74c0fc', selection: '#74c0fc' },
  },
  {
    id: 'forest',
    name: 'Forest',
    get description() {
      return t('themes.appForest');
    },
    light: { ...NEUTRAL_LIGHT, bg: '#f7faf7', island: '#ffffff', hover: '#eef6ef', accent: '#2f7d4f', accentSoft: '#d6eddc', accentText: '#ffffff', accentInk: '#2b6e46', selection: '#2f9e5f' },
    dark: { ...NEUTRAL_DARK, hover: '#1f2e24', accent: '#69db8f', accentSoft: '#1d3d29', accentText: '#0c1a11', accentInk: '#69db8f', selection: '#69db8f' },
  },
  {
    id: 'rose',
    name: 'Rose',
    get description() {
      return t('themes.appRose');
    },
    light: { ...NEUTRAL_LIGHT, hover: '#fff0f5', accent: '#c2255c', accentSoft: '#fbdbe6', accentText: '#ffffff', accentInk: '#a61e4d', selection: '#d6336c' },
    dark: { ...NEUTRAL_DARK, hover: '#36222a', accent: '#f783ac', accentSoft: '#4d2433', accentText: '#1f0b12', accentInk: '#f783ac', selection: '#f783ac' },
  },
  {
    id: 'graphite',
    name: 'Graphite',
    get description() {
      return t('themes.appGraphite');
    },
    light: { ...NEUTRAL_LIGHT, bg: '#f6f6f7', hover: '#f0f0f2', accent: '#26262b', accentSoft: '#e4e4e8', accentText: '#ffffff', accentInk: '#26262b', selection: '#4a4a52' },
    dark: { ...NEUTRAL_DARK, hover: '#2b2b31', accent: '#e4e4e8', accentSoft: '#3a3a42', accentText: '#121212', accentInk: '#e4e4e8', selection: '#c9c9d1' },
  },
];

export const DEFAULT_APP_THEME = APP_THEMES[0];

/* ---------- custom accent ---------- */

function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.replace('#', '').padEnd(6, '0').slice(0, 6), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function rgbToHex(r: number, g: number, b: number) {
  return `#${[r, g, b].map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('')}`;
}
/** Mixes `hex` with `other` by `t` (0 = hex, 1 = other). */
function mix(hex: string, other: string, t: number) {
  const a = hexToRgb(hex);
  const b = hexToRgb(other);
  return rgbToHex(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t);
}
function lum(hex: string) {
  const [r, g, b] = hexToRgb(hex).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Builds a full app theme from one accent colour. */
export function customAppTheme(accent: string): AppTheme {
  const light = lum(accent) > 0.4;
  return {
    id: 'custom',
    get name() {
      return t('themes.customAccent');
    },
    get description() {
      return t('themes.appCustom');
    },
    light: {
      ...NEUTRAL_LIGHT,
      hover: mix(accent, '#ffffff', 0.92),
      accent,
      accentSoft: mix(accent, '#ffffff', 0.8),
      accentText: light ? '#1b1b1f' : '#ffffff',
      accentInk: light ? mix(accent, '#000000', 0.45) : accent,
      selection: light ? mix(accent, '#000000', 0.2) : accent,
    },
    dark: {
      ...NEUTRAL_DARK,
      hover: mix(accent, '#121212', 0.82),
      accent: light ? accent : mix(accent, '#ffffff', 0.35),
      accentSoft: mix(accent, '#121212', 0.7),
      accentText: '#121212',
      accentInk: light ? accent : mix(accent, '#ffffff', 0.35),
      selection: light ? accent : mix(accent, '#ffffff', 0.35),
    },
  };
}

/**
 * The platform brand for a theme: the platform's own for its brands, and one made from the theme's
 * palettes for Canvas's other themes (and a custom accent). The account pages apply it.
 */
export function brandOf(theme: AppTheme): BrandConfig {
  return theme.brand ?? brandFromPalettes(theme.id, theme.name, theme.light, theme.dark);
}

export function findAppTheme(id: string, customAccent: string): AppTheme {
  if (id === 'custom') return customAppTheme(customAccent);
  return APP_THEMES.find((t) => t.id === id) ?? DEFAULT_APP_THEME;
}

/** Writes the palette into CSS variables on <html>. */
export function applyAppPalette(palette: AppPalette) {
  const root = document.documentElement.style;
  // colours are first brought up to WCAG AA contrast; colours that already pass are untouched
  const p = accessiblePalette(palette, luminance(palette.bg) < 0.18);
  const vars: Record<string, string> = {
    '--bg': p.bg,
    '--island': p.island,
    '--island-border': p.border,
    '--text': p.text,
    '--muted': p.muted,
    '--hover': p.hover,
    '--accent': p.accent,
    '--accent-soft': p.accentSoft,
    '--accent-text': p.accentText,
    '--accent-ink': p.accentInk,
    '--code-bg': p.codeBg,
    '--selection': p.selection,
    '--control-border': p.controlBorder,
    '--focus-ring': p.focusRing,
    '--danger': p.danger,
  };
  for (const [k, v] of Object.entries(vars)) root.setProperty(k, v);
  // syntax colours come from index.css; keep them readable on this palette's code background,
  // including the tinted active line and selection
  const codeBgs = [p.codeBg, mix(p.codeBg, p.accent, 0.08), mix(p.codeBg, p.accent, 0.22)];
  for (const k of CODE_COLOURS) {
    root.removeProperty(k);
    const base = getComputedStyle(document.documentElement).getPropertyValue(k).trim();
    if (base) root.setProperty(k, ensureContrast(base, codeBgs, 4.5));
  }
}

const CODE_COLOURS = ['--code-comment', '--code-keyword', '--code-heading', '--code-string', '--code-label', '--code-property', '--code-atom', '--code-type', '--code-operator', '--code-name', '--code-warning'];
