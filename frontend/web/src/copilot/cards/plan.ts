import { useEffect, useState } from 'react';
import { useT } from '../../i18n';
import { elementLabel, runOnBoard, undoOnBoard, useBoard } from '../board';
import { catalogItems } from '../catalog';
import type { CopilotOp } from '../tools/ops';
import { useCardState } from './state';

/** A short fingerprint of a plan, so two cards in one reply keep their own state. */
export const hash = (s: string) => {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (Math.imul(31, h) + s.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
};

/** Names of templates, shapes and the person's boards, for a card's lines; filled in once the catalogue loads. */
export function useNames(): (kind: string, id: string) => string | null {
  const [names, setNames] = useState<Map<string, string>>(new Map());
  const boards = useBoard((s) => s.board?.boards);
  useEffect(() => {
    let gone = false;
    catalogItems()
      .then((items) => !gone && setNames(new Map(items.map((i) => [`${i.kind}:${i.id}`, i.name]))))
      .catch(() => {});
    return () => {
      gone = true;
    };
  }, []);
  return (kind, id) => (kind === 'board' ? boards?.find((b) => b.id === id)?.name ?? null : names.get(`${kind}:${id}`) ?? (kind === 'icon' ? id.split(':').pop()!.replace(/[-_]/g, ' ') : null));
}

/** A label for an element a plan names: the board's, or the text an earlier operation gives what it makes. */
export function labelsFor(ops: CopilotOp[]): (id: string) => string | null {
  const made = new Map<string, string>();
  for (const op of ops) if ((op.op === 'add' || op.op === 'connect') && op.ref) made.set(op.ref, op.op === 'add' ? op.text ?? '' : op.label ?? '');
  return (id) => made.get(id) || elementLabel(id);
}

/**
 * Runs a plan from a card on the board, once, and takes it back. The card's state is kept by its
 * key, so it survives the reply being drawn again.
 */
export function usePlan(key: string, ops: CopilotOp[], onApplied?: () => void) {
  const t = useT();
  const [state, set] = useCardState(key);

  const apply = async () => {
    set({ phase: 'working', error: undefined });
    try {
      const { id, ran } = await runOnBoard(ops);
      const problems = ran.outcomes.map((o) => (o.ok ? null : o.problem ?? t('copilot.opFailed')));
      const none = problems.length > 0 && problems.every(Boolean);
      set({ phase: none ? 'failed' : 'done', runId: id, undoable: ran.undoable, problems, error: none ? t('copilot.planFailed') : undefined });
      onApplied?.();
    } catch (e) {
      set({ phase: 'failed', error: e instanceof Error ? e.message : t('copilot.opFailed') });
    }
  };

  const undo = async () => {
    if (!state.runId) return;
    set({ phase: 'undoing' });
    const ok = await undoOnBoard(state.runId).catch(() => false);
    set(ok ? { phase: 'undone', undoable: false, problems: undefined } : { phase: 'done', undoable: false, error: t('copilot.cantUndo') });
  };

  return { state, set, apply, undo };
}

