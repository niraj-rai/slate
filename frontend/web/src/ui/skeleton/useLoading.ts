import { createContext, useContext, useEffect, useState } from 'react';

/**
 * How long something must be loading before its skeleton shows (and the region is announced).
 * Fast loads finish first and never flash a placeholder. Keep in step with `--skeleton-delay`
 * in `index.css`, which holds each skeleton back by the same amount.
 */
export const SKELETON_DELAY = 150;

/** True once `active` has stayed true for `delay` ms; false again as soon as it turns false. */
export function useDelayed(active: boolean, delay = SKELETON_DELAY): boolean {
  const [elapsed, setElapsed] = useState(false);
  useEffect(() => {
    if (!active) return;
    const id = window.setTimeout(() => setElapsed(true), delay);
    return () => {
      window.clearTimeout(id);
      setElapsed(false);
    };
  }, [active, delay]);
  return active && elapsed;
}

/** Lets loaders inside a `LoadingRegion` mark it busy: +1 when one starts, -1 when it ends. */
export const LoadingContext = createContext<((delta: number) => void) | null>(null);

/**
 * Marks the enclosing `LoadingRegion` busy while `loading` is true, so a grid of thumbnails that
 * each load on their own reads as one busy region with one announcement.
 */
export function useLoading(loading: boolean) {
  const report = useContext(LoadingContext);
  useEffect(() => {
    if (!loading || !report) return;
    report(1);
    return () => report(-1);
  }, [loading, report]);
}
