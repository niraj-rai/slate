import { readCopilotStream, type CopilotConversation, type CopilotConversationSummary, type CopilotMessage, type CopilotModelList, type CopilotTransport, type CopilotTurn } from '@slate/ui/src/copilot';
import { apiBase } from '../platform/clientConfig';

/** The person's access token, from the board (see currentToken): `force` after the server refused one. */
export type TokenSource = (force?: boolean) => Promise<string | null>;

const BASE = '/platform/copilot';

/**
 * Copilot over the Canvas API: turns (streamed as they are written), and the person's conversations,
 * which the server keeps. Every request carries the token the board hands over; a refusal asks for a
 * fresh one once.
 */
/** The header naming the board's workspace, so a turn answers on that workspace's AI provider (AiConnections on the server). */
export const WORKSPACE_HEADER = 'X-Canvas-Workspace';

export function canvasCopilotTransport(token: TokenSource, onBoard: (id: string) => boolean = () => false, workspace: () => string | null | undefined = () => null): CopilotTransport {
  const linked = (turn: CopilotTurn): CopilotTurn => ({ ...turn, message: linkElements(turn.message, onBoard) });

  const call = async (path: string, init: RequestInit = {}): Promise<Response> => {
    const send = async (force: boolean) => {
      const bearer = await token(force);
      const ws = workspace();
      return fetch(`${apiBase() ?? ''}${BASE}${path}`, {
        ...init,
        headers: {
          'Content-Type': 'application/json',
          ...(init.headers as Record<string, string>),
          ...(bearer ? { Authorization: `Bearer ${bearer}` } : {}),
          ...(ws ? { [WORKSPACE_HEADER]: ws } : {}),
        },
      });
    };
    let res = await send(false);
    if (res.status === 401) res = await send(true);
    if (!res.ok) throw new Error(await problem(res));
    return res;
  };

  return {
    send: async (input, { signal }) => linked((await (await call('/turns', { method: 'POST', body: JSON.stringify(input), signal })).json()) as CopilotTurn),

    stream: async (input, { signal, onEvent }) =>
      linked(await readCopilotStream(await call('/turns', { method: 'POST', body: JSON.stringify(input), signal, headers: { Accept: 'text/event-stream' } }), onEvent)),

    // the models the person may choose, of the provider answering for them on this board's workspace
    listModels: async () => (await (await call('/models')).json()) as CopilotModelList,

    listConversations: async () => (await (await call('/conversations')).json()) as CopilotConversationSummary[],

    loadConversation: async (id) => {
      const conversation = (await (await call(`/conversations/${encodeURIComponent(id)}`)).json()) as CopilotConversation;
      return { ...conversation, messages: conversation.messages.map((m) => linkElements(m, onBoard)) };
    },

    deleteConversation: async (id) => void (await call(`/conversations/${encodeURIComponent(id)}`, { method: 'DELETE' })),

    renameConversation: async (id, title) =>
      void (await call(`/conversations/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify({ title }) })),
  };
}

/** What a refusal says, for the panel to show: the server's detail when it gave one. */
async function problem(res: Response): Promise<string> {
  try {
    const body = await res.json();
    return body.detail ?? body.title ?? body.reason ?? res.statusText;
  } catch {
    return res.statusText || `The server answered ${res.status}.`;
  }
}

/**
 * A citation of an element on the board in front of the person, linked so a click selects it
 * (`/board/elements/<id>`, which the frame turns into a selection). Copilot is asked to write the
 * link itself, and models leave it out; the element's id is what matters, so it's added here for
 * any citation whose id is on the board. Other citations are left as they came.
 */
export function linkElements(message: CopilotMessage, onBoard: (id: string) => boolean): CopilotMessage {
  if (!message.blocks?.some((b) => b.kind === 'citations')) return message;
  return {
    ...message,
    blocks: message.blocks.map((block) =>
      block.kind === 'citations'
        ? { ...block, citations: block.citations.map((c) => (c.url || !onBoard(c.id) ? c : { ...c, url: `/board/elements/${encodeURIComponent(c.id)}` })) }
        : block,
    ),
  };
}
