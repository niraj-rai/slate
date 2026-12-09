import { THEME_COLOR_KEYS_OPTIONAL, type BrandConfig, type OptionalThemeColorKey } from '../tokens/types';
import { ANIMATION_PRESETS } from '../tokens/animation';
import type { ResolvedTheme } from './ThemeProvider';

/**
 * Injects a BrandConfig's tokens as CSS custom properties on `root` (defaults
 * to <html>). This is the one place brand values get written to the DOM —
 * every Tailwind utility class in every consuming app keeps referencing the
 * same `var(--primary)` etc. indirection defined in tokens/theme.css, so no
 * component ever needs to change when the brand swaps.
 */
export function applyBrand(
    brand: BrandConfig,
    resolved: ResolvedTheme,
    root: HTMLElement = document.documentElement,
): void {
    root.setAttribute('data-brand', brand.id);
    root.style.setProperty('--radius', `${brand.radius}rem`);
    root.style.setProperty('--type-scale', String(brand.typeScale ?? 1));
    root.style.setProperty('--font-family-sans', brand.fonts.sans);
    root.style.setProperty('--font-family-mono', brand.fonts.mono);

    const motion = ANIMATION_PRESETS[brand.motion ?? 'smooth'];
    root.style.setProperty('--anim-duration-fast', motion.durationFast);
    root.style.setProperty('--anim-duration-base', motion.durationBase);
    root.style.setProperty('--anim-duration-glow', motion.durationGlow);
    root.style.setProperty('--anim-ease', motion.ease);

    const colors = brand.colors[resolved];
    for (const [key, value] of Object.entries(colors)) {
        if (typeof value === 'string') root.style.setProperty(`--${key}`, value);
    }

    /*
       Optional tokens, answered on the brand's behalf when it didn't.

       `THEME_COLOR_KEYS_OPTIONAL` exists so a brand written before a token did
       still type-checks — but a component asking for `var(--border-strong)`
       needs an answer either way, and the stylesheet's fallback is the *default*
       brand's value, which is the wrong hue for every other brand. Deriving it
       here from colours the brand did supply keeps it in family: mixing the ink
       into the border darkens it in a light theme and lightens it in a dark one,
       which is the direction it needs to move in both.

       A brand that supplies the token explicitly always wins — this only fills
       a hole, and it is re-run on every theme change, so it tracks light/dark.
    */
    for (const key of THEME_COLOR_KEYS_OPTIONAL) {
        if (typeof colors[key] === 'string') continue;
        root.style.setProperty(`--${key}`, DERIVED_OPTIONAL[key](resolved));
    }
}

/** How each optional token answers itself when a brand stays silent. */
const DERIVED_OPTIONAL: Record<OptionalThemeColorKey, (resolved: ResolvedTheme) => string> = {
    'border-strong': () => 'color-mix(in oklch, var(--foreground) 30%, var(--border))',
    'warning-ink': () => 'color-mix(in oklch, var(--warning) 60%, var(--foreground))',
    info: () => 'var(--primary)',
    // Lifted further in dark, because the same mix over a near-black ground
    // barely separates from the primary beside it.
    'brand-accent': (resolved) =>
        `color-mix(in oklch, var(--primary) ${resolved === 'dark' ? 62 : 70}%, white)`,
};
