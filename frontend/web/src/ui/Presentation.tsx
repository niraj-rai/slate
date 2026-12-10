import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Maximize2, Minimize2, Pause, Play, X } from 'lucide-react';
import { useStore } from '../store/store';
import { getSlides, goToSlide, liveCamera, liveHole, maskPath, nextStep, prevStep, slideBuilds, stopPresentation } from '../lib/presentation';
import { hasLoopingAnimation } from '../lib/animation';
import { toggleAnimations } from '../lib/animationControl';
import { useT } from '../i18n';
import { PresentLaserButton } from './LaserOptions';
import { clearLaser, hasLaserTrail } from '../canvas/laserTrail';

export function Presentation() {
  const t = useT();
  const presenting = useStore((s) => s.presenting);
  const elements = useStore((s) => s.elements);
  const boardName = useStore((s) => s.boardName);
  const viewport = useStore((s) => s.viewport);
  const theme = useStore((s) => s.theme);
  const step = useStore((s) => s.presentStep);
  const paused = useStore((s) => s.animationsPaused);
  const [fullscreen, setFullscreen] = useState(!!document.fullscreenElement);
  const [, setSize] = useState(0);

  useEffect(() => {
    if (presenting === null) return;
    const onKey = (e: KeyboardEvent) => {
      const cur = useStore.getState().presenting ?? 0;
      const handled = new Set(['ArrowRight', 'ArrowDown', 'PageDown', ' ', 'Enter', 'ArrowLeft', 'ArrowUp', 'PageUp', 'Backspace', 'Home', 'End', 'Escape', 'f', 'F']);
      if (!handled.has(e.key)) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (['ArrowRight', 'ArrowDown', 'PageDown', ' ', 'Enter'].includes(e.key)) nextStep();
      else if (['ArrowLeft', 'ArrowUp', 'PageUp', 'Backspace'].includes(e.key)) prevStep();
      else if (e.key === 'Home') goToSlide(0, { animate: cur !== 0 });
      else if (e.key === 'End') goToSlide(Number.MAX_SAFE_INTEGER, { step: 'all' });
      // strokes that stay are cleared first; the next Escape ends the presentation
      else if (e.key === 'Escape') {
        if (useStore.getState().laser.duration !== 'short' && hasLaserTrail()) clearLaser();
        else stopPresentation();
      }
      else if (e.key.toLowerCase() === 'f') toggleFullscreen();
    };
    const onResize = () => {
      setSize((n) => n + 1);
      goToSlide(useStore.getState().presenting ?? 0, { animate: false, step: useStore.getState().presentStep });
    };
    const onFs = () => {
      const fs = !!document.fullscreenElement;
      setFullscreen(fs);
      // the browser takes the first Esc to leave full screen and doesn't pass it on, so leaving
      // full screen ends the presentation, unless the person left it with F or the button
      if (!fs && !leavingOnPurpose) stopPresentation();
      leavingOnPurpose = false;
    };
    window.addEventListener('keydown', onKey, true);
    window.addEventListener('resize', onResize);
    document.addEventListener('fullscreenchange', onFs);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      window.removeEventListener('resize', onResize);
      document.removeEventListener('fullscreenchange', onFs);
    };
  }, [presenting === null]); // eslint-disable-line react-hooks/exhaustive-deps

  if (presenting === null) return null;
  const slides = getSlides(elements, boardName);
  if (!slides.length) return null;
  const i = Math.min(presenting, slides.length - 1);
  const slide = slides[i];
  const builds = slideBuilds(elements, slides)[i] ?? [];
  const atEnd = i === slides.length - 1 && step >= builds.length;

  // mask everything outside the current slide (screen coordinates, follows the animation)
  const W = window.innerWidth;
  const H = window.innerHeight;
  const maskColor = theme === 'dark' ? '#121212' : '#ffffff';

  return (
    <>
      <svg className="present-mask" width={W} height={H}>
        <path d={maskPath(liveHole() ?? slide.bounds, liveCamera() ?? viewport, W, H)} fill={maskColor} fillRule="evenodd" />
      </svg>
      {/* the fade transition dips to this colour between slides */}
      <div className="present-curtain" style={{ background: maskColor }} aria-hidden="true" />
      <div className="present-bar island" onPointerDown={(e) => e.stopPropagation()}>
        <button className="icon-btn ghost" disabled={i === 0 && step === 0} onClick={prevStep} title={t('app.prevSlide', { key: '←' })}>
          <ChevronLeft size={18} />
        </button>
        <span className="present-count">
          {i + 1} / {slides.length}
        </span>
        <span className="present-name" title={slide.name}>
          {slide.name}
        </span>
        {builds.length > 0 && (
          <span className="present-builds" data-testid="present-builds">
            {t('anim.buildProgress', { n: step, total: builds.length })}
          </span>
        )}
        <button className="icon-btn ghost" disabled={atEnd} onClick={nextStep} title={t('app.nextSlide', { key: '→ or Space' })}>
          <ChevronRight size={18} />
        </button>
        <div className="divider" />
        {hasLoopingAnimation(elements) && (
          <button className="icon-btn ghost" onClick={toggleAnimations} title={paused ? t('anim.playTitle', { key: '⌥⇧A' }) : t('anim.pauseTitle', { key: '⌥⇧A' })} aria-label={t('anim.pauseLabel')} aria-pressed={paused}>
            {paused ? <Play size={16} /> : <Pause size={16} />}
          </button>
        )}
        <PresentLaserButton />
        <button className="icon-btn ghost" onClick={toggleFullscreen} title={t('app.fullScreen', { key: 'F' })}>
          {fullscreen ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
        </button>
        <button className="icon-btn ghost" onClick={stopPresentation} title={t('app.exitPresentation', { key: 'Esc' })}>
          <X size={18} />
        </button>
      </div>
      <div className="present-hint">{t('app.laserHint')}</div>
    </>
  );
}

/** Set while the presentation leaves full screen itself, so leaving doesn't end it. */
let leavingOnPurpose = false;

function toggleFullscreen() {
  if (document.fullscreenElement) {
    leavingOnPurpose = true;
    document.exitFullscreen?.().catch(() => (leavingOnPurpose = false));
  }
  else document.documentElement.requestFullscreen?.().catch(() => {});
}
