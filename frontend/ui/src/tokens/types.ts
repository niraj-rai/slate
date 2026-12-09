import type { AnimationPreset } from './animation';

/** Every CSS custom-property color token the design system defines (sans the `--` prefix). */
export const THEME_COLOR_KEYS = [
    'background',
    'foreground',
    'card',
    'card-foreground',
    'popover',
    'popover-foreground',
    'primary',
    'primary-foreground',
    'secondary',
    'secondary-foreground',
    'muted',
    'muted-foreground',
    'accent',
    'accent-foreground',
    'destructive',
    'destructive-foreground',
    'border',
    'input',
    'ring',
    'chart-1',
    'chart-2',
    'chart-3',
    'chart-4',
    'chart-5',
    'sidebar',
    'sidebar-foreground',
    'sidebar-primary',
    'sidebar-primary-foreground',
    'sidebar-accent',
    'sidebar-accent-foreground',
    'sidebar-border',
    'sidebar-ring',
    'success',
    'success-foreground',
    'warning',
    'warning-foreground',
] as const;

export type ThemeColorKey = (typeof THEME_COLOR_KEYS)[number];

/**
 * Colour tokens added after the first brands shipped.
 *
 * They are kept separate, and optional, on purpose. `ThemeColors` is a
 * `Record` over `THEME_COLOR_KEYS`, and both consumer products define their own
 * `BrandConfig` objects against that type — so promoting a new key into the
 * required set is a compile error in two other repositories, for a token they
 * have no opinion about yet. Optional means an existing brand keeps type-
 * checking untouched, and `applyBrand()` derives a correct value for anything
 * a brand chose not to answer (see theme/applyBrand.ts).
 *
 * `border-strong` is the boundary a control is drawn with, as opposed to
 * `border`, which is the decorative rule between panels. Outline buttons, field
 * edges and hover boundaries want the first; a card's own outline wants the
 * second. Before this existed there was only one, and controls borrowed the
 * decorative value at roughly 1.2:1.
 *
 * `warning-ink` is the warning hue as *text* — a "Near limit" badge, a stale
 * date, a warning icon. `warning` is a fill and `warning-foreground` the ink
 * on that fill, and brands disagree about which of the two is dark: Electric
 * Lime's light `warning` is a bright amber at about 2:1 on white, Deep Petrol's
 * is a dark one whose `warning-foreground` is white. So neither works as text
 * on a card in every brand, and components that needed one reached for raw
 * `amber-600`. Derived as warning mixed 60/40 with the ink, it clears 4.5:1 on a
 * warning tint over a card in all five shipped brands, light and dark.
 *
 * `info` is the informational status tone — an "Underwriting" or "In review"
 * pill. Without it the tone was the brand's `primary`, and in a brand whose
 * primary is itself a status-like hue that is wrong: Antique Gold's info pill
 * was the same gold as its warning pill and its selected nav row. Derived as
 * `primary` when a brand stays silent, which is what it always was.
 *
 * `brand-accent` is the brand's second note, for decoration only (the sign-in
 * lattice, the mark's dot). Derived as a lift of `primary` toward white; a
 * brand that wants a real second hue — Deep Petrol's orange — names it here.
 */
export const THEME_COLOR_KEYS_OPTIONAL = ['border-strong', 'warning-ink', 'info', 'brand-accent'] as const;

export type OptionalThemeColorKey = (typeof THEME_COLOR_KEYS_OPTIONAL)[number];

/** Every colour token, required and optional — what the Theme Builder edits. */
export const ALL_THEME_COLOR_KEYS = [...THEME_COLOR_KEYS, ...THEME_COLOR_KEYS_OPTIONAL] as const;

export type AnyThemeColorKey = ThemeColorKey | OptionalThemeColorKey;

export type ThemeColors = Record<ThemeColorKey, string> & Partial<Record<OptionalThemeColorKey, string>>;

/**
 * A brand's complete design-token payload — colors (light + dark), radius,
 * fonts, and logo assets. `ThemeProvider` injects a `BrandConfig`'s values as
 * CSS custom properties at runtime; the Theme Builder tool reads/writes this
 * same shape.
 */
export interface BrandConfig {
    id: string;
    name: string;
    logo: {
        light: string;
        dark: string;
        icon: string;
    };
    /** Base radius in rem — drives the --radius-sm..4xl scale. */
    radius: number;
    /**
     * Multiplier on the whole type scale — drives --text-caption..--text-display
     * the same way `radius` drives the radius scale. 1 is the shipped scale;
     * 0.95 tightens a dense console, 1.05 opens up a roomier one. Optional, and
     * defaults to 1, so an existing brand is unaffected.
     */
    typeScale?: number;
    fonts: {
        sans: string;
        mono: string;
    };
    colors: {
        light: ThemeColors;
        dark: ThemeColors;
    };
    /** Component-level enter/exit motion preset. Defaults to 'smooth' when
     *  omitted — existing BrandConfig objects without this field still theme
     *  correctly, no migration required. */
    motion?: AnimationPreset;
}
