import { useMemo } from 'react';
import { ArrowUpRight, Check, Lightbulb, Loader2, Undo2, Wand2 } from 'lucide-react';
import { useCopilot, type CopilotBlockRenderer } from '@slate/ui/src/copilot';
import { useT } from '../../i18n';
import { useBoard } from '../board';
import { checkNextSteps, type NextStep } from './data';
import { hash, usePlan } from './plan';
import { Card, CardButton } from './ui';

/**
 * What to do next, after a reply: each step either something to ask (sent as the person's next
 * turn, as if they'd typed it) or something to do on the board (done as one undo step, with Undo).
 */
export const NextSteps: CopilotBlockRenderer<unknown> = ({ data, messageId, title }) => {
  const t = useT();
  const checked = useMemo(() => checkNextSteps(data), [data]);
  if (!checked) return null;
  return (
    <Card testId="copilot-next-steps" label={title ?? t('copilot.nextSteps')}>
      <p className="flex items-center gap-1.5 text-caption font-medium uppercase tracking-wider text-muted-foreground">
        <Lightbulb className="size-3.5" aria-hidden /> {title ?? t('copilot.nextSteps')}
      </p>
      <ul className="space-y-1.5">
        {checked.steps.map((step, i) => (
          <Step key={i} step={step} cardKey={`${messageId ?? 'reply'}:next:${i}:${hash(JSON.stringify(step))}`} />
        ))}
      </ul>
    </Card>
  );
};

function Step({ step, cardKey }: { step: NextStep; cardKey: string }) {
  const t = useT();
  const { send, thinking } = useCopilot();
  const { state, apply, undo } = usePlan(cardKey, step.ops ?? []);
  const editable = useBoard((s) => s.board?.editable !== false);

  if (!step.ops?.length) {
    return (
      <li>
        <button
          type="button"
          disabled={thinking}
          onClick={() => void send(step.prompt ?? step.label)}
          className="cv-button flex w-full items-center gap-2 rounded-lg border border-border bg-background px-3 py-2 text-start text-label transition-colors hover:bg-secondary disabled:opacity-60"
          data-testid="copilot-next-ask"
        >
          <span className="min-w-0 flex-1">{step.label}</span>
          <ArrowUpRight className="size-3.5 shrink-0 text-muted-foreground rtl:-scale-x-100" aria-hidden />
        </button>
      </li>
    );
  }

  return (
    <li className="flex flex-wrap items-center gap-2 rounded-lg border border-border bg-background px-3 py-2" data-testid="copilot-next-do">
      <Wand2 className="size-3.5 shrink-0 text-primary" aria-hidden />
      <span className="min-w-0 flex-1 text-label">{step.label}</span>
      {state.phase === 'done' ? (
        state.undoable ? (
          <CardButton onClick={() => void undo()}>
            <Undo2 className="size-3.5" aria-hidden /> {t('copilot.undo')}
          </CardButton>
        ) : (
          <Check className="size-4 text-primary" aria-label={t('copilot.applied')} />
        )
      ) : (
        <CardButton tone="primary" disabled={!editable || state.phase === 'working'} onClick={() => void apply()}>
          {state.phase === 'working' ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : null}
          {t('copilot.doIt')}
        </CardButton>
      )}
      {state.error && (
        <p role="alert" className="basis-full text-caption text-destructive">
          {state.error}
        </p>
      )}
    </li>
  );
}
