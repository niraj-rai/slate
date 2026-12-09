import { create } from 'zustand';
import { useSession } from '../platform/session';
import { useCan } from '../platform/permissions';
import { apiBase, clientConfig } from '../platform/clientConfig';
import { useAiAnswers } from '../platform/aiConnections';
import { MOST_ASKED, type CopilotPanelState, type ToFrame } from '../platform/copilotBridge';

/**
 * Copilot's frame beside the board (ui/CopilotDock.tsx): where its panel is, whether the frame has
 * been wanted yet (it loads on the first open), and the way to it.
 */
export const useCopilotDock = create<{ wanted: boolean; state: CopilotPanelState }>(() => ({ wanted: false, state: 'closed' }));

let frame: Window | null = null;
let ready = false;
let openWhenReady = false;
/** A question asked before the frame was listening, sent once it is. */
let askWhenReady: string | null = null;

/** The dock says which frame is Copilot's (null when it goes); `ready` once it's listening. */
export function attachCopilotFrame(window: Window | null) {
  frame = window;
  ready = false;
}

export const tellCopilot = (message: ToFrame) => frame?.postMessage(message, location.origin);

/** The frame is listening: tells it to open if the person asked before it was. */
export function copilotReady() {
  ready = true;
  if (openWhenReady) {
    openWhenReady = false;
    tellCopilot({ type: 'copilot:open' });
  }
  if (askWhenReady !== null) {
    const text = askWhenReady;
    askWhenReady = null;
    tellCopilot({ type: 'copilot:ask', text });
  }
}

/**
 * Opens Copilot and asks it a question as the person's own turn: the knowledge center's and the
 * Explain panel's "Ask Copilot". The question goes only when they press its button, as one turn.
 */
export function askCopilot(text: string) {
  const question = text.trim().slice(0, MOST_ASKED);
  if (!question) return;
  openCopilot();
  if (ready) tellCopilot({ type: 'copilot:ask', text: question });
  else askWhenReady = question;
}

/** Opens Copilot (or leaves it open): what the welcome screen and help mean by "ask the AI". */
export function openCopilot() {
  if (useCopilotDock.getState().state === 'closed') toggleCopilot();
}

/** Opens Copilot, or closes it when it's open: what the button beside the board does. */
export function toggleCopilot() {
  const { wanted, state } = useCopilotDock.getState();
  if (state !== 'closed') return void tellCopilot({ type: 'copilot:close' });
  if (!wanted) useCopilotDock.setState({ wanted: true });
  if (ready) tellCopilot({ type: 'copilot:open' });
  else openWhenReady = true;
}

/**
 * Which Copilot is offered here, if any:
 * - `server`: signed in, the person's role has Copilot, and something answers: the deployment's model,
 *   or an AI provider set in the app (their own key, a workspace's or the organisation's);
 * - `browser`: not signed in, the Local edition, or nothing on the server to answer. Copilot runs in
 *   this browser on the person's own Anthropic key;
 * - null: signed in where Copilot answers, but their role doesn't have it. That's the organisation's
 *   decision, so it isn't offered on their own key either.
 */
export type CopilotMode = 'server' | 'browser';

export function useCopilotMode(): CopilotMode | null {
  const signedIn = useSession((s) => s.status === 'signed-in');
  const allowed = useCan('platform.copilot.use');
  // read once the app has asked the server (before the editor mounts)
  const connected = useAiAnswers((s) => s.answers === true);
  const answers = (clientConfig().copilot.enabled || (clientConfig().copilot.connections && connected)) && apiBase() !== null;
  if (signedIn && answers) return allowed ? 'server' : null;
  return 'browser';
}

/** Whether Copilot is offered here at all. */
export const useCopilotAvailable = (): boolean => useCopilotMode() !== null;
