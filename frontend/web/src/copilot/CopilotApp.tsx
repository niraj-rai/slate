import { useCallback, useEffect, useRef } from 'react';
import { create } from 'zustand';
import { CopilotPanel, CopilotProvider, useCopilot, type CopilotContext, type CopilotDraft } from '@slate/ui/src/copilot';
import { LocaleProvider } from '@slate/ui/src/i18n';
import { UI_MESSAGES } from '@slate/ui/src/i18n/messages';
import { KeyRound } from 'lucide-react';
import { useLanguage, useT } from '../i18n';
import { ELEMENT_LINK, MOST_ASKED, received, type CopilotBoardContext, type FromFrame, type ToFrame } from '../platform/copilotBridge';
import { applyTheme } from '../account/theme';
import { canvasCopilotTransport } from './transport';
import { browserCopilotTransport } from './browser/transport';
import { KeySetup } from './KeySetup';
import { loadBrowserKey } from './browser/key';
import { canvasCopilotRegistry } from './registry';
import { BRAND } from '../brand';

/** The languages the platform's panel is written in; anything else reads it in English. */
const PANEL_LANGUAGES = ['en', 'de', 'fr', 'es'];

const post = (message: FromFrame) => window.parent.postMessage(message, location.origin);

/** A diagram Copilot is still writing, in Auto, drawn on the board as a ghost; null when its reply has ended. */
const onDraft = (draft: CopilotDraft | null) => {
  if (draft === null) return post({ type: 'copilot:draft', code: null, replace: false });
  if (draft.renderer !== 'canvas.diagram-preview' || typeof draft.data.code !== 'string') return;
  post({ type: 'copilot:draft', code: draft.data.code, replace: draft.data.mode === 'replace' });
};

/** What the board shows, as it last said. */
let board: CopilotBoardContext | null = null;

// the token, from the board: the frame never refreshes the session itself
const waiting = new Map<number, (token: string | null) => void>();
let asked = 0;
const token = (force = false) =>
  new Promise<string | null>((resolve) => {
    const id = ++asked;
    waiting.set(id, resolve);
    post({ type: 'copilot:token', id, force });
  });
/**
 * Which Copilot this is: on the server, as the signed-in person, or in this browser on their own
 * Anthropic key (someone not signed in, the Local edition, a deployment with no model). The board
 * says which in the frame's address.
 */
const inBrowser = new URLSearchParams(location.search).get('mode') === 'browser';

/** Whether the frame is asking for the person's key. */
const useKeySetup = create<{ open: boolean }>(() => ({ open: inBrowser && !loadBrowserKey().apiKey }));

// a citation of an element on the board is linked, so a click selects it
const onBoard = (id: string) => !!board?.description.includes(`[${id}]`);
const transport = inBrowser
  ? browserCopilotTransport(() => useKeySetup.setState({ open: true }), onBoard)
  : canvasCopilotTransport(token, onBoard, () => board?.workspaceId);
// a diagram to insert, sticky notes to add: drawn here, put on the board only when the person presses the button
const registry = canvasCopilotRegistry();

/**
 * Copilot, in its frame over the board (src/platform/copilotBridge.ts). The platform's panel and
 * provider, talking to the Canvas API with the board's sign-in, told what the board shows with every
 * turn; a citation of an element selects it on the board.
 */
export function CopilotApp() {
  const language = useLanguage();
  const locale = PANEL_LANGUAGES.find((l) => language === l || language.startsWith(`${l}-`)) ?? 'en';
  const askingForKey = useKeySetup((s) => s.open);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      const message = received<ToFrame>(event);
      if (!message) return;
      if (message.type === 'copilot:board') board = message.board;
      else if (message.type === 'copilot:theme') applyTheme(message.dark);
      else if (message.type === 'copilot:token') {
        waiting.get(message.id)?.(message.token);
        waiting.delete(message.id);
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, []);

  const context = useCallback((): CopilotContext => {
    const b = board;
    if (!b) return { path: '/', module: 'canvas' };
    return {
      path: '/',
      module: 'canvas',
      screen: `A board in ${BRAND.name}: shapes, sticky notes, text, frames, the connections between them, and diagram code.`,
      record: { type: 'board', id: b.cloudId ?? b.boardId, label: b.name },
      extra: {
        board: b.name,
        kept: b.cloudId ? `on the cloud, as board ${b.cloudId}` : 'in this browser only',
        selected: b.selection,
        shows: b.description,
      },
    };
  }, []);

  const navigate = useCallback((path: string) => {
    const element = ELEMENT_LINK.exec(path);
    if (element) post({ type: 'copilot:select', ids: [decodeURIComponent(element[1])] });
  }, []);

  return (
    <LocaleProvider sources={[UI_MESSAGES]} locales={PANEL_LANGUAGES} locale={locale}>
      <CopilotProvider transport={transport} assistantName="Copilot" context={context} navigate={navigate} registry={registry} acceptImages modes onDraft={onDraft} composerExtra={inBrowser ? <KeyButton /> : undefined}>
        <Bridge />
        <CopilotPanel />
        {askingForKey && <KeySetup onDone={() => useKeySetup.setState({ open: false })} />}
      </CopilotProvider>
    </LocaleProvider>
  );
}

/** In this browser: the way to change or remove the key Copilot answers on, beside the model picker. */
function KeyButton() {
  const t = useT();
  return (
    <button
      type="button"
      onClick={() => useKeySetup.setState({ open: true })}
      className="flex h-7 items-center gap-1 rounded-md px-1.5 text-caption text-muted-foreground hover:bg-secondary hover:text-foreground"
      data-testid="copilot-key-button"
    >
      <KeyRound className="size-3.5" /> {t('copilot.keyButton')}
    </button>
  );
}

/** Tells the board where the panel is, opens or closes it when the board says, and asks what it hands over. */
function Bridge() {
  const { panelState, open, close, send } = useCopilot();
  // the latest, without listening again (and saying "ready" again) each time it changes
  const sendRef = useRef(send);
  useEffect(() => {
    sendRef.current = send;
  }, [send]);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      const message = received<ToFrame>(event);
      if (message?.type === 'copilot:open') open();
      else if (message?.type === 'copilot:close') close();
      else if (message?.type === 'copilot:ask' && typeof message.text === 'string' && message.text.trim()) {
        open();
        void sendRef.current(message.text.trim().slice(0, MOST_ASKED));
      }
    };
    window.addEventListener('message', onMessage);
    // listening now, so the board can open it
    post({ type: 'copilot:ready' });
    return () => window.removeEventListener('message', onMessage);
  }, [open, close]);

  useEffect(() => post({ type: 'copilot:state', state: panelState }), [panelState]);

  return null;
}
