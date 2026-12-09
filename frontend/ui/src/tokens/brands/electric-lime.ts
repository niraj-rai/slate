import type { BrandConfig } from '../types';

/**
 * Electric Lime.
 *
 * Named for the colour rather than the product, like every other brand here —
 * Cobalt Blue, Violet Ember, Antique Gold, Deep Petrol. It *is* Money's
 * palette, and the id still says so, but a theme is picked by looking at it
 * and the name should describe what you are looking at.
 *
 * A near-monochrome dark theme: one saturated lime doing the work of
 * primary, ring and active-nav, over a near-black that carries the faintest
 * green cast, with a multi-hue chart set for the only thing that genuinely
 * needs telling apart at a glance — a goal's progress against another's.
 *
 * The lime that draws the selected nav item is `sidebar-accent-foreground`,
 * which is what that token is for. `accent` is the neutral hover surface, as
 * in every brand here — see tokens/theme.css.
 *
 * **The light palette is an adaptation, not a translation.** A lime bright
 * enough to glow on near-black is a lime nothing can be read on at 4.5:1
 * against white — text on it fails, and so does it as text. So light mode
 * drops to a deep leaf green of the same family: recognisably the same brand,
 * legible at the sizes a console actually uses. Dark is the canonical one, and
 * is what the product ships looking like.
 */
export const electricLimeBrand: BrandConfig = {
    id: 'money',
    name: 'Electric Lime',
    logo: {
        light: '/favicon.svg',
        dark: '/favicon.svg',
        icon: '/favicon.svg',
    },
    radius: 0.375,
    motion: 'smooth',
    fonts: {
        sans: "'Geist Variable', system-ui, -apple-system, sans-serif",
        mono: "'Geist Mono Variable', ui-monospace, 'Cascadia Code', monospace",
    },
    colors: {
        light: {
            background: 'oklch(0.985 0.004 150)',
            foreground: 'oklch(0.16 0.012 150)',
            card: 'oklch(1 0 0)',
            'card-foreground': 'oklch(0.16 0.012 150)',
            popover: 'oklch(1 0 0)',
            'popover-foreground': 'oklch(0.16 0.012 150)',

            // The adaptation described above. Same family, enough darker that
            // white sits on it at a readable contrast.
            primary: 'oklch(0.54 0.15 138)',
            'primary-foreground': 'oklch(0.99 0.004 150)',

            secondary: 'oklch(0.955 0.008 150)',
            'secondary-foreground': 'oklch(0.16 0.012 150)',
            muted: 'oklch(0.955 0.008 150)',
            'muted-foreground': 'oklch(0.46 0.012 150)',
            accent: 'oklch(0.935 0.009 150)',
            'accent-foreground': 'oklch(0.16 0.012 150)',
            destructive: 'oklch(0.58 0.22 25)',
            'destructive-foreground': 'oklch(1 0 0)',
            border: 'oklch(0.16 0.012 150 / 10%)',
            'border-strong': 'oklch(0.75 0.012 150)',
            input: 'oklch(0.65 0.02 150)',
            ring: 'oklch(0.54 0.15 138)',

            // Goals are told apart by hue, not by brightness — a colourblind
            // reader still gets four distinguishable bars.
            'chart-1': 'oklch(0.54 0.15 138)',
            'chart-2': 'oklch(0.50 0.19 268)',
            'chart-3': 'oklch(0.62 0.16 58)',
            'chart-4': 'oklch(0.56 0.11 195)',
            'chart-5': 'oklch(0.56 0.19 12)',

            sidebar: 'oklch(0.97 0.006 150)',
            'sidebar-foreground': 'oklch(0.16 0.012 150)',
            'sidebar-primary': 'oklch(0.54 0.15 138)',
            'sidebar-primary-foreground': 'oklch(0.99 0.004 150)',
            'sidebar-accent': 'oklch(0.54 0.15 138 / 12%)',
            'sidebar-accent-foreground': 'oklch(0.42 0.13 138)',
            'sidebar-border': 'oklch(0.16 0.012 150 / 8%)',
            'sidebar-ring': 'oklch(0.54 0.15 138)',

            // Emerald rather than green: hue 165 sits 27° from the light lime,
            // where 150 sat 12° from it and an income figure read as the brand.
            // Also clears 4.5:1 as text on the page, which 150 did not (4.35).
            success: 'oklch(0.52 0.12 165)',
            'success-foreground': 'oklch(1 0 0)',
            warning: 'oklch(0.53 0.12 67)',
            'warning-foreground': 'oklch(1 0 0)',
            info: 'oklch(0.50 0.19 268)',
        },
        dark: {
            // Near-black with the faintest green cast, so the lime reads as
            // belonging to the surface rather than sitting on top of a neutral.
            background: 'oklch(0.13 0.005 150)',
            foreground: 'oklch(0.95 0.006 150)',
            card: 'oklch(0.165 0.006 150)',
            'card-foreground': 'oklch(0.95 0.006 150)',
            popover: 'oklch(0.215 0.008 150)',
            'popover-foreground': 'oklch(0.95 0.006 150)',

            primary: 'oklch(0.87 0.21 128)',
            // Near-black on the lime, not white. Lime is bright enough that
            // white on it is the unreadable direction.
            'primary-foreground': 'oklch(0.16 0.02 145)',

            secondary: 'oklch(0.20 0.008 150)',
            'secondary-foreground': 'oklch(0.95 0.006 150)',
            muted: 'oklch(0.20 0.008 150)',
            'muted-foreground': 'oklch(0.67 0.012 150)',

            // Same hue as primary — the selected nav item is lime in Money, and
            // this is the token that draws it.
            accent: 'oklch(0.28 0.009 150)',
            'accent-foreground': 'oklch(0.95 0.006 150)',

            destructive: 'oklch(0.70 0.19 18)',
            'destructive-foreground': 'oklch(0.13 0.005 150)',
            border: 'oklch(1 0 0 / 10%)',
            'border-strong': 'oklch(0.39 0.012 150)',
            input: 'oklch(0.51 0.02 150)',
            ring: 'oklch(0.87 0.21 128)',

            'chart-1': 'oklch(0.87 0.21 128)',
            'chart-2': 'oklch(0.62 0.19 268)',
            'chart-3': 'oklch(0.75 0.16 58)',
            'chart-4': 'oklch(0.74 0.12 195)',
            'chart-5': 'oklch(0.68 0.19 12)',

            sidebar: 'oklch(0.155 0.006 150)',
            'sidebar-foreground': 'oklch(0.95 0.006 150)',
            'sidebar-primary': 'oklch(0.87 0.21 128)',
            'sidebar-primary-foreground': 'oklch(0.16 0.02 145)',
            'sidebar-accent': 'oklch(0.87 0.21 128 / 14%)',
            'sidebar-accent-foreground': 'oklch(0.87 0.21 128)',
            'sidebar-border': 'oklch(1 0 0 / 10%)',
            'sidebar-ring': 'oklch(0.87 0.21 128)',

            // 37° from the dark lime (was 17°). See the light value.
            success: 'oklch(0.80 0.14 165)',
            'success-foreground': 'oklch(0.13 0.005 150)',
            warning: 'oklch(0.80 0.15 75)',
            'warning-foreground': 'oklch(0.13 0.005 150)',
            info: 'oklch(0.62 0.19 268)',
        },
    },
};
