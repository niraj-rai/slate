import { useEffect, useMemo, useState } from 'react';
import { BookOpen, X } from 'lucide-react';
import { PanelResizer } from './PanelResizer';
import { useStore, screenToWorld } from '../store/store';
import { hitTest } from '../lib/geometry';
import { boardDiagrams, diagramFor, diagramName, explainDiagram, explainElement, nameOf, templateOnly, type BoardDiagram } from '../help/explain';
import { AskCopilot } from './AskCopilot';
import { useLanguage, useT } from '../i18n';
import type { XElement } from '../types';

/** The element under the pointer while it moves over the board (not over a panel), topmost first. */
function usePointedElement(): string | null {
  const [id, setId] = useState<string | null>(null);
  useEffect(() => {
    let frame = 0;
    const onMove = (e: PointerEvent) => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const over = e.target instanceof Element ? e.target.closest('.canvas-container') : null;
        if (!over) return;
        const { elements, viewport } = useStore.getState();
        const p = screenToWorld(e.clientX, e.clientY, viewport);
        const tolerance = 6 / viewport.zoom;
        // frames (groups, lanes) last, so what's inside them wins
        const hit = (pick: (el: XElement) => boolean) => {
          for (let i = elements.length - 1; i >= 0; i--) if (pick(elements[i]) && hitTest(elements[i], p, tolerance)) return elements[i];
          return undefined;
        };
        setId((hit((el) => el.type !== 'frame') ?? hit((el) => el.type === 'frame'))?.id ?? null);
      });
    };
    window.addEventListener('pointermove', onMove);
    return () => {
      window.removeEventListener('pointermove', onMove);
      cancelAnimationFrame(frame);
    };
  }, []);
  return id;
}

/**
 * Explain this diagram: how to read the diagram on the board, and what the selected object (or the
 * one under the pointer) means in it. Fixed text, read from the diagram's code and shapes; Copilot
 * only when the person asks it something.
 */
export function ExplainPanel() {
  const t = useT();
  useLanguage();
  const elements = useStore((s) => s.elements);
  const code = useStore((s) => s.code);
  const selectedIds = useStore((s) => s.selectedIds);
  const set = useStore((s) => s.set);
  const pointedId = usePointedElement();
  const [chosen, setChosen] = useState(0);

  const diagrams = useMemo(() => boardDiagrams(elements, code), [elements, code]);
  const selected = selectedIds.length === 1 ? elements.find((e) => e.id === selectedIds[0]) : undefined;
  const pointed = !selected && pointedId ? elements.find((e) => e.id === pointedId) : undefined;
  const focus = selected ?? pointed;
  const focusDiagram = focus && diagramFor(diagrams, focus);
  const diagram: BoardDiagram | undefined = focusDiagram ?? diagrams[Math.min(chosen, diagrams.length - 1)];
  const about = diagram && explainDiagram(diagram);
  const object = focus && explainElement(focus, focusDiagram, elements);

  return (
    <aside className="side-panel island explain-panel" aria-label={t('kc.explainTitle')} data-testid="explain-panel">
      <PanelResizer />
      <header>
        <strong>{t('kc.explainTitle')}</strong>
        <div className="spacer" />
        <button className="icon-btn ghost" onClick={() => set({ panel: null })} title={t('common.close')} aria-label={t('common.close')}>
          <X size={16} />
        </button>
      </header>
      <div className="explain-body">
        {!diagram && !focus && <p className="hint">{t('kc.explainEmpty')}</p>}

        {diagrams.length > 1 && !focusDiagram && (
          <label className="explain-which">
            {t('kc.explainWhich')}
            <select value={Math.min(chosen, diagrams.length - 1)} onChange={(e) => setChosen(Number(e.target.value))}>
              {diagrams.map((d, i) => (
                <option key={d.id ?? 'loose'} value={i}>
                  {i + 1}. {diagramName(d)}
                </option>
              ))}
            </select>
          </label>
        )}

        {about && diagram && (
          <section className="explain-diagram" data-kind={diagram.kind} data-template={diagram.template}>
            <h4>{about.title}</h4>
            {diagram.inferred && <p className="hint">{t('kc.explainNoDiagram')}</p>}
            {about.body.map((p) => (
              <p key={p}>{p}</p>
            ))}
            {!templateOnly(diagram) && (
              <button
                className="pill small"
                onClick={() => set({ helpOpen: true, helpTab: 'diagrams', helpGuide: diagram.kind })}
              >
                <BookOpen size={13} /> {t('kc.explainOpenGuide')}
              </button>
            )}
          </section>
        )}

        {selectedIds.length > 1 && <p className="hint">{t('kc.explainMany', { count: selectedIds.length })}</p>}

        {object && focus && (
          <section className="explain-object" data-testid="explain-object" aria-live="polite">
            <span className="explain-tag">{selected ? t('kc.explainSelected') : t('kc.explainPointed')}</span>
            <h4>{object.title}</h4>
            {object.body.map((p) => (
              <p key={p}>{p}</p>
            ))}
          </section>
        )}

        {!focus && diagram && selectedIds.length <= 1 && <p className="hint">{t('kc.explainHint')}</p>}

        {(diagram || focus) && (
          <AskCopilot
            prefix={focus ? t('kc.askAboutObject', { name: nameOf(focus, elements) }) : ''}
            suggestions={focus ? [t('kc.askSuggestWhy')] : [t('kc.askSuggestRead'), t('kc.askSuggestImprove')]}
            // a pointed object is selected first, so Copilot knows which one "this" is
            before={() => focus && !selected && useStore.getState().select([focus.id])}
          />
        )}
      </div>
    </aside>
  );
}
