import { createContext, useContext, useEffect, useLayoutEffect, useState, type RefObject } from 'react';

/**
 * The shell's own width, as the parts inside it need to know it.
 *
 * PageShell lays itself out by the width it is given, not by the viewport. A
 * console embedded in a portal, shown in a split view or beside a docked
 * assistant is narrower than the screen it is on, and a sidebar that switched
 * on `lg:` kept a full 256 px column in a 700 px space. So the shell is a CSS
 * container and its parts use container queries:
 *
 * - under 640 px: no sidebar; the bottom bar and More sheet (MobileNav);
 * - 640–1023 px: a 64 px icon rail — the sidebar, always collapsed;
 * - 1024 px and up: the sidebar, collapsed or not as the person chose.
 *
 * CSS decides what is shown, so there is no flash before measuring. The rail
 * also changes what the sidebar *renders* (no labels, tooltips instead), which
 * CSS cannot do, so the width is measured too and handed down here.
 *
 * Outside a PageShell `inShell` is false and the parts fall back to the
 * viewport breakpoints they always used, so a SecondarySidebar or Sidebar
 * mounted on its own still appears.
 */
export interface ShellLayout {
    inShell: boolean;
    /** 640–1023 px: the sidebar is a 64 px icon rail. */
    rail: boolean;
    /**
     * Under 640 px: the bottom bar. Null until measured. MobileNav reads this
     * rather than a container query because it is `position: fixed` and so
     * has to live outside the container — see PageShell.
     */
    phone: boolean | null;
}

/** Below this the shell is a phone layout. Keep in step with the `@min-[40rem]` classes. */
export const SHELL_RAIL_MIN = 640;
/** From this the sidebar may be expanded. Keep in step with the `@min-[64rem]` classes. */
export const SHELL_FULL_MIN = 1024;

const ShellLayoutContext = createContext<ShellLayout>({ inShell: false, rail: false, phone: null });

export const ShellLayoutProvider = ShellLayoutContext.Provider;

export function useShellLayout(): ShellLayout {
    return useContext(ShellLayoutContext);
}

export function railFor(width: number | null): boolean {
    return width !== null && width >= SHELL_RAIL_MIN && width < SHELL_FULL_MIN;
}

const useBeforePaintEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;

/** The element's content width, kept current. Null until it has been measured. */
export function useElementWidth(ref: RefObject<HTMLElement | null>): number | null {
    const [width, setWidth] = useState<number | null>(null);

    useBeforePaintEffect(() => {
        const el = ref.current;
        if (!el) return;
        setWidth(el.getBoundingClientRect().width);
        if (typeof ResizeObserver === 'undefined') return;
        const observer = new ResizeObserver(([entry]) => {
            if (entry) setWidth(entry.contentRect.width);
        });
        observer.observe(el);
        return () => observer.disconnect();
    }, [ref]);

    return width;
}
