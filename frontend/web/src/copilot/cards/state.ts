import { create } from 'zustand';

/**
 * Where a card keeps what it did, so a reply drawn again (another conversation opened and this
 * one reopened, the panel expanded) still shows "applied" and can still take it back.
 */

export type CardPhase = 'idle' | 'confirm' | 'working' | 'done' | 'undoing' | 'undone' | 'failed';

export interface CardState {
  phase: CardPhase;
  /** The board's id for what it ran, to take it back by. */
  runId?: string;
  undoable?: boolean;
  /** Per operation: why it didn't run, when it didn't. */
  problems?: (string | null)[];
  error?: string;
}

const useCards = create<Record<string, CardState>>(() => ({}));

/** A card's state, by the reply it is in and its own key within it. */
export function useCardState(key: string): [CardState, (next: Partial<CardState>) => void] {
  const state = useCards((s) => s[key]) ?? { phase: 'idle' };
  const set = (next: Partial<CardState>) => useCards.setState((s) => ({ [key]: { ...(s[key] ?? { phase: 'idle' }), ...next } }));
  return [state, set];
}

