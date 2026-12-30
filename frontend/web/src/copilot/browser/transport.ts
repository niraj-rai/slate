import { ASSISTANT } from '../../brand';
import type Anthropic from '@anthropic-ai/sdk';
import type { CopilotTransport, CopilotTurn } from '@slate/ui/src/copilot';
import { BROWSER_MODELS, loadBrowserKey } from './key';
import { BrowserTurnError, runBrowserTurn, type ToolHost } from './turn';
import { linkElements } from '../transport';

/** Where each conversation's words are kept for the model, in this browser only. */
const HISTORY = 'slate:copilot-history';
/** The most earlier turns sent with a question, as on the server (CopilotOptions.HistoryTurns). */
const MOST_TURNS = 12;
/** The most conversations remembered; the oldest go first. */
const MOST_CONVERSATIONS = 30;

type Histories = Record<string, { updatedAt: number; messages: Anthropic.Beta.BetaMessageParam[] }>;

function read(): Histories {
  try {
    return JSON.parse(localStorage.getItem(HISTORY) ?? '{}') as Histories;
  } catch {
    return {};
  }
}

function keep(conversationId: string, messages: Anthropic.Beta.BetaMessageParam[]) {
  const all = read();
  all[conversationId] = { updatedAt: Date.now(), messages: messages.slice(-MOST_TURNS * 2) };
  const newest = Object.entries(all).sort(([, a], [, b]) => b.updatedAt - a.updatedAt).slice(0, MOST_CONVERSATIONS);
  try {
    localStorage.setItem(HISTORY, JSON.stringify(Object.fromEntries(newest)));
  } catch {
    /* full: the conversation goes on without its memory */
  }
}

/**
 * Copilot in the browser, on the person's own Anthropic key (key.ts, in this browser):
 * nothing goes to Canvas's server. The panel keeps the conversations in this browser itself, since
 * this transport lists none; this keeps what the model needs to carry one on.
 *
 * `onKeyNeeded` is called when there's no key, or the key was refused, so the frame can ask for one;
 * `onBoard` says whether an id is an element of the board, so a citation of one links to it; `host`
 * is what the model's tools reach beyond it (the board's elements, the app's catalogue).
 */
export function browserCopilotTransport(onKeyNeeded: () => void, onBoard: (id: string) => boolean = () => false, host: ToolHost = {}): CopilotTransport {
  const turn = async (
    input: Parameters<CopilotTransport['send']>[0],
    signal: AbortSignal,
    onEvent?: Parameters<NonNullable<CopilotTransport['stream']>>[1]['onEvent'],
  ): Promise<CopilotTurn> => {
    const { apiKey, model: saved } = loadBrowserKey();
    // the picker's choice, when it's one of ours
    const model = BROWSER_MODELS.some((m) => m.id === input.model) ? input.model! : saved;
    if (!apiKey) {
      onKeyNeeded();
      throw new BrowserTurnError(`Add your Anthropic API key to use ${ASSISTANT} here.`, 'auth');
    }

    const conversationId = input.conversationId ?? `local_${crypto.randomUUID()}`;
    const history = read()[conversationId]?.messages ?? [];

    try {
      const answered = await runBrowserTurn({
        apiKey,
        model,
        history,
        question: input.text,
        shows: input.context?.extra,
        images: input.images,
        mode: input.mode,
        host,
        signal,
        onEvent,
      });
      keep(conversationId, [...history, ...answered.exchange]);
      return {
        conversationId,
        message: linkElements(
          { id: `local_${crypto.randomUUID()}`, role: 'assistant', text: answered.reply, blocks: answered.blocks, createdAt: new Date().toISOString() },
          onBoard,
        ),
      };
    } catch (e) {
      if (e instanceof BrowserTurnError && e.reason === 'auth') onKeyNeeded();
      throw e;
    }
  };

  return {
    send: (input, { signal }) => turn(input, signal),
    // the same three models for every key; the one saved with the key answers unasked
    listModels: async () => ({ models: BROWSER_MODELS.map((m) => ({ ...m })), default: loadBrowserKey().model }),
    stream: (input, { signal, onEvent }) => turn(input, signal, onEvent),
  };
}
