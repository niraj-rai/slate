/**
 * Brand-aware theme provider — light/dark/system mode (shadcn `.dark` class
 * convention) plus a swappable `BrandConfig` applied via `applyBrand()`.
 * Generalizes the original per-app ThemeContext so every consuming app
 * shares one implementation instead of re-deriving light/dark handling.
 */
import {
    createContext,
    useCallback,
    useContext,
    useEffect,
    useLayoutEffect,
    useMemo,
    useState,
    type ReactNode,
} from 'react';
import type { BrandConfig } from '../tokens/types';
import { deepPetrolBrand } from '../tokens/brands/deep-petrol';
import { applyBrand } from './applyBrand';
import { pickAllowedBrand } from './entitlements';

export type ThemeMode = 'light' | 'dark' | 'system';
export type ResolvedTheme = 'light' | 'dark';

interface ThemeContextValue {
    mode: ThemeMode;
    resolved: ResolvedTheme;
    brand: BrandConfig;
    /** The brands this person may switch between; one entry means no choice. */
    allowedBrands: readonly BrandConfig[];
    /** The theme was assigned and cannot be changed. */
    brandLocked: boolean;
    /** True when a brand picker has something to offer. */
    canChangeBrand: boolean;
    /** Switch to one of `allowedBrands` by id; anything else is ignored. */
    setBrand: (id: string) => void;
    setMode: (mode: ThemeMode) => void;
    toggle: () => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

/**
 * Writing the brand to the root is a DOM mutation that must land before the
 * frame it affects is painted, so it belongs in a layout effect.
 *
 * In practice `useEffect` also gets there in time — measured across a cold
 * load, no frame ever rendered app content under tokens/theme.css's fallback
 * palette either way. But that's React's scheduling happening to cooperate,
 * not a guarantee; a heavier first commit, or a brand swapped mid-session, is
 * exactly where the guarantee starts mattering.
 *
 * useLayoutEffect warns when there's no DOM, so it falls back to useEffect off
 * the browser — where there's nothing to paint anyway.
 */
const useBeforePaintEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;

function getSystemTheme(): ResolvedTheme {
    if (typeof window === 'undefined') return 'dark';
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

function getStoredMode(storageKey: string): ThemeMode {
    if (typeof window === 'undefined') return 'system';
    try {
        const stored = window.localStorage.getItem(storageKey);
        if (stored === 'light' || stored === 'dark' || stored === 'system') return stored;
    } catch {
        /* ignore — e.g. private mode */
    }
    return 'system';
}

function getStoredBrandId(key: string): string | null {
    if (typeof window === 'undefined') return null;
    try {
        return window.localStorage.getItem(key);
    } catch {
        return null;
    }
}

export interface ThemeProviderProps {
    children: ReactNode;
    /**
     * The active brand's design tokens. Swapping this re-themes every primitive
     * with no component changes. Defaults to Deep Petrol, the framework's own
     * brand. With `allowedBrands` this is the brand a person opens in before
     * they have chosen one.
     */
    brand?: BrandConfig;
    /**
     * The brands this person holds, resolved by the platform (see
     * `resolveMoneyThemeEntitlements`). When given, the provider owns the
     * choice: `setBrand` switches among these only and the choice is stored
     * under `brandStorageKey`. Omit it and `brand` is the only brand.
     */
    allowedBrands?: readonly BrandConfig[];
    /** An admin assigned the theme: ignore any stored choice and refuse `setBrand`. */
    brandLocked?: boolean;
    /** localStorage key for the light/dark/system choice — namespace per app to avoid collisions. */
    storageKey?: string;
    /** localStorage key for the chosen brand id. Defaults to `${storageKey}-brand`. */
    brandStorageKey?: string;
    /** Called after the person picks another allowed brand, e.g. to sync it to their profile. */
    onBrandChange?: (brand: BrandConfig) => void;
}

export function ThemeProvider({
    children,
    brand: defaultBrand = deepPetrolBrand,
    allowedBrands,
    brandLocked = false,
    storageKey = 'slate-ui-theme',
    brandStorageKey = `${storageKey}-brand`,
    onBrandChange,
}: ThemeProviderProps) {
    const [mode, setModeState] = useState<ThemeMode>(() => getStoredMode(storageKey));
    const allowed = useMemo(() => allowedBrands ?? [defaultBrand], [allowedBrands, defaultBrand]);
    const [chosenId, setChosenId] = useState<string | null>(() =>
        allowedBrands ? getStoredBrandId(brandStorageKey) : null,
    );
    // Re-derived on every render so a revoked entitlement or a newly locked
    // theme takes effect without the stored choice having to be cleared first.
    const brand = pickAllowedBrand(defaultBrand, allowed, chosenId, brandLocked);
    const [systemTheme, setSystemTheme] = useState<ResolvedTheme>(() => getSystemTheme());

    useEffect(() => {
        const mql = window.matchMedia('(prefers-color-scheme: dark)');
        const handler = (e: MediaQueryListEvent) => setSystemTheme(e.matches ? 'dark' : 'light');
        mql.addEventListener('change', handler);
        return () => mql.removeEventListener('change', handler);
    }, []);

    const resolved: ResolvedTheme = mode === 'system' ? systemTheme : mode;

    useBeforePaintEffect(() => {
        document.documentElement.classList.toggle('dark', resolved === 'dark');
        applyBrand(brand, resolved);
    }, [resolved, brand]);

    const setMode = useCallback(
        (next: ThemeMode) => {
            setModeState(next);
            try {
                window.localStorage.setItem(storageKey, next);
            } catch {
                /* ignore */
            }
        },
        [storageKey],
    );

    const toggle = useCallback(() => {
        setModeState((prev) => {
            const current = prev === 'system' ? systemTheme : prev;
            const next: ThemeMode = current === 'dark' ? 'light' : 'dark';
            try {
                window.localStorage.setItem(storageKey, next);
            } catch {
                /* ignore */
            }
            return next;
        });
    }, [storageKey, systemTheme]);

    const setBrand = useCallback(
        (id: string) => {
            if (brandLocked) return;
            const next = allowed.find((b) => b.id === id);
            if (!next) return;
            setChosenId(id);
            try {
                window.localStorage.setItem(brandStorageKey, id);
            } catch {
                /* ignore */
            }
            onBrandChange?.(next);
        },
        [allowed, brandLocked, brandStorageKey, onBrandChange],
    );

    const canChangeBrand = !brandLocked && allowed.length > 1;

    const value = useMemo<ThemeContextValue>(
        () => ({
            mode,
            resolved,
            brand,
            allowedBrands: allowed,
            brandLocked,
            canChangeBrand,
            setBrand,
            setMode,
            toggle,
        }),
        [mode, resolved, brand, allowed, brandLocked, canChangeBrand, setBrand, setMode, toggle],
    );

    return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
    const ctx = useContext(ThemeContext);
    if (!ctx) throw new Error('useTheme must be used within a ThemeProvider');
    return ctx;
}
