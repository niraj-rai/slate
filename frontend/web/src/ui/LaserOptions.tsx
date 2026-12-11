/**
 * The laser pointer's options: its colour and how long a stroke stays. Shown beside the canvas
 * while the laser tool is chosen, and from a button in the presentation bar.
 */
import { useEffect, useId, useRef, useState } from 'react';
import { Eraser, Wand2 } from 'lucide-react';
import { useStore } from '../store/store';
import { useT, type TKey } from '../i18n';
import { LASER_COLORS, LASER_DURATIONS, LASER_HOLD_MS, type LaserColorId, type LaserDuration } from '../lib/laser';
import { clearLaser, useLaserTrail } from '../canvas/laserTrail';
import { useFitInViewport } from './fitInViewport';

const COLOR_NAME: Record<LaserColorId, TKey> = {
  red: 'toolbar.laserRed',
  orange: 'toolbar.laserOrange',
  green: 'toolbar.laserGreen',
  blue: 'toolbar.laserBlue',
  magenta: 'toolbar.laserMagenta',
};

export function LaserOptionsBody() {
  const t = useT();
  const laser = useStore((s) => s.laser);
  const showing = useLaserTrail((s) => s.trail.some((x) => x.points.length > 0));
  const colorId = useId();
  const durationId = useId();
  const set = (patch: Partial<typeof laser>) => useStore.setState({ laser: { ...laser, ...patch } });
  const label = (d: LaserDuration) => (d === 'short' ? t('toolbar.laserBrief') : d === 'hold' ? t('toolbar.laserHold') : t('toolbar.laserSeconds', { n: LASER_HOLD_MS[d] / 1000 }));
  const tip = (d: LaserDuration) => (d === 'short' ? t('toolbar.laserBriefTip') : d === 'hold' ? t('toolbar.laserHoldTip') : t('toolbar.laserSecondsTip', { n: LASER_HOLD_MS[d] / 1000 }));
  return (
    <>
      <div className="sp-field">
        <h4 id={colorId}>{t('toolbar.laserColor')}</h4>
        <div className="swatches laser-colors" role="group" aria-labelledby={colorId}>
          {LASER_COLORS.map((c) => (
            <button
              key={c.id}
              className={`swatch ${laser.color === c.id ? 'active' : ''}`}
              style={{ background: c.value }}
              title={t(COLOR_NAME[c.id])}
              aria-label={t(COLOR_NAME[c.id])}
              aria-pressed={laser.color === c.id}
              data-laser-color={c.id}
              onClick={() => set({ color: c.id })}
            />
          ))}
        </div>
      </div>
      <div className="sp-field">
        <h4 id={durationId}>{t('toolbar.laserStays')}</h4>
        <div className="seg small laser-durations" role="group" aria-labelledby={durationId}>
          {LASER_DURATIONS.map((d) => (
            <button key={d} className={`${laser.duration === d ? 'active' : ''} ${d === 'hold' ? 'hold' : ''}`} title={tip(d)} aria-pressed={laser.duration === d} data-laser-duration={d} onClick={() => set({ duration: d })}>
              {label(d)}
            </button>
          ))}
        </div>
      </div>
      {laser.duration !== 'short' && (
        <button className="pill small laser-clear" disabled={!showing} title={t('toolbar.laserClearTip')} onClick={clearLaser}>
          <Eraser size={14} /> {t('toolbar.laserClear')}
        </button>
      )}
    </>
  );
}

/** Beside the canvas while the laser tool is chosen. */
export function LaserPanel() {
  const t = useT();
  const tool = useStore((s) => s.tool);
  const ref = useRef<HTMLElement>(null);
  useFitInViewport(ref, tool === 'laser');
  if (tool !== 'laser') return null;
  return (
    <section ref={ref} className="island laser-panel" aria-label={t('toolbar.laserOptions')} data-testid="laser-panel">
      <LaserOptionsBody />
    </section>
  );
}

/** The presentation bar's laser button, opening the same options above the bar. */
export function PresentLaserButton() {
  const t = useT();
  const [open, setOpen] = useState(false);
  const color = useStore((s) => LASER_COLORS.find((c) => c.id === s.laser.color)?.value);
  const box = useRef<HTMLDivElement>(null);
  const pop = useRef<HTMLElement>(null);
  useFitInViewport(pop, open);
  // pointing at the slide closes the options, so they don't cover it
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener('pointerdown', away, true);
    return () => window.removeEventListener('pointerdown', away, true);
  }, [open]);
  return (
    <div className="present-laser" ref={box}>
      <button className="icon-btn ghost" aria-expanded={open} title={t('toolbar.laserOptionsButton')} aria-label={t('toolbar.laserOptionsButton')} onClick={() => setOpen((o) => !o)} data-testid="present-laser">
        <Wand2 size={16} color={color} />
      </button>
      {open && (
        <section ref={pop} className="island laser-panel present-laser-pop" aria-label={t('toolbar.laserOptions')} data-testid="laser-panel">
          <LaserOptionsBody />
        </section>
      )}
    </div>
  );
}
