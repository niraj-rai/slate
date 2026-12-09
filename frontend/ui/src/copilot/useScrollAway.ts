import { useEffect, useRef, useState } from 'react';

/**
 * Whether a floating control should get out of the way right now.
 *
 * True while the person is scrolling down through content, false again the
 * moment they scroll up or reach the top. The pattern every mobile app uses for
 * a floating button, for the reason those apps use it: a button pinned over the
 * bottom-right corner covers the last row of every table in the product, and
 * the moment somebody is reading rather than asking, it is in the way.
 *
 * **Listens in the capture phase on the document, not on `window`.** Scroll
 * events do not bubble, and in an app shell the thing that scrolls is a page
 * body `div` rather than the page — so a `window` listener never fires and the
 * button never moves. Capture on the document catches scrolling in whatever
 * container it happens in, including one that did not exist when this mounted.
 */
export function useScrollAway({
    /** How far down before it withdraws. Below this, a small scroll is noise. */
    threshold = 120,
    /** How much movement counts as a direction, so trackpad jitter does not flicker it. */
    tolerance = 8,
    enabled = true,
}: { threshold?: number; tolerance?: number; enabled?: boolean } = {}): boolean {
    const [away, setAway] = useState(false);

    // Per scrolling element, because a page can have more than one and they do
    // not share an offset. Weak, so a container that goes away is not kept alive
    // by having once been scrolled.
    const lastTop = useRef(new WeakMap<EventTarget, number>());
    const frame = useRef(0);

    useEffect(() => {
        if (!enabled) {
            setAway(false);
            return;
        }

        function onScroll(event: Event) {
            const target = event.target;
            const top =
                target instanceof HTMLElement
                    ? target.scrollTop
                    : (document.scrollingElement?.scrollTop ?? window.scrollY);

            const key: EventTarget = target ?? window;
            const previous = lastTop.current.get(key) ?? 0;
            lastTop.current.set(key, top);

            const moved = top - previous;
            if (Math.abs(moved) < tolerance) return;

            // Coalesced into a frame: scroll fires far more often than the
            // browser paints, and setting state on every event is how a smooth
            // scroll becomes a janky one.
            cancelAnimationFrame(frame.current);
            frame.current = requestAnimationFrame(() => setAway(top > threshold && moved > 0));
        }

        document.addEventListener('scroll', onScroll, { capture: true, passive: true });
        return () => {
            cancelAnimationFrame(frame.current);
            document.removeEventListener('scroll', onScroll, { capture: true });
        };
    }, [threshold, tolerance, enabled]);

    return away;
}
