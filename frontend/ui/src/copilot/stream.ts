import { COPILOT_SEND_FAILED } from './errors';
import type { CopilotStreamEvent, CopilotTurn } from './types';

/**
 * Reads a streamed turn from the platform's server, for a transport's `stream`.
 *
 * `/platform/copilot/turns`, asked with `Accept: text/event-stream`, answers
 * with server-sent events: `tool` ({name}) as each thing is looked up, `text`
 * ({text}) as the reply is written, then `message` — the same body the
 * unstreamed route answers with — or `error` ({detail}). Each `tool` and
 * `text` goes to `onEvent`; the turn resolves with the `message`.
 *
 * Read from the response body rather than through `EventSource`, which can
 * only GET, and so cannot send the turn.
 *
 * @example
 * stream: async (input, { signal, onEvent }) => {
 *     const res = await fetch('/platform/copilot/turns', {
 *         method: 'POST', signal, body: JSON.stringify(input),
 *         headers: { 'Content-Type': 'application/json', Accept: 'text/event-stream' },
 *     });
 *     if (!res.ok) throw new Error(await res.text());
 *     return readCopilotStream(res, onEvent);
 * }
 */
export async function readCopilotStream(
    response: Response,
    onEvent: (event: CopilotStreamEvent) => void,
): Promise<CopilotTurn> {
    // A server that answered whole — an older one, or a proxy that dropped the
    // Accept header — is still an answer.
    if (!response.headers.get('content-type')?.includes('text/event-stream')) {
        return (await response.json()) as CopilotTurn;
    }

    if (!response.body) throw new Error(COPILOT_SEND_FAILED);

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffered = '';
    let turn: CopilotTurn | undefined;

    const dispatch = (raw: string) => {
        let name = 'message';
        const data: string[] = [];

        for (const line of raw.split('\n')) {
            if (line.startsWith('event:')) name = line.slice(6).trim();
            else if (line.startsWith('data:')) data.push(line.slice(5).replace(/^ /, ''));
        }

        if (data.length === 0) return;
        const body = JSON.parse(data.join('\n')) as Record<string, unknown>;

        switch (name) {
            case 'text':
                onEvent({ kind: 'text', text: String(body.text ?? '') });
                break;
            case 'tool':
                onEvent({ kind: 'tool', name: String(body.name ?? '') });
                break;
            case 'draft':
                if (typeof body.renderer === 'string' && body.data && typeof body.data === 'object')
                    onEvent({
                        kind: 'draft',
                        renderer: body.renderer,
                        data: body.data as Record<string, unknown>,
                    });
                break;
            case 'message':
                turn = body as unknown as CopilotTurn;
                break;
            case 'error':
                throw new Error(typeof body.detail === 'string' && body.detail ? body.detail : COPILOT_SEND_FAILED);
        }
    };

    for (;;) {
        const { done, value } = await reader.read();
        buffered += decoder.decode(value, { stream: !done }).replace(/\r\n?/g, '\n');

        // An event ends at a blank line; anything after the last one is still arriving.
        let end: number;
        while ((end = buffered.indexOf('\n\n')) >= 0) {
            dispatch(buffered.slice(0, end));
            buffered = buffered.slice(end + 2);
        }

        if (done) break;
    }

    if (buffered.trim()) dispatch(buffered);

    // Ended without a reply: the connection closed under it.
    if (!turn) throw new Error(COPILOT_SEND_FAILED);
    return turn;
}
