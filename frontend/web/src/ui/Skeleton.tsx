/**
 * Skeleton placeholders: grey shapes, sized like the content they stand in for, shown while it
 * loads so nothing jumps when it arrives.
 *
 * - Each shape is `aria-hidden`. The `LoadingRegion` around them carries `aria-busy` and makes one
 *   polite announcement ("Loading templates") through the shared live region.
 * - A skeleton stays invisible for its first 150ms (`--skeleton-delay`), so fast loads don't flash.
 *   It still takes up its space during that time, so there is no layout shift either way.
 * - The shimmer is off under `prefers-reduced-motion`.
 */
import { createElement, useCallback, useEffect, useState, type CSSProperties, type HTMLAttributes, type ReactNode } from 'react';
import { announce } from '../a11y/announce';
import { LoadingContext, SKELETON_DELAY, useDelayed } from './skeleton/useLoading';

type Size = number | string;
const px = (v: Size | undefined) => (typeof v === 'number' ? `${v}px` : v);

interface SkeletonProps {
  width?: Size;
  height?: Size;
  /** Corner radius, to match the shape it stands in for (a pill, a card, a circle…). */
  radius?: Size;
  className?: string;
  style?: CSSProperties;
}

/** One placeholder shape. The building block for the variants below. */
export function Skeleton({ width, height, radius, className = '', style }: SkeletonProps) {
  return <span className={`skeleton ${className}`.trim()} aria-hidden="true" style={{ width: px(width), height: px(height), borderRadius: px(radius), ...style }} />;
}

/** A line of text: the height of the surrounding text, with a little space around it. */
export function SkeletonLine({ width = '100%', className = '', style }: Pick<SkeletonProps, 'width' | 'className' | 'style'>) {
  return <Skeleton className={`skeleton-line ${className}`.trim()} width={width} style={style} />;
}

/** A few lines of text with ragged ends, like a paragraph. */
export function SkeletonLines({ widths = ['92%', '78%', '85%', '54%'], className = '' }: { widths?: Size[]; className?: string }) {
  return (
    <span className={`skeleton-lines ${className}`.trim()} aria-hidden="true">
      {widths.map((w, i) => (
        <SkeletonLine key={i} width={w} />
      ))}
    </span>
  );
}

/** A solid block: an image, a thumbnail, an editor. Fills its container unless sized. */
export function SkeletonBlock({ width = '100%', height = '100%', radius, className = '', style }: SkeletonProps) {
  return <Skeleton className={`skeleton-block ${className}`.trim()} width={width} height={height} radius={radius} style={style} />;
}

/** A card: a picture on top and two lines of text under it. */
export function SkeletonCard({ mediaHeight = 150, className = '' }: { mediaHeight?: Size; className?: string }) {
  return (
    <span className={`skeleton-card ${className}`.trim()} aria-hidden="true">
      <SkeletonBlock height={mediaHeight} radius={0} />
      <span className="skeleton-card-text">
        <SkeletonLine width="60%" />
        <SkeletonLine width="85%" />
      </span>
    </span>
  );
}

/** A grid of equal cells, laid out by the caller's grid class (so the cells match the real ones). */
export function SkeletonGrid({ count, className, cellClassName = '', radius }: { count: number; className: string; cellClassName?: string; radius?: Size }) {
  return (
    <div className={`skeleton-grid ${className}`} aria-hidden="true">
      {Array.from({ length: count }, (_, i) => (
        <Skeleton key={i} className={`skeleton-cell ${cellClassName}`.trim()} radius={radius} />
      ))}
    </div>
  );
}

type RegionTag = 'div' | 'section' | 'label' | 'span' | 'ul';

interface LoadingRegionProps extends HTMLAttributes<HTMLElement> {
  /** What's loading, read out once if it takes longer than the skeleton delay, e.g. "Loading templates". */
  label: string;
  /** Busy on its own account. Loaders inside it can also mark it busy with `useLoading()`. */
  busy?: boolean;
  as?: RegionTag;
  delay?: number;
  children?: ReactNode;
}

/**
 * The element around something that loads: `aria-busy` while it does, and one screen-reader
 * announcement once it has taken longer than the delay.
 */
export function LoadingRegion({ label, busy = false, as = 'div', delay = SKELETON_DELAY, children, ...rest }: LoadingRegionProps) {
  const [count, setCount] = useState(0);
  const report = useCallback((delta: number) => setCount((c) => c + delta), []);
  const active = busy || count > 0;
  const slow = useDelayed(active, delay);
  useEffect(() => {
    if (slow) announce(label);
    // one announcement per load: a label that changes mid-load (a language switch) isn't re-read
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [slow]);
  return createElement(as, { ...rest, 'aria-busy': active || undefined }, <LoadingContext.Provider value={report}>{children}</LoadingContext.Provider>);
}
