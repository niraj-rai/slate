import type { BrandConfig } from '../types';

/**
 * Cobalt Blue — a sister app's brand: professional blue, because cobalt
 * reads as banking. (Not "Azure": that reads as the Microsoft product rather
 * than a colour.) The `id` is still `ui`, from when this was the framework's
 * default; ids are persisted and never renamed — see tokens/index.ts. Deliberately restrained/desaturated compared to Violet
 * Ember's vivid violet+orange and Antique Gold's gold+emerald — a single blue
 * hue (~255, a true blue rather than Violet Ember's more violet 285) paired
 * with a muted slate-blue second hue rather than a second vivid one, and a
 * 'subtle' motion preset for a calmer, enterprise-SaaS feel.
 *
 * As in every brand here, `accent` is a neutral: it is the surface a control
 * takes under the cursor, not a brand colour. See tokens/theme.css.
 */
export const cobaltBlueBrand: BrandConfig = {
    id: 'ui',
    name: 'Cobalt Blue',
    logo: {
        light: '/favicon.svg',
        dark: '/favicon.svg',
        icon: '/favicon.svg',
    },
    radius: 0.375,
    motion: 'subtle',
    fonts: {
        sans: "'Geist Variable', system-ui, -apple-system, sans-serif",
        mono: "'Geist Mono Variable', ui-monospace, 'Cascadia Code', monospace",
    },
    colors: {
        light: {
            background: 'oklch(0.98 0.003 255)',
            foreground: 'oklch(0.15 0.02 255)',
            card: 'oklch(1 0 0)',
            'card-foreground': 'oklch(0.15 0.02 255)',
            popover: 'oklch(1 0 0)',
            'popover-foreground': 'oklch(0.15 0.02 255)',
            primary: 'oklch(0.50 0.18 255)',
            'primary-foreground': 'oklch(0.98 0.003 255)',
            secondary: 'oklch(0.95 0.006 255)',
            'secondary-foreground': 'oklch(0.15 0.02 255)',
            muted: 'oklch(0.95 0.006 255)',
            'muted-foreground': 'oklch(0.46 0.02 255)',
            accent: 'oklch(0.93 0.007 255)',
            'accent-foreground': 'oklch(0.15 0.02 255)',
            destructive: 'oklch(0.58 0.23 27)',
            'destructive-foreground': 'oklch(1 0 0)',
            border: 'oklch(0.15 0.02 255 / 10%)',
            'border-strong': 'oklch(0.75 0.012 255)',
            input: 'oklch(0.65 0.02 255)',
            ring: 'oklch(0.50 0.18 255)',
            'chart-1': 'oklch(0.50 0.18 255)',
            'chart-2': 'oklch(0.55 0.10 230)',
            'chart-3': 'oklch(0.60 0.20 285)',
            'chart-4': 'oklch(0.62 0.14 200)',
            'chart-5': 'oklch(0.55 0.03 255)',
            sidebar: 'oklch(0.97 0.003 255)',
            'sidebar-foreground': 'oklch(0.15 0.02 255)',
            'sidebar-primary': 'oklch(0.50 0.18 255)',
            'sidebar-primary-foreground': 'oklch(0.98 0.003 255)',
            'sidebar-accent': 'oklch(0.50 0.18 255 / 12%)',
            'sidebar-accent-foreground': 'oklch(0.38 0.15 255)',
            'sidebar-border': 'oklch(0.15 0.02 255 / 8%)',
            'sidebar-ring': 'oklch(0.50 0.18 255)',
            success: 'oklch(0.54 0.15 155)',
            'success-foreground': 'oklch(1 0 0)',
            warning: 'oklch(0.53 0.12 67)',
            'warning-foreground': 'oklch(1 0 0)',
            info: 'oklch(0.50 0.18 255)',
        },
        dark: {
            background: 'oklch(0.10 0.015 255)',
            foreground: 'oklch(0.95 0.005 255)',
            card: 'oklch(0.14 0.018 255)',
            'card-foreground': 'oklch(0.95 0.005 255)',
            popover: 'oklch(0.20 0.02 255)',
            'popover-foreground': 'oklch(0.95 0.005 255)',
            primary: 'oklch(0.68 0.16 255)',
            'primary-foreground': 'oklch(0.10 0.015 255)',
            secondary: 'oklch(0.18 0.02 255)',
            'secondary-foreground': 'oklch(0.95 0.005 255)',
            muted: 'oklch(0.18 0.02 255)',
            'muted-foreground': 'oklch(0.65 0.01 255)',
            accent: 'oklch(0.28 0.02 255)',
            'accent-foreground': 'oklch(0.95 0.005 255)',
            destructive: 'oklch(0.72 0.19 15)',
            'destructive-foreground': 'oklch(0.10 0.015 255)',
            border: 'oklch(1 0 0 / 10%)',
            'border-strong': 'oklch(0.38 0.012 255)',
            input: 'oklch(0.50 0.02 255)',
            ring: 'oklch(0.68 0.16 255)',
            'chart-1': 'oklch(0.68 0.16 255)',
            'chart-2': 'oklch(0.68 0.12 230)',
            'chart-3': 'oklch(0.70 0.20 285)',
            'chart-4': 'oklch(0.72 0.14 200)',
            'chart-5': 'oklch(0.65 0.03 255)',
            sidebar: 'oklch(0.13 0.018 255)',
            'sidebar-foreground': 'oklch(0.95 0.005 255)',
            'sidebar-primary': 'oklch(0.68 0.16 255)',
            'sidebar-primary-foreground': 'oklch(0.10 0.015 255)',
            'sidebar-accent': 'oklch(0.68 0.16 255 / 14%)',
            'sidebar-accent-foreground': 'oklch(0.68 0.16 255)',
            'sidebar-border': 'oklch(1 0 0 / 10%)',
            'sidebar-ring': 'oklch(0.68 0.16 255)',
            success: 'oklch(0.72 0.16 155)',
            'success-foreground': 'oklch(0.10 0.015 255)',
            warning: 'oklch(0.80 0.13 85)',
            'warning-foreground': 'oklch(0.10 0.015 255)',
            info: 'oklch(0.68 0.16 255)',
        },
    },
};
