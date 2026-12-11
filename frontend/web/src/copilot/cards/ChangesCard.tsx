import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  ChevronDown,
  Download,
  FilePlus2,
  LayoutTemplate,
  Link2,
  Loader2,
  MousePointer2,
  Network,
  Palette,
  Pencil,
  Play,
  Plus,
  Presentation,
  Shapes,
  Trash2,
  Undo2,
  Wand2,
  type LucideIcon,
} from 'lucide-react';
import type { CopilotBlockRenderer } from '@slate/ui/src/copilot';
import { useT } from '../../i18n';
import { useBoard } from '../board';
import { isDestructive, type CopilotOp } from '../tools/ops';
import { checkChanges } from './data';
import { describeOp } from './describe';
import { Card, CardButton } from './ui';
import { hash, labelsFor, useNames, usePlan } from './plan';

/** How many of a plan's lines show before "Show all". */
const SHOWN = 6;

const ICON: Partial<Record<CopilotOp['op'], LucideIcon>> = {
  add: Plus,
  connect: Link2,
  update: Pencil,
  style: Palette,
  delete: Trash2,
  select: MousePointer2,
  layout: Network,
  diagram: Wand2,
  template: LayoutTemplate,
  shape: Shapes,
  icon: Shapes,
  'board.new': FilePlus2,
  'board.open': FilePlus2,
  'board.rename': Pencil,
  present: Presentation,
  export: Download,
};

/**
 * The changes a reply proposes to the board, listed line by line before anything happens, with
 * Apply and, once applied, Undo. A plan that removes or replaces anything asks once more before it
 * runs, and Auto mode never applies one of those by itself.
 */
export const ChangesCard: CopilotBlockRenderer<unknown> = ({ data, messageId, spent, resolve, auto, title }) => {
  const t = useT();
  const plan = useMemo(() => checkChanges(data), [data]);
  const ops = useMemo(() => plan?.ops ?? [], [plan]);
  const key = `${messageId ?? 'reply'}:changes:${hash(JSON.stringify(ops))}`;
  const { state, set, apply, undo } = usePlan(key, ops, resolve);
  const [all, setAll] = useState(false);
  const label = labelsFor(ops);
  const name = useNames();
  const destructive = ops.some(isDestructive);
  const editable = useBoard((s) => s.board?.editable !== false);
  const autoDone = useRef(false);

  // Auto: applied as it arrives, unless it takes anything away
  useEffect(() => {
    if (!auto || spent || destructive || autoDone.current || state.phase !== 'idle' || !ops.length) return;
    autoDone.current = true;
    void apply();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auto, spent, destructive, ops.length]);

  if (!plan) return <p className="text-caption text-muted-foreground">{t('copilot.nothingToApply')}</p>;

  const shown = all ? ops : ops.slice(0, SHOWN);
  const working = state.phase === 'working' || state.phase === 'undoing';

  return (
    <Card testId="copilot-changes" label={title ?? t('copilot.changesTitle')}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          {!title && <p className="text-body-sm font-medium">{t('copilot.changesTitle')}</p>}
          {plan.summary && <p className="text-caption text-muted-foreground">{plan.summary}</p>}
        </div>
        <span className="shrink-0 rounded-full bg-secondary px-2 py-0.5 text-caption text-muted-foreground">{t('copilot.changesCount', { count: ops.length })}</span>
      </div>

      <ol className="space-y-1" aria-label={t('copilot.changesTitle')}>
        {shown.map((op, i) => {
          const Icon = ICON[op.op] ?? Play;
          const problem = state.problems?.[i];
          const danger = isDestructive(op);
          return (
            <li key={i} className="flex items-start gap-2 text-label" data-testid="copilot-change">
              <Icon className={`mt-0.5 size-3.5 shrink-0 ${danger ? 'text-destructive' : 'text-muted-foreground'}`} aria-hidden />
              <span className={`min-w-0 flex-1 break-words ${problem ? 'text-muted-foreground line-through' : ''}`}>{describeOp(op, t, label, name)}</span>
              {danger && <span className="shrink-0 rounded bg-destructive/10 px-1.5 text-caption text-destructive">{t('copilot.removes')}</span>}
              {problem && (
                <span className="basis-full ps-5 text-caption text-destructive" role="note">
                  {problem}
                </span>
              )}
            </li>
          );
        })}
      </ol>
      {ops.length > SHOWN && (
        <button type="button" onClick={() => setAll((a) => !a)} aria-expanded={all} className="cv-button inline-flex items-center gap-1 text-caption font-medium text-primary hover:underline">
          <ChevronDown className={`size-3.5 transition-transform ${all ? 'rotate-180' : ''}`} />
          {all ? t('copilot.showFewer') : t('copilot.showAllChanges', { count: ops.length })}
        </button>
      )}

      {state.error && (
        <p role="alert" className="text-caption text-destructive">
          {state.error}
        </p>
      )}

      {state.phase === 'confirm' ? (
        <div className="space-y-2 rounded-lg border border-destructive/30 bg-destructive/5 p-2" role="alertdialog" aria-label={t('copilot.confirmTitle')}>
          <p className="flex items-start gap-1.5 text-label">
            <AlertTriangle className="mt-0.5 size-3.5 shrink-0 text-destructive" aria-hidden />
            {t('copilot.confirmDestructive')}
          </p>
          <div className="flex flex-wrap gap-2">
            <CardButton tone="danger" onClick={() => void apply()} autoFocus>
              {t('copilot.applyAnyway')}
            </CardButton>
            <CardButton tone="quiet" onClick={() => set({ phase: 'idle' })}>
              {t('common.cancel')}
            </CardButton>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-2" aria-live="polite">
          {(state.phase === 'idle' || state.phase === 'undone' || state.phase === 'failed') && (
            <CardButton tone="primary" disabled={!editable || (spent && state.phase === 'idle')} onClick={() => (destructive ? set({ phase: 'confirm' }) : void apply())} data-testid="copilot-apply">
              <Check className="size-3.5" aria-hidden />
              {state.phase === 'undone' || state.phase === 'failed' ? t('copilot.applyAgain') : t('copilot.apply')}
            </CardButton>
          )}
          {working && (
            <span className="inline-flex items-center gap-1.5 text-label text-muted-foreground" role="status">
              <Loader2 className="size-3.5 animate-spin" aria-hidden />
              {state.phase === 'working' ? t('copilot.applying') : t('copilot.undoing')}
            </span>
          )}
          {state.phase === 'done' && (
            <>
              <span className="inline-flex items-center gap-1.5 text-label font-medium text-primary" role="status">
                <Check className="size-3.5" aria-hidden />
                {t('copilot.applied')}
              </span>
              {state.undoable && (
                <CardButton onClick={() => void undo()} data-testid="copilot-undo">
                  <Undo2 className="size-3.5" aria-hidden />
                  {t('copilot.undo')}
                </CardButton>
              )}
            </>
          )}
          {state.phase === 'undone' && <span className="text-label text-muted-foreground" role="status">{t('copilot.undone')}</span>}
          {!editable && <span className="text-caption text-muted-foreground">{t('copilot.viewOnlyRefused')}</span>}
        </div>
      )}
    </Card>
  );
};
