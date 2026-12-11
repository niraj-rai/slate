import { useEffect, useRef, useState } from 'react';
import { Check, Code2, FilePlus2, Pencil, StickyNote, Wand2 } from 'lucide-react';
import type { CopilotBlockRenderer } from '@slate/ui/src/copilot';
import { useT } from '../i18n';
import { MOST_PLACED, type CopilotStickiesTheme } from '../platform/copilotBridge';
import { post, runOnBoard } from './board';

const button =
  'cv-button inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-label font-medium transition-colors disabled:cursor-default disabled:opacity-60';

/**
 * A diagram to put on the board, drawn small by the app's own engine, exactly as it will be drawn:
 * Insert (or Replace) puts it on the board, Open as a new board makes a board of it, and Edit code
 * lets the person change it first, the preview following what they type. Code that doesn't draw
 * says why and offers nothing to put on the board.
 */
export const DiagramPreview: CopilotBlockRenderer<{ code: string; mode?: 'insert' | 'replace' }> = ({ data, spent, resolve, auto }) => {
  const t = useT();
  const [code, setCode] = useState(data.code);
  const [drawn, setDrawn] = useState<{ svg: string } | { problem: string } | null>(null);
  const [view, setView] = useState<'preview' | 'code' | 'edit'>('preview');
  const [opened, setOpened] = useState<'no' | 'opening' | 'yes'>('no');
  const replace = data.mode === 'replace';
  const edited = code !== data.code;

  useEffect(() => {
    let gone = false;
    // what the person types redraws a moment after they stop
    const timer = setTimeout(
      () =>
        void (async () => {
          const [{ generateFromCode }, { exportSvg }] = await Promise.all([import('../dsl/generate'), import('../lib/export')]);
          const result = await generateFromCode(code);
          if (gone) return;
          if (result.errors.length || !result.elements.length) {
            setDrawn({ problem: result.errors.map((e) => `${t('copilot.line', { line: e.line })}: ${e.message}`).join('; ') || t('copilot.drawsNothing') });
            return;
          }
          const dark = document.documentElement.classList.contains('dark');
          const { svg } = await exportSvg(result.elements, { background: false, dark, padding: 16 });
          if (!gone) setDrawn({ svg });
        })().catch(() => !gone && setDrawn({ problem: t('copilot.drawsNothing') })),
      code === data.code ? 0 : 400,
    );
    return () => {
      gone = true;
      clearTimeout(timer);
    };
  }, [code, data.code, t]);

  const place = () => {
    post({ type: 'copilot:diagram', code, replace });
    resolve?.();
  };

  const openAsBoard = async () => {
    setOpened('opening');
    try {
      const { ran } = await runOnBoard([{ op: 'diagram', code, mode: 'board' }]);
      setOpened(ran.outcomes.every((o) => o.ok) ? 'yes' : 'no');
    } catch {
      setOpened('no');
    }
  };

  // Auto mode: on the board once it is known to draw, and only once.
  useApplyOnce(auto && !spent && drawn !== null && 'svg' in drawn, place);
  const draws = drawn !== null && 'svg' in drawn;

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
        {draws && (
          <button type="button" onClick={place} disabled={spent && !edited} className={`${button} bg-primary text-primary-foreground hover:bg-primary/90`}>
            {spent && !edited ? <Check className="size-3.5" /> : <Wand2 className="size-3.5" />}
            {spent && !edited ? t('copilot.onTheBoard') : replace ? t('copilot.replaceDiagram') : t('copilot.insertDiagram')}
          </button>
        )}
        {draws && (
          <button type="button" onClick={() => void openAsBoard()} disabled={opened !== 'no'} className={`${button} border border-border bg-background hover:bg-secondary`} data-testid="copilot-open-board">
            {opened === 'yes' ? <Check className="size-3.5" /> : <FilePlus2 className="size-3.5" />}
            {opened === 'yes' ? t('copilot.openedAsBoard') : t('copilot.openAsBoard')}
          </button>
        )}
        <button
          type="button"
          onClick={() => setView((v) => (v === 'edit' ? 'preview' : 'edit'))}
          aria-expanded={view === 'edit'}
          className={`${button} text-muted-foreground hover:bg-secondary`}
          data-testid="copilot-edit-code"
        >
          <Pencil className="size-3.5" />
          {view === 'edit' ? t('copilot.doneEditing') : t('copilot.editCode')}
        </button>
        {view !== 'edit' && (
          <button type="button" onClick={() => setView((v) => (v === 'code' ? 'preview' : 'code'))} aria-expanded={view === 'code'} className={`${button} text-muted-foreground hover:bg-secondary`}>
            <Code2 className="size-3.5" />
            {view === 'code' ? t('copilot.hideCode') : t('copilot.showCode')}
          </button>
        )}
      </div>
      {view === 'code' && (
        <pre dir="ltr" className="max-h-48 overflow-auto rounded-lg bg-muted p-2 text-caption leading-relaxed">
          {code}
        </pre>
      )}
      {view === 'edit' && (
        <textarea
          dir="ltr"
          value={code}
          onChange={(e) => setCode(e.target.value.slice(0, MOST_PLACED.code))}
          spellCheck={false}
          rows={Math.min(14, Math.max(5, code.split('\n').length + 1))}
          aria-label={t('copilot.codeLabel')}
          placeholder={t('code.placeholder', { example: 'User > API > Database', mermaid: 'flowchart LR\n  A --> B' })}
          className="w-full resize-y rounded-lg border border-input bg-background p-2 font-mono text-caption leading-relaxed outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50"
          data-testid="copilot-code-editor"
        />
      )}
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
