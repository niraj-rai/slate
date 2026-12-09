import { useEffect, useRef, useState } from 'react';
import { Check, Code2, StickyNote, Wand2 } from 'lucide-react';
import type { CopilotBlockRenderer } from '@slate/ui/src/copilot';
import { useT } from '../i18n';
import type { CopilotStickiesTheme, FromFrame } from '../platform/copilotBridge';

const post = (message: FromFrame) => window.parent.postMessage(message, location.origin);

const button =
  'inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-label font-medium transition-colors disabled:cursor-default disabled:opacity-60';

/**
 * A diagram to put on the board, drawn small by the app's own engine, exactly as it will be drawn.
 * Code that doesn't draw says why and offers nothing to press.
 */
export const DiagramPreview: CopilotBlockRenderer<{ code: string; mode?: 'insert' | 'replace' }> = ({ data, spent, resolve, auto }) => {
  const t = useT();
  const [drawn, setDrawn] = useState<{ svg: string } | { problem: string } | null>(null);
  const [showCode, setShowCode] = useState(false);
  const replace = data.mode === 'replace';

  useEffect(() => {
    let gone = false;
    (async () => {
      const [{ generateFromCode }, { exportSvg }] = await Promise.all([import('../dsl/generate'), import('../lib/export')]);
      const result = await generateFromCode(data.code);
      if (gone) return;
      if (result.errors.length || !result.elements.length) {
        setDrawn({ problem: result.errors.map((e) => `${t('copilot.line', { line: e.line })}: ${e.message}`).join('; ') || t('copilot.drawsNothing') });
        return;
      }
      const dark = document.documentElement.classList.contains('dark');
      const { svg } = await exportSvg(result.elements, { background: false, dark, padding: 16 });
      if (!gone) setDrawn({ svg });
    })().catch(() => !gone && setDrawn({ problem: t('copilot.drawsNothing') }));
    return () => {
      gone = true;
    };
  }, [data.code, t]);

  const place = () => {
    post({ type: 'copilot:diagram', code: data.code, replace });
    resolve?.();
  };

  // Auto mode: on the board once it is known to draw, and only once.
  useApplyOnce(auto && !spent && drawn !== null && 'svg' in drawn, place);

  return (
    <div className="space-y-2 rounded-xl border border-border bg-card p-2" data-testid="diagram-preview">
      <div className="flex h-44 items-center justify-center overflow-hidden rounded-lg bg-background">
        {drawn === null && <span className="text-caption text-muted-foreground">{t('copilot.drawing')}</span>}
        {drawn && 'svg' in drawn && (
          <img src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(drawn.svg)}`} alt={t('copilot.diagramPreview')} className="max-h-full max-w-full object-contain" />
        )}
        {drawn && 'problem' in drawn && (
          <p role="alert" className="px-3 text-center text-caption text-destructive">
            {t('copilot.cantDraw', { problem: drawn.problem })}
          </p>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {drawn && 'svg' in drawn && (
          <button type="button" onClick={place} disabled={spent} className={`${button} bg-primary text-primary-foreground hover:bg-primary/90`}>
            {spent ? <Check className="size-3.5" /> : <Wand2 className="size-3.5" />}
            {spent ? t('copilot.onTheBoard') : replace ? t('copilot.replaceDiagram') : t('copilot.insertDiagram')}
          </button>
        )}
        <button type="button" onClick={() => setShowCode((s) => !s)} aria-expanded={showCode} className={`${button} text-muted-foreground hover:bg-secondary`}>
          <Code2 className="size-3.5" />
          {showCode ? t('copilot.hideCode') : t('copilot.showCode')}
        </button>
      </div>
      {showCode && <pre className="max-h-48 overflow-auto rounded-lg bg-muted p-2 text-caption leading-relaxed">{data.code}</pre>}
    </div>
  );
};

/** Ideas to add to the board as sticky notes, a column per theme. */
export const StickiesPreview: CopilotBlockRenderer<{ topic: string; themes: CopilotStickiesTheme[] }> = ({ data, spent, resolve, auto }) => {
  const t = useT();
  const add = () => {
    post({ type: 'copilot:stickies', topic: data.topic, themes: data.themes });
    resolve?.();
  };
  useApplyOnce(auto && !spent, add);

  return (
    <div className="space-y-2 rounded-xl border border-border bg-card p-3" data-testid="stickies-preview">
      <p className="text-body-sm font-medium">{data.topic}</p>
      <div className="grid gap-2 sm:grid-cols-2">
        {data.themes.map((theme, i) => (
          <div key={i} className="space-y-1">
            <p className="text-caption font-medium uppercase tracking-wider text-muted-foreground">{theme.name}</p>
            <ul className="space-y-1">
              {theme.ideas.map((idea, j) => (
                <li key={j} className="rounded-md bg-amber-100 px-2 py-1 text-caption text-amber-950">
                  {idea}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <button type="button" onClick={add} disabled={spent} className={`${button} bg-primary text-primary-foreground hover:bg-primary/90`}>
        {spent ? <Check className="size-3.5" /> : <StickyNote className="size-3.5" />}
        {spent ? t('copilot.onTheBoard') : t('copilot.addStickies')}
      </button>
    </div>
  );
};

/**
 * Runs `apply` the first time `ready` is true, and never again for this block: a re-render, or
 * React running effects twice in development, must not put a second copy on the board.
 */
function useApplyOnce(ready: boolean | undefined, apply: () => void) {
  const done = useRef(false);
  const latest = useRef(apply);
  // before the effect below, which runs after it
  useEffect(() => {
    latest.current = apply;
  });
  useEffect(() => {
    if (!ready || done.current) return;
    done.current = true;
    latest.current();
  }, [ready]);
}
