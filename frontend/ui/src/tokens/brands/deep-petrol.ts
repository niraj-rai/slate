import type { BrandConfig } from '../types';

/**
 * Deep Petrol — the company's own identity, carried into the console, and the
 * platform's default brand: what theme.css paints before a ThemeProvider runs,
 * and what a product with no brand of its own wears.
 *
 * The other four brands are product identities: each picks a hue and builds a
 * console around it. This one is the corporate mark, and its values are the
 * marketing site's, converted from that site's hand-authored hex ramp into
 * OKLCH rather than re-invented. Petrol at hue ~220, with cool neutrals biased
 * a few degrees toward it so they read as chosen rather than inherited, and
 * status colours held deliberately away from the brand so a green never reads
 * as "Money".
 *
 * The point is continuity: someone who arrives from the product site and signs in
 * should land somewhere that is recognisably the same company, not a different
 * product with the same logo. Where the two systems disagreed, this follows the
 * platform's structure (a `card` lighter than `background`, an `accent` that is
 * a neutral hover surface rather than a brand wash) and the website's colour —
 * because the structure is what makes a console usable and the colour is what
 * makes it Slate.
 *
 * `motion: 'subtle'` is the site's too: it moves very little.
 *
 * The site's 6px corner is no longer this brand's alone — every brand here now
 * carries `radius: 0.375`. Shape is the one thing that should not vary between
 * themes: a corner radius is not a colour, and a product whose panels change
 * shape when someone picks a different palette reads as a different product
 * rather than the same one repainted. So the corporate value became the
 * family's, and a brand varies hue, motion and type scale — not silhouette.
 */
export const deepPetrolBrand: BrandConfig = {
    id: 'classic',
    name: 'Deep Petrol',
    logo: {
        light: '/favicon.svg',
        dark: '/favicon.svg',
        icon: '/favicon.svg',
    },
    radius: 0.375,
    motion: 'subtle',
    typeScale: 1,
    fonts: {
        sans: "'Geist Variable', system-ui, -apple-system, sans-serif",
        mono: "'Geist Mono Variable', ui-monospace, 'Cascadia Code', monospace",
    },
    colors: {
        light: {
            background: 'oklch(0.982 0.003 211)',
            foreground: 'oklch(0.254 0.019 239)',
            card: 'oklch(1.000 0.000 0)',
            'card-foreground': 'oklch(0.254 0.019 239)',
            popover: 'oklch(1.000 0.000 0)',
            'popover-foreground': 'oklch(0.254 0.019 239)',
            primary: 'oklch(0.450 0.078 220)',
            'primary-foreground': 'oklch(1.000 0.000 0)',
            secondary: 'oklch(0.961 0.004 214)',
            'secondary-foreground': 'oklch(0.333 0.024 239)',
            muted: 'oklch(0.961 0.004 214)',
            'muted-foreground': 'oklch(0.50 0.019 225)',
            accent: 'oklch(0.927 0.007 220)',
            'accent-foreground': 'oklch(0.254 0.019 239)',
            destructive: 'oklch(0.500 0.182 30)',
            'destructive-foreground': 'oklch(1.000 0.000 0)',
            border: 'oklch(0.927 0.007 220)',
            'border-strong': 'oklch(0.735 0.018 225)',
            input: 'oklch(0.640 0.021 226)',
            ring: 'oklch(0.544 0.089 218)',

            /* Petrol first, then the mark's warm orange, then the site's own
               blue, ochre and violet — design system v3. The orange replaced
               Money's green in the second slot: a chart in the corporate theme
               should not read as "Money" the moment it has two series. */
            'chart-1': 'oklch(0.450 0.078 220)',
            'chart-2': 'oklch(0.62 0.17 49)',
            'chart-3': 'oklch(0.544 0.170 255)',
            'chart-4': 'oklch(0.547 0.114 79)',
            'chart-5': 'oklch(0.561 0.199 285)',

            sidebar: 'oklch(0.965 0.005 214)',
            'sidebar-foreground': 'oklch(0.254 0.019 239)',
            'sidebar-primary': 'oklch(0.450 0.078 220)',
            'sidebar-primary-foreground': 'oklch(1.000 0.000 0)',
            'sidebar-accent': 'oklch(0.966 0.011 211)',
            'sidebar-accent-foreground': 'oklch(0.387 0.066 221)',
            'sidebar-border': 'oklch(0.927 0.007 220)',
            'sidebar-ring': 'oklch(0.544 0.089 218)',

            success: 'oklch(0.498 0.115 155)',
            'success-foreground': 'oklch(1.000 0.000 0)',
            warning: 'oklch(0.532 0.116 67)',
            'warning-foreground': 'oklch(1.000 0.000 0)',
            info: 'oklch(0.450 0.078 220)',
            'brand-accent': 'oklch(0.688 0.177 49)',
        },
        dark: {
            background: 'oklch(0.195 0.016 236)',
            foreground: 'oklch(0.961 0.004 214)',
            card: 'oklch(0.254 0.019 239)',
            'card-foreground': 'oklch(0.961 0.004 214)',
            popover: 'oklch(0.286 0.022 238)',
            'popover-foreground': 'oklch(0.961 0.004 214)',
            primary: 'oklch(0.746 0.079 214)',
            'primary-foreground': 'oklch(0.224 0.035 222)',
            secondary: 'oklch(0.333 0.024 239)',
            'secondary-foreground': 'oklch(0.961 0.004 214)',
            muted: 'oklch(0.333 0.024 239)',
            'muted-foreground': 'oklch(0.735 0.018 225)',
            accent: 'oklch(0.333 0.024 239)',
            'accent-foreground': 'oklch(0.961 0.004 214)',
            destructive: 'oklch(0.683 0.170 27)',
            'destructive-foreground': 'oklch(0.195 0.016 236)',
            border: 'oklch(0.333 0.024 239)',
            'border-strong': 'oklch(0.501 0.025 235)',
            input: 'oklch(0.534 0.029 236)',
            ring: 'oklch(0.637 0.091 216)',

            'chart-1': 'oklch(0.746 0.079 214)',
            'chart-2': 'oklch(0.747 0.153 56)',
            'chart-3': 'oklch(0.646 0.150 255)',
            'chart-4': 'oklch(0.647 0.130 80)',
            'chart-5': 'oklch(0.657 0.169 285)',

            sidebar: 'oklch(0.220 0.019 235)',
            'sidebar-foreground': 'oklch(0.961 0.004 214)',
            'sidebar-primary': 'oklch(0.746 0.079 214)',
            'sidebar-primary-foreground': 'oklch(0.224 0.035 222)',
            'sidebar-accent': 'oklch(0.342 0.055 219)',
            'sidebar-accent-foreground': 'oklch(0.848 0.054 211)',
            'sidebar-border': 'oklch(0.333 0.024 239)',
            'sidebar-ring': 'oklch(0.746 0.079 214)',

            success: 'oklch(0.725 0.149 160)',
            'success-foreground': 'oklch(0.231 0.039 169)',
            warning: 'oklch(0.766 0.137 80)',
            'warning-foreground': 'oklch(0.225 0.037 83)',
            info: 'oklch(0.746 0.079 214)',
            'brand-accent': 'oklch(0.747 0.153 56)',
        },
    },
};
