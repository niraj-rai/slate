import { useLayoutEffect, type RefObject } from 'react';

/**
 * Marks a sideways-scrolling strip with which of its ends has more to see, as `data-fade="left"`,
 * `"right"` or `"left right"` (physical sides, so right-to-left works too). The stylesheet fades
 * those ends, which is also the hint that the strip can be swiped. Nothing is set while it all fits.
 */
export function useScrollFade(ref: RefObject<HTMLElement | null>) {
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const update = () => {
      const max = el.scrollWidth - el.clientWidth;
      const sl = el.scrollLeft;
      // right-to-left strips start at 0 and scroll to negative values
      const rtl = getComputedStyle(el).direction === 'rtl';
      const left = max > 1 && (rtl ? max + sl > 1 : sl > 1);
      const right = max > 1 && (rtl ? sl < -1 : sl < max - 1);
      const fade = [left && 'left', right && 'right'].filter(Boolean).join(' ');
      if (fade) el.dataset.fade = fade;
      else delete el.dataset.fade;
    };
    update();
    el.addEventListener('scroll', update, { passive: true });
    const ro = new ResizeObserver(update);
    ro.observe(el);
    // buttons that come and go (a selection, an animation) change the width inside
    const mo = new MutationObserver(update);
    mo.observe(el, { childList: true, subtree: true });
    window.addEventListener('resize', update);
    return () => {
      el.removeEventListener('scroll', update);
      ro.disconnect();
      mo.disconnect();
      window.removeEventListener('resize', update);
    };
  }, [ref]);
}
