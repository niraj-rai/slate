/**
 * Application themes as the the platform's brands (`@slate/ui`), so the editor and the
 * account pages are painted by one definition.
 *
 * - The platform's own brands (Deep Petrol, Cobalt Blue, Violet Ember, Electric Lime, Antique
 *   Gold) are used as the platform ships them: the editor takes its colours from them, and the
 *   account pages apply them with the platform's own `applyBrand`.
 * - Every other Canvas application theme (and a custom accent) is turned into a brand the same
 *   shape, so the account pages wear whichever theme someone chose in the editor.
 *
 * Only application colours are shared. The editor keeps its own fonts and corner shapes, and the
 * canvas themes (the board and its shapes, `themes.ts`) stay Canvas's own: the platform has no
 * equivalent of them.
 *
 * Imported file by file rather than from the package root, which would pull the whole design
 * system (and its CSS-only parts) into the editor.
 */
import type { BrandConfig, ThemeColors } from '@slate/ui/src/tokens/types';
import { deepPetrolBrand } from '@slate/ui/src/tokens/brands/deep-petrol';
import { cobaltBlueBrand } from '@slate/ui/src/tokens/brands/cobalt-blue';
import { violetEmberBrand } from '@slate/ui/src/tokens/brands/violet-ember';
import { electricLimeBrand } from '@slate/ui/src/tokens/brands/electric-lime';
import { antiqueGoldBrand } from '@slate/ui/src/tokens/brands/antique-gold';
import { colorToHex } from '@slate/ui/src/theme/color';
import type { TKey } from '../i18n';
import type { AppPalette } from './appThemes';

export type { BrandConfig };

/** The platform's brands, in the order the theme picker shows them. Deep Petrol is the default. */
export const PLATFORM_BRANDS: { id: string; brand: BrandConfig; descriptionKey: TKey }[] = [
  { id: 'xp-deep-petrol', brand: deepPetrolBrand, descriptionKey: 'themes.appPlatformDeepPetrol' },
  { id: 'xp-cobalt-blue', brand: cobaltBlueBrand, descriptionKey: 'themes.appPlatformCobaltBlue' },
  { id: 'xp-violet-ember', brand: violetEmberBrand, descriptionKey: 'themes.appPlatformVioletEmber' },
  { id: 'xp-electric-lime', brand: electricLimeBrand, descriptionKey: 'themes.appPlatformElectricLime' },
  { id: 'xp-antique-gold', brand: antiqueGoldBrand, descriptionKey: 'themes.appPlatformAntiqueGold' },
];

const hex = (c: string) => colorToHex(c);

/** Mixes two colours in sRGB: t = 0 is `a`, 1 is `b`. */
function mix(a: string, b: string, t: number): string {
  const p = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const [x, y] = [p(hex(a)), p(hex(b))];
  return `#${x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join('')}`;
}

/**
 * The editor's palette from a brand's colours. The platform's `accent` is a neutral hover surface,
 * not a brand colour, so the brand colour is `primary`; hovers use `secondary`, which sits between
 * the card and the border.
 */
export function paletteFromBrand(c: ThemeColors, dark: boolean): AppPalette {
  return {
    bg: hex(c.background),
    island: hex(c.card),
    border: hex(c.border),
    text: hex(c.foreground),
    muted: hex(c['muted-foreground']),
    hover: hex(c.secondary),
    accent: hex(c.primary),
    accentSoft: mix(c.primary, c.card, dark ? 0.6 : 0.78),
    accentText: hex(c['primary-foreground']),
    accentInk: hex(c.primary),
    codeBg: hex(c.muted),
    selection: hex(c.primary),
  };
}

/** The colours the platform defines that Canvas's own palettes don't: status, charts, sidebars. */
function fromCanvasPalette(p: AppPalette, template: ThemeColors): ThemeColors {
  return {
    ...template,
    background: p.bg,
    foreground: p.text,
    card: p.island,
    'card-foreground': p.text,
    popover: p.island,
    'popover-foreground': p.text,
    primary: p.accent,
    'primary-foreground': p.accentText,
    secondary: p.hover,
    'secondary-foreground': p.text,
    muted: p.codeBg,
    'muted-foreground': p.muted,
    accent: p.hover,
    'accent-foreground': p.text,
    border: p.border,
    'border-strong': mix(p.border, p.text, 0.3),
    input: mix(p.border, p.text, 0.35),
    ring: p.accent,
    'chart-1': p.accent,
    sidebar: p.island,
    'sidebar-foreground': p.text,
    'sidebar-primary': p.accent,
    'sidebar-primary-foreground': p.accentText,
    'sidebar-accent': p.hover,
    'sidebar-accent-foreground': p.text,
    'sidebar-border': p.border,
    'sidebar-ring': p.accent,
  };
}

/**
 * A brand for one of Canvas's own application themes, so the account pages can wear it. Fonts,
 * shape and status colours come from Deep Petrol, the platform's default; the theme's own colours
 * replace the rest.
 */
export function brandFromPalettes(id: string, name: string, light: AppPalette, dark: AppPalette): BrandConfig {
  return {
    ...deepPetrolBrand,
    id: `canvas-${id}`,
    name,
    colors: { light: fromCanvasPalette(light, deepPetrolBrand.colors.light), dark: fromCanvasPalette(dark, deepPetrolBrand.colors.dark) },
  };
}
