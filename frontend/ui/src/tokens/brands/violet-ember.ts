import type { BrandConfig } from '../types';

/**
 * Violet Ember — a sister app's brand: violet (#7C3AED) primary, because
 * violet reads as computation, with a vivid orange (#F97316) second hue. The
 * `id` is still `lending`, from the product it first shipped with; ids are
 * persisted and never renamed — see tokens/index.ts. The name carries both;
 * naming it after the app it originally shipped with read as a product rather
 * than a theme.
 *
 * The orange lives in `chart-2` and in the sidebar's own accent pair, which is
 * where a brand's second hue belongs. `accent` is not it: that token is the
 * surface a control takes under the cursor, and it is a neutral in every brand
 * here for the reason shadcn makes it one — a hover that changes the hue of the
 * label is a hover you read as a different control. See tokens/theme.css.
 */
export const violetEmberBrand: BrandConfig = {
    id: 'lending',
    name: 'Violet Ember',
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
            background: 'oklch(0.98 0.003 280)',
            foreground: 'oklch(0.14 0.01 280)',
            card: 'oklch(1 0 0)',
            'card-foreground': 'oklch(0.14 0.01 280)',
            popover: 'oklch(1 0 0)',
            'popover-foreground': 'oklch(0.14 0.01 280)',
            primary: 'oklch(0.48 0.25 285)',
            'primary-foreground': 'oklch(0.98 0.003 280)',
            secondary: 'oklch(0.95 0.005 280)',
            'secondary-foreground': 'oklch(0.14 0.01 280)',
            muted: 'oklch(0.95 0.005 280)',
            'muted-foreground': 'oklch(0.45 0.01 280)',
            accent: 'oklch(0.93 0.006 280)',
            'accent-foreground': 'oklch(0.14 0.01 280)',
            destructive: 'oklch(0.58 0.23 27)',
            'destructive-foreground': 'oklch(1 0 0)',
            border: 'oklch(0.14 0.01 280 / 10%)',
            'border-strong': 'oklch(0.75 0.012 280)',
            input: 'oklch(0.65 0.02 280)',
            ring: 'oklch(0.48 0.25 285)',
            'chart-1': 'oklch(0.48 0.25 285)',
            'chart-2': 'oklch(0.63 0.18 55)',
            'chart-3': 'oklch(0.65 0.22 265)',
            'chart-4': 'oklch(0.62 0.17 162)',
            'chart-5': 'oklch(0.62 0.22 30)',
            sidebar: 'oklch(0.97 0.003 280)',
            'sidebar-foreground': 'oklch(0.14 0.01 280)',
            'sidebar-primary': 'oklch(0.48 0.25 285)',
            'sidebar-primary-foreground': 'oklch(0.98 0.003 280)',
            'sidebar-accent': 'oklch(0.48 0.25 285 / 12%)',
            'sidebar-accent-foreground': 'oklch(0.40 0.15 285)',
            'sidebar-border': 'oklch(0.14 0.01 280 / 8%)',
            'sidebar-ring': 'oklch(0.48 0.25 285)',
            success: 'oklch(0.53 0.17 162)',
            'success-foreground': 'oklch(1 0 0)',
            warning: 'oklch(0.53 0.12 67)',
            'warning-foreground': 'oklch(1 0 0)',
            info: 'oklch(0.48 0.25 285)',
        },
        dark: {
            background: 'oklch(0.09 0.005 285)',
            foreground: 'oklch(0.95 0.003 280)',
            card: 'oklch(0.13 0.006 285)',
            'card-foreground': 'oklch(0.95 0.003 280)',
            popover: 'oklch(0.21 0.008 285)',
            'popover-foreground': 'oklch(0.95 0.003 280)',
            primary: 'oklch(0.65 0.25 285)',
            'primary-foreground': 'oklch(0.09 0.005 285)',
            secondary: 'oklch(0.17 0.008 285)',
            'secondary-foreground': 'oklch(0.95 0.003 280)',
            muted: 'oklch(0.17 0.008 285)',
            'muted-foreground': 'oklch(0.65 0.003 285)',
            accent: 'oklch(0.27 0.009 285)',
            'accent-foreground': 'oklch(0.95 0.003 280)',
            destructive: 'oklch(0.72 0.19 15)',
            'destructive-foreground': 'oklch(0.09 0.005 285)',
            border: 'oklch(1 0 0 / 10%)',
            'border-strong': 'oklch(0.38 0.012 280)',
            input: 'oklch(0.50 0.02 280)',
            ring: 'oklch(0.65 0.25 285)',
            'chart-1': 'oklch(0.63 0.27 285)',
            'chart-2': 'oklch(0.75 0.19 55)',
            'chart-3': 'oklch(0.60 0.22 264)',
            'chart-4': 'oklch(0.70 0.17 162)',
            'chart-5': 'oklch(0.65 0.25 16)',
            sidebar: 'oklch(0.13 0.006 285)',
            'sidebar-foreground': 'oklch(0.95 0.003 280)',
            'sidebar-primary': 'oklch(0.65 0.25 285)',
            'sidebar-primary-foreground': 'oklch(0.09 0.005 285)',
            'sidebar-accent': 'oklch(0.65 0.25 285 / 14%)',
            'sidebar-accent-foreground': 'oklch(0.72 0.22 285)',
            'sidebar-border': 'oklch(1 0 0 / 10%)',
            'sidebar-ring': 'oklch(0.65 0.25 285)',
            success: 'oklch(0.78 0.18 160)',
            'success-foreground': 'oklch(0.09 0.005 285)',
            warning: 'oklch(0.78 0.16 75)',
            'warning-foreground': 'oklch(0.09 0.005 285)',
            info: 'oklch(0.65 0.25 285)',
        },
    },
};
