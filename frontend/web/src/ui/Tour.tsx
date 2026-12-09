import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { BrandMark } from '../brand/Mark';
import { ArrowLeft, ArrowRight, Compass } from 'lucide-react';
import { useStore } from '../store/store';
import { Kbd } from './Tooltip';
import { TOUR_STEPS, endTour, goTo } from './tourControl';
import { useT } from '../i18n';

export function Tour() {
  const t = useT();
  const step = useStore((s) => s.tourStep);
  const [found, setFound] = useState<{ step: number; rect: DOMRect | null } | null>(null);
  const [card, setCard] = useState<{ left: number; top: number } | null>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const def = step === null ? null : TOUR_STEPS[step];
  // a rect found for an earlier step doesn't count
  const rect = found && found.step === step ? found.rect : null;

  // open the step, then find its target (it may take a frame or two to appear)
  useEffect(() => {
    if (!def || step === null) return;
    const setRect = (r: DOMRect | null) => setFound({ step, rect: r });
    def.enter?.();
    let tries = 0;
    let raf = 0;
    const find = () => {
      const el = def.target ? document.querySelector(def.target) : null;
      if (el || !def.target || tries > 30) {
        setRect(el ? el.getBoundingClientRect() : null);
        return;
      }
      tries++;
      raf = requestAnimationFrame(find);
    };
    find();
    const onResize = () => {
      const el = def.target ? document.querySelector(def.target) : null;
      setRect(el ? el.getBoundingClientRect() : null);
    };
    window.addEventListener('resize', onResize);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', onResize);
    };
  }, [def, step]);

  // keyboard: → / Enter next, ← back, Esc skip
  useEffect(() => {
    if (step === null) return;
    const onKey = (e: KeyboardEvent) => {
      const keys = ['ArrowRight', 'Enter', 'ArrowLeft', 'Escape'];
      if (!keys.includes(e.key)) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (e.key === 'Escape') endTour();
      else if (e.key === 'ArrowLeft') goTo(step - 1);
      else goTo(step + 1);
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [step]);

  // place the card next to the spotlight, preferring below, then above, then beside
  useLayoutEffect(() => {
    const box = cardRef.current?.getBoundingClientRect();
    if (!box) return;
    const W = window.innerWidth;
    const H = window.innerHeight;
    if (!rect) return setCard({ left: (W - box.width) / 2, top: (H - box.height) / 2 });
    const gap = 16;
    const clampX = (x: number) => Math.min(W - box.width - 12, Math.max(12, x));
    const clampY = (y: number) => Math.min(H - box.height - 12, Math.max(12, y));
    const centerX = rect.left + rect.width / 2 - box.width / 2;
    if (rect.bottom + gap + box.height < H - 12) return setCard({ left: clampX(centerX), top: rect.bottom + gap });
    if (rect.top - gap - box.height > 12) return setCard({ left: clampX(centerX), top: rect.top - gap - box.height });
    const left = rect.right + gap + box.width < W ? rect.right + gap : rect.left - gap - box.width;
    setCard({ left: clampX(left), top: clampY(rect.top + rect.height / 2 - box.height / 2) });
  }, [rect, step]);

  if (!def || step === null) return null;
  const pad = 6;
  const last = step === TOUR_STEPS.length - 1;

  return (
    <div className="tour" role="dialog" aria-modal="true" aria-label={t(def.title)}>
      {rect ? (
        <div className="tour-spotlight" style={{ left: rect.left - pad, top: rect.top - pad, width: rect.width + pad * 2, height: rect.height + pad * 2 }} />
      ) : (
        <div className="tour-dim" />
      )}
      <div ref={cardRef} className="tour-card island" style={{ left: card?.left ?? -9999, top: card?.top ?? -9999 }}>
        <div className="tour-head">
          <Compass size={15} />
          <span>
            {t('app.tourStepOf', { step: step + 1, total: TOUR_STEPS.length })}
          </span>
          <div className="spacer" />
          {!last && (
            <button className="tour-skip" onClick={endTour}>
              {t('app.skipTour')}
            </button>
          )}
        </div>
        {!def.target && <BrandMark size={36} />}
        <h3>{t(def.title)}</h3>
        <p>{t(def.body, def.bodyVars)}</p>
        {def.keys && <Kbd keys={def.keys} />}
        <div className="tour-foot">
          <div className="tour-dots">
            {TOUR_STEPS.map((_, i) => (
              <button key={i} className={i === step ? 'active' : i < step ? 'done' : ''} onClick={() => goTo(i)} aria-label={t('app.tourStep', { n: i + 1 })} />
            ))}
          </div>
          <div className="row">
            {step > 0 && (
              <button className="pill small" onClick={() => goTo(step - 1)}>
                <ArrowLeft size={13} /> {t('common.back')}
              </button>
            )}
            <button className="pill small primary" autoFocus onClick={() => (last ? endTour() : goTo(step + 1))}>
              {last ? t('app.startDrawing') : step === 0 ? t('app.showMeAround') : t('common.next')} {!last && <ArrowRight size={13} />}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
