import type { AnimationSpeed, ElementAnimation, EntranceEffect, LoopEffect, XElement } from '../types';
import { useStore } from '../store/store';
import { ENTRANCES, LINE_EFFECTS, SHAPE_EFFECTS, SPEEDS, cleanAnimation, prefersReducedMotion } from '../lib/animation';
import { isLinear } from '../lib/element';
import { useT, type TKey } from '../i18n';

const EFFECT_KEY: Record<LoopEffect, TKey> = {
  none: 'anim.none',
  flow: 'anim.flow',
  dots: 'anim.dots',
  pulse: 'anim.pulse',
  glow: 'anim.glow',
  blink: 'anim.blink',
  spin: 'anim.spin',
};
const ENTRANCE_KEY: Record<EntranceEffect, TKey> = { none: 'anim.none', fade: 'anim.enterFade', draw: 'anim.enterDraw', slide: 'anim.enterSlide' };
const SPEED_KEY: Record<AnimationSpeed, TKey> = { slow: 'anim.speedSlow', normal: 'anim.speedNormal', fast: 'anim.speedFast' };

/** Style panel's Animation group: a looping effect, its speed and direction, and an entrance for presentations. */
export function AnimationFields({ selected }: { selected: XElement[] }) {
  const t = useT();
  const els = selected.filter((e) => e.type !== 'frame');
  if (!els.length) return null;
  const first = els[0].animation ?? {};
  const lines = els.some(isLinear);
  const others = els.some((e) => !isLinear(e));
  const effects = [...new Set([...(lines ? LINE_EFFECTS : []), ...(others ? SHAPE_EFFECTS : [])])];
  const effect = first.effect && effects.includes(first.effect) ? first.effect : 'none';
  const update = (patch: Partial<ElementAnimation>) => {
    const s = useStore.getState();
    s.record();
    s.updateElements(
      els.map((e) => e.id),
      (el) => {
        const next = { ...el.animation, ...patch };
        // changing the effect itself makes it a hand-set one, which "Animate board" leaves alone; an entrance doesn't
        if ('effect' in patch || 'speed' in patch || 'reverse' in patch) delete next.auto;
        // an effect that doesn't suit this element (a pulse on an arrow in a mixed selection) is left out
        if (patch.effect && !(isLinear(el) ? LINE_EFFECTS : SHAPE_EFFECTS).includes(patch.effect)) next.effect = el.animation?.effect;
        return { animation: cleanAnimation(next) };
      },
    );
  };
  const reversible = effect === 'flow' || effect === 'dots' || effect === 'spin';

  return (
    <div className="anim-fields sp-field wide">
      {/* the style panel's Animation group heading names the whole group; this names the effect picker */}
      <h4>{t('anim.effect')}</h4>
      <select aria-label={t('anim.effect')} title={t('anim.effect')} value={effect} onChange={(e) => update({ effect: e.target.value as LoopEffect })} data-testid="anim-effect">
        {effects.map((v) => (
          <option key={v} value={v}>
            {t(EFFECT_KEY[v])}
          </option>
        ))}
      </select>
      {effect !== 'none' && (
        <>
          <div className="seg" role="group" aria-label={t('anim.speed')}>
            {SPEEDS.map((v) => (
              <button key={v} className={(first.speed ?? 'normal') === v ? 'active' : ''} aria-pressed={(first.speed ?? 'normal') === v} onClick={() => update({ speed: v })}>
                {t(SPEED_KEY[v])}
              </button>
            ))}
          </div>
          {reversible && (
            <label className="check">
              <input type="checkbox" checked={!!first.reverse} onChange={(e) => update({ reverse: e.target.checked })} /> {effect === 'spin' ? t('anim.anticlockwise') : t('anim.reverse')}
            </label>
          )}
        </>
      )}
      <h4>{t('anim.entrance')}</h4>
      <select aria-label={t('anim.entrance')} title={t('anim.entranceHint')} value={first.entrance ?? 'none'} onChange={(e) => update({ entrance: e.target.value as EntranceEffect })} data-testid="anim-entrance">
        {ENTRANCES.map((v) => (
          <option key={v} value={v}>
            {t(ENTRANCE_KEY[v])}
          </option>
        ))}
      </select>
      {prefersReducedMotion() && <p className="hint">{t('anim.reducedMotion')}</p>}
    </div>
  );
}
