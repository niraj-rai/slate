import { PanelResizer } from './PanelResizer';
import { ArrowDown, ArrowUp, Frame, Play, X } from 'lucide-react';
import { useStore } from '../store/store';
import { animateViewport, fitBounds } from '../lib/viewport';
import { startPresentation } from '../lib/presentation';
import { ElementView } from '../render/ElementView';
import { boundsContain, getElementBounds } from '../lib/geometry';
import type { SlideTransition, XElement } from '../types';
import { useT, type TKey } from '../i18n';
import { getSlides, slideBuilds } from '../lib/presentation';
import { TRANSITIONS, renumber, type BuildStep } from '../lib/animation';
import { labelOf } from '../a11y/canvasA11y';

const TRANSITION_KEY: Record<SlideTransition, TKey> = {
  none: 'anim.transNone',
  fade: 'anim.transFade',
  slide: 'anim.transSlide',
  zoom: 'anim.transZoom',
  morph: 'anim.transMorph',
};

/** A frame's builds in click order, each movable earlier or later. */
function BuildList({ steps, elements }: { steps: BuildStep[]; elements: XElement[] }) {
  const t = useT();
  if (!steps.length) return null;
  const move = (i: number, dir: -1 | 1) => {
    const j = i + dir;
    if (j < 0 || j >= steps.length) return;
    const order = steps.map((st) => st.ids);
    [order[i], order[j]] = [order[j], order[i]];
    // every element of a step gets the step's number, so groups stay together
    const nums = renumber(order.map((ids) => ids.join(' ')));
    const byId = new Map<string, number>();
    order.forEach((ids) => ids.forEach((id) => byId.set(id, nums.get(ids.join(' '))!)));
    const s = useStore.getState();
    s.record();
    s.updateElements([...byId.keys()], (el) => ({ animation: { ...el.animation, order: byId.get(el.id) } }));
  };
  return (
    <details className="frame-builds" onClick={(e) => e.stopPropagation()}>
      <summary>{t('anim.builds', { n: steps.length })}</summary>
      <ol className="build-list">
        {steps.map((st, i) => {
          const el = elements.find((e) => e.id === st.ids[0]);
          const name = el ? labelOf(el) : '';
          return (
            <li key={st.ids.join(' ')}>
              <span className="frame-index">{i + 1}</span>
              <span className="build-label" title={name}>
                {name}
              </span>
              <button className="icon-btn ghost" disabled={i === 0} onClick={() => move(i, -1)} title={t('anim.buildEarlier')} aria-label={t('anim.buildEarlierNamed', { name })}>
                <ArrowUp size={13} />
              </button>
              <button className="icon-btn ghost" disabled={i === steps.length - 1} onClick={() => move(i, 1)} title={t('anim.buildLater')} aria-label={t('anim.buildLaterNamed', { name })}>
                <ArrowDown size={13} />
              </button>
            </li>
          );
        })}
      </ol>
    </details>
  );
}
import { rich } from '../i18n/rich';

function FrameThumb({ frame, elements }: { frame: XElement; elements: XElement[] }) {
  const fb = getElementBounds(frame);
  const inside = elements.filter((e) => e.type !== 'frame' && boundsContain(fb, getElementBounds(e)));
  return (
    <svg viewBox={`${fb.minX} ${fb.minY} ${fb.maxX - fb.minX} ${fb.maxY - fb.minY}`} preserveAspectRatio="xMidYMid meet">
      <rect x={fb.minX} y={fb.minY} width={fb.maxX - fb.minX} height={fb.maxY - fb.minY} fill={frame.backgroundColor === 'transparent' ? '#ffffff' : frame.backgroundColor} />
      {inside.map((el) => (
        <ElementView key={el.id} el={el} />
      ))}
    </svg>
  );
}

/** Lists frames in slide order; reorder, rename, jump to, or present from any frame. */
export function FramesPanel() {
  const t = useT();
  const elements = useStore((s) => s.elements);
  const set = useStore((s) => s.set);
  const theme = useStore((s) => s.theme);
  const presentation = useStore((s) => s.presentation);
  const frames = elements.filter((e) => e.type === 'frame');
  const builds = frames.length ? slideBuilds(elements, getSlides(elements)) : [];

  const move = (id: string, dir: -1 | 1) => {
    const s = useStore.getState();
    const fr = s.elements.filter((e) => e.type === 'frame');
    const i = fr.findIndex((f) => f.id === id);
    const j = i + dir;
    if (j < 0 || j >= fr.length) return;
    [fr[i], fr[j]] = [fr[j], fr[i]];
    s.record();
    s.setElements([...fr, ...s.elements.filter((e) => e.type !== 'frame')]);
  };

  const focus = (f: XElement) => {
    const s = useStore.getState();
    s.set({ selectedIds: [f.id], tool: 'selection' });
    animateViewport(fitBounds(getElementBounds(f), window.innerWidth, window.innerHeight, 90));
  };

  return (
    <aside className="side-panel island frames-panel">
      <PanelResizer />
      <header>
        <strong>{t('frames.title')}</strong>
        <div className="spacer" />
        <button className="pill primary small" disabled={!elements.length} onClick={() => startPresentation(0)} title={t('frames.presentFromFirst')}>
          <Play size={13} /> {t('frames.present')}
        </button>
        <button className="icon-btn ghost" onClick={() => set({ panel: null })} title={t('common.close')}>
          <X size={16} />
        </button>
      </header>
      {frames.length > 0 && (
        <label className="frames-defaults">
          {t('anim.boardTransition')}
          <select
            value={presentation.transition}
            data-testid="board-transition"
            onChange={(e) => set({ presentation: { ...presentation, transition: e.target.value as SlideTransition } })}
          >
            {TRANSITIONS.map((v) => (
              <option key={v} value={v}>
                {t(TRANSITION_KEY[v])}
              </option>
            ))}
          </select>
        </label>
      )}
      <div className="panel-scroll">
        {!frames.length && (
          <div className="empty-frames">
            <Frame size={28} />
            <p>
              {rich('frames.empty', { key: <kbd>F</kbd> })}
            </p>
            <button className="pill" onClick={() => set({ tool: 'frame', panel: null })}>
              <Frame size={14} /> {t('frames.addFrame')}
            </button>
          </div>
        )}
        <ol className="frame-list">
          {frames.map((f, i) => (
            <li key={f.id} onClick={() => focus(f)}>
              <div className={`frame-thumb ${theme === 'dark' ? 'mini-dark' : ''}`}>
                <FrameThumb frame={f} elements={elements} />
              </div>
              <div className="frame-meta">
                <span className="frame-index">{i + 1}</span>
                <input
                  value={f.name ?? ''}
                  placeholder={t('frames.frameN', { n: i + 1 })}
                  onClick={(e) => e.stopPropagation()}
                  onFocus={() => useStore.getState().record()}
                  onChange={(e) => useStore.getState().updateElements([f.id], { name: e.target.value })}
                  onKeyDown={(e) => {
                    e.stopPropagation();
                    if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
                  }}
                />
                <div className="row" onClick={(e) => e.stopPropagation()}>
                  <button className="icon-btn ghost" disabled={i === 0} onClick={() => move(f.id, -1)} title={t('frames.moveEarlier')}>
                    <ArrowUp size={14} />
                  </button>
                  <button className="icon-btn ghost" disabled={i === frames.length - 1} onClick={() => move(f.id, 1)} title={t('frames.moveLater')}>
                    <ArrowDown size={14} />
                  </button>
                  <button className="icon-btn ghost" onClick={() => startPresentation(i)} title={t('frames.presentFromThis')}>
                    <Play size={14} />
                  </button>
                </div>
                <div className="frame-anim" onClick={(e) => e.stopPropagation()}>
                  <select
                    aria-label={t('anim.frameTransition', { name: f.name || t('frames.frameN', { n: i + 1 }) })}
                    title={t('anim.transition')}
                    value={f.transition ?? ''}
                    data-testid="frame-transition"
                    onChange={(e) => {
                      const s = useStore.getState();
                      s.record();
                      s.updateElements([f.id], { transition: (e.target.value || undefined) as SlideTransition | undefined });
                    }}
                  >
                    <option value="">{t('anim.transDefault', { name: t(TRANSITION_KEY[presentation.transition]) })}</option>
                    {TRANSITIONS.map((v) => (
                      <option key={v} value={v}>
                        {t(TRANSITION_KEY[v])}
                      </option>
                    ))}
                  </select>
                  <BuildList steps={builds[i] ?? []} elements={elements} />
                </div>
              </div>
            </li>
          ))}
        </ol>
      </div>
      <p className="hint">{t('frames.hint', { arrows: '←/→', f: 'F', esc: 'Esc' })}</p>
      {frames.length > 0 && <p className="hint">{t('anim.buildsHint')}</p>}
    </aside>
  );
}
