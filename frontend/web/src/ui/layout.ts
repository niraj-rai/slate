/** Phones and touch-first tablets: panels open on demand and the toolbar sits at the bottom. */
export const COMPACT_QUERY = '(max-width: 900px), (pointer: coarse)';

/** A phone on its side: too short for bars at both the top and the bottom, so the tool bar goes up top. */
export const SHORT_LANDSCAPE_QUERY = '(max-width: 900px) and (orientation: landscape) and (max-height: 500px)';

/** Narrow screens put the tool bar at the bottom, over the zoom bar (except a phone on its side). */
export const toolbarAtBottom = () => matchMedia('(max-width: 900px)').matches && !matchMedia(SHORT_LANDSCAPE_QUERY).matches;

/** Phones held upright: both bottom bars are one row each and swipe sideways when they don't fit. */
export const PHONE_QUERY = '(max-width: 600px)';
