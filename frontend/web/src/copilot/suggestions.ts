import type { CopilotSuggestion } from '@slate/ui/src/copilot';
import type { TKey } from '../i18n';
import type { CopilotBoardContext } from '../platform/copilotBridge';

type T = (key: TKey) => string;

/**
 * What to offer to ask when a conversation starts, for the board in front of the person: an empty
 * board gets ways to start, a selection gets things to do with it, a board with things on it gets
 * ways to understand and improve it. Each is sent as their turn, exactly as if they'd typed it.
 */
export function boardSuggestions(board: CopilotBoardContext | null, t: T): CopilotSuggestion[] {
  const s = (id: string, key: TKey): CopilotSuggestion => ({ id, label: t(key) });
  if (!board) return [];
  const empty = board.description.startsWith('(the board is empty)');
  const editable = board.editable !== false;
  if (empty)
    return editable
      ? [s('template', 'copilot.sg.template'), s('architecture', 'copilot.sg.architecture'), s('flow', 'copilot.sg.flow'), s('brainstorm', 'copilot.sg.brainstorm')]
      : [];
  if (board.selection.length)
    return [
      s('explain', 'copilot.sg.explainSelection'),
      ...(editable ? [s('restyle', 'copilot.sg.restyleSelection'), s('connect', 'copilot.sg.connectSelection')] : []),
      s('next', 'copilot.sg.next'),
    ];
  return [s('shows', 'copilot.sg.whatShows'), ...(editable ? [s('tidy', 'copilot.sg.tidy'), s('next', 'copilot.sg.next'), s('slides', 'copilot.sg.slides')] : [])];
}
