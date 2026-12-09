import { useStore } from '../store/store';
import { setAnimationsPausedPref } from '../a11y/prefs';
import { announce } from '../a11y/announce';
import { t } from '../i18n';
import { prefersReducedMotion } from './animation';
import { autoScope, planAutoAnimate } from './autoAnimate';
import { isLinear } from './element';

/** Pauses or plays every looping animation on the board (WCAG 2.2.2), and remembers the choice. */
export function setAnimationsPaused(paused: boolean) {
  setAnimationsPausedPref(paused);
  useStore.getState().set({ animationsPaused: paused });
  announce(paused ? t('anim.paused') : t('anim.playing'));
}

export const toggleAnimations = () => setAnimationsPaused(!useStore.getState().animationsPaused);

/**
 * "Animate board": sets every arrow and line moving (only the selection's, when something is
 * selected), or, when it already did, removes the effects it added. One undo step; live sessions
 * and saving pick it up like any other edit.
 */
export function toggleAutoAnimate() {
  const s = useStore.getState();
  if (s.viewOnly) return s.toast(t('live.viewOnlyBlocked'));
  const plan = planAutoAnimate(s.elements, s.selectedIds);
  if (plan.mode === 'none') {
    // arrows that already move (set by hand, or locked) are left alone: say so rather than "nothing to animate"
    const lines = autoScope(s.elements, s.selectedIds).some(isLinear);
    s.toast(t(lines ? 'anim.autoAllSet' : s.selectedIds.length ? 'anim.autoNothingSelected' : 'anim.autoNothing'));
    return;
  }
  s.record();
  s.updateElements([...plan.patches.keys()], (el) => ({ animation: plan.patches.get(el.id) }));
  const n = plan.patches.size;
  if (plan.mode === 'on') {
    // pressing "animate" on a paused board means "show me": play it for now, but keep the saved
    // "pause animations" choice (WCAG 2.2.2), so the next visit starts paused again
    if (s.animationsPaused) s.set({ animationsPaused: false });
    announce(t('anim.autoOn', { count: n }));
    if (prefersReducedMotion()) s.toast(t('anim.reducedMotion'));
  } else announce(t('anim.autoOff', { count: n }));
}
