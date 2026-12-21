import { useEffect, useRef } from 'react';
import { useStore } from '../store/store';
import { linkOf } from '../store/cloudSync';
import { currentToken } from '../platform/session';
import { attachCopilotFrame, copilotReady, tellCopilot as tell, useCopilotDock, useCopilotMode } from '../store/copilotDock';
import { getCommonBounds } from '../lib/geometry';
import { fitBounds } from '../lib/viewport';
import { useT } from '../i18n';
import {
  describeForCopilot,
  MOST_PLACED,
  received,
  type CopilotBoardContext,
  type CopilotElementDetail,
  type CopilotPanelState,
  type CopilotRan,
  type CopilotStickiesTheme,
  type FromFrame,
} from '../platform/copilotBridge';
import { runPlan, undoPlan, type PlanOutcome } from '../ai/ops';
import { checkOps } from '../copilot/tools/ops';
import { exportPngBlob } from '../lib/export';
import { placeDiagram, placeIdeas } from '../ai/place';
import { clearCopilotDraft, showCopilotDraft } from '../ai/draft';
import { t as translate } from '../i18n';
import { handDrawnCode } from '../dsl/toCode';
import { activeTheme } from '../themes/apply';

/** What the board in front of the person shows, for Copilot. */
function boardContext(): CopilotBoardContext | null {
  const s = useStore.getState();
  if (!s.boardId) return null;
  return {
    boardId: s.boardId,
    cloudId: linkOf(s.boardId)?.id ?? null,
    workspaceId: linkOf(s.boardId)?.workspace ?? null,
    name: s.boardName,
    selection: s.selectedIds,
    description: describeForCopilot(s.elements, s.code, s.selectedIds, handDrawnCode(s.elements, activeTheme())),
    boards: [...s.boards].sort((a, b) => b.updatedAt - a.updatedAt).slice(0, MOST_BOARDS).map((b) => ({ id: b.id, name: b.name })),
    editable: !s.viewOnly,
  };
}

/** The most of the person's other boards Copilot is told about. */
const MOST_BOARDS = 40;

/** Plans the person applied, by the frame's id for them, so a card can take its plan back. */
const applied = new Map<string, NonNullable<PlanOutcome['undo']>>();

/** Runs a plan the person applied in a reply's card, as one undo step. */
async function runCopilotPlan(raw: unknown): Promise<CopilotRan & { undo: PlanOutcome['undo'] }> {
  // checked again here: the frame is ours, but what it hands over came from a model
  const { ops } = checkOps(raw);
  if (!ops.length) return { outcomes: [], undoable: false, undo: null };
  const outcome = await runPlan(ops);
  const failed = outcome.outcomes.filter((o) => !o.ok).length;
  const s = useStore.getState();
  // said only when the board's content changed, or something couldn't be done: zooming needs no word
  if (failed === ops.length) s.toast(translate('copilot.planFailed'), 'error');
  else if (failed) s.toast(translate('copilot.planPartly', { count: failed }), 'info');
  else if (outcome.undo) s.toast(translate('copilot.planApplied'), 'info');
  return { outcomes: outcome.outcomes, undoable: !!outcome.undo, undo: outcome.undo };
}

/** Elements as Copilot's tools read them (CopilotElementDetail). */
function elementDetails(ids: unknown): CopilotElementDetail[] {
  const s = useStore.getState();
  const wanted = Array.isArray(ids) && ids.length ? new Set(ids.filter((id): id is string => typeof id === 'string').slice(0, 200)) : null;
  return s.elements
    .filter((e) => (wanted ? wanted.has(e.id) : true) && e.type !== 'freedraw')
    .slice(0, 300)
    .map((e) => ({
      id: e.id,
      type: e.type,
      text: (e.type === 'frame' ? e.name ?? '' : e.text).slice(0, 200),
      x: Math.round(e.x),
      y: Math.round(e.y),
      width: Math.round(e.width),
      height: Math.round(e.height),
      stroke: e.strokeColor,
      fill: e.backgroundColor,
      ...(e.startBinding ? { from: e.startBinding.elementId } : {}),
      ...(e.endBinding ? { to: e.endBinding.elementId } : {}),
      ...(e.groupIds.length ? { group: e.groupIds[e.groupIds.length - 1] } : {}),
      ...(e.locked ? { locked: true } : {}),
    }));
}

/** A picture of the selection (or the whole board), as a PNG, base64 without its prefix; null when there's nothing. */
async function snapshot(): Promise<{ mediaType: string; data: string } | null> {
  const s = useStore.getState();
  const chosen = s.elements.filter((e) => s.selectedIds.includes(e.id));
  const els = chosen.length ? chosen : s.elements;
  if (!els.length) return null;
  const blob = await exportPngBlob(els, { background: true, dark: s.theme === 'dark', scale: 1 });
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return { mediaType: 'image/png', data: btoa(binary) };
}

/** Selects what a reply cited, and brings it into view without zooming in past where the person is. */
function selectCited(ids: string[]) {
  const s = useStore.getState();
  const found = s.elements.filter((e) => ids.includes(e.id));
  if (!found.length) return;
  s.select(found.map((e) => e.id));
  const bounds = getCommonBounds(found);
  if (bounds) s.setViewport(fitBounds(bounds, window.innerWidth, window.innerHeight, 160, s.viewport.zoom));
}

/**
 * Puts a reply's diagram on the board, when the person pressed its button, through placeDiagram,
 * so undo and live sessions behave as they do for any other change. Refused on a view-only board.
 */
async function placeCopilotDiagram(code: string, replace: boolean) {
  const s = useStore.getState();
  if (s.viewOnly) return s.toast(translate('copilot.viewOnlyRefused'), 'info');
  if (!code.trim() || code.length > MOST_PLACED.code) return;
  const result = await placeDiagram(code, replace);
  // the real thing is there now: the ghost of it goes
  clearCopilotDraft();
  s.toast(result.errors.length ? translate('copilot.placedWithProblems') : translate(replace ? 'copilot.diagramReplaced' : 'copilot.diagramInserted'), 'info');
}

/** Adds a reply's ideas as sticky notes, a column per theme. */
function placeCopilotStickies(topic: string, themes: CopilotStickiesTheme[]) {
  const s = useStore.getState();
  if (s.viewOnly) return s.toast(translate('copilot.viewOnlyRefused'), 'info');
  const clip = (text: unknown) => String(text ?? '').slice(0, MOST_PLACED.text);
  const kept = (Array.isArray(themes) ? themes : []).slice(0, MOST_PLACED.themes).map((th) => ({
    name: clip(th?.name),
    ideas: (Array.isArray(th?.ideas) ? th.ideas : []).slice(0, MOST_PLACED.ideas).map(clip).filter(Boolean),
  }));
  if (!kept.some((th) => th.ideas.length)) return;
  placeIdeas(clip(topic), kept);
  s.toast(translate('copilot.stickiesAdded'), 'info');
}

/**
 * How the frame sits over the board for each of the panel's shapes. Sized outright: a frame is a
 * replaced element, so `top: 0; bottom: 0` alone leaves it at its own 150 px rather than stretching it.
 */
const PLACE: Record<CopilotPanelState, React.CSSProperties> = {
  closed: { visibility: 'hidden', pointerEvents: 'none', top: 0, right: 0, width: 0, height: 0 },
  // the panel's own sizes, in pixels: the editor's root font size isn't the panel's 16 px
  // clear of the notch and the home indicator (the --safe-* insets in index.css): a frame can't see them itself
  docked: { top: 'var(--safe-top)', right: 'var(--safe-right)', width: 'min(380px, calc(100vw - var(--safe-left) - var(--safe-right)))', height: 'calc(100dvh - var(--safe-top) - var(--safe-bottom))' },
  floating: {
    right: 'max(24px, var(--edge-right))',
    bottom: 'max(24px, var(--edge-bottom))',
    width: 'min(400px, calc(100vw - var(--edge-left) - var(--edge-right)))',
    height: 'min(620px, calc(100dvh - 160px - var(--safe-top) - var(--safe-bottom)))',
    borderRadius: 16,
    boxShadow: '0 18px 50px rgb(0 0 0 / 0.25)',
  },
  expanded: { top: 'var(--safe-top)', left: 'var(--safe-left)', width: 'calc(100vw - var(--safe-left) - var(--safe-right))', height: 'calc(100dvh - var(--safe-top) - var(--safe-bottom))' },
};

/**
 * Copilot beside the board: the platform's panel in a frame of its own (copilot.html), since its
 * design system would restyle the editor (see copilotBridge.ts). Mounted on the first open; told what
 * the board shows as it changes; asks this page for the access token rather than refreshing the
 * session itself.
 */
export function CopilotDock() {
  const t = useT();
  const mode = useCopilotMode();
  const available = mode !== null;
  const wanted = useCopilotDock((s) => s.wanted);
  const state = useCopilotDock((s) => s.state);
  const ref = useRef<HTMLIFrameElement>(null);

  useEffect(() => {
    if (!wanted || !available) return;
    const frame = ref.current;
    attachCopilotFrame(frame?.contentWindow ?? null);
    let timer: ReturnType<typeof setTimeout> | undefined;
    const sendBoard = () => tell({ type: 'copilot:board', board: boardContext() });

    const onMessage = async (event: MessageEvent) => {
      if (event.source !== frame?.contentWindow) return;
      const message = received<FromFrame>(event);
      if (!message) return;
      switch (message.type) {
        case 'copilot:ready':
          tell({ type: 'copilot:theme', dark: useStore.getState().theme === 'dark' });
          sendBoard();
          copilotReady();
          break;
        case 'copilot:state':
          useCopilotDock.setState({ state: message.state });
          break;
        case 'copilot:select':
          selectCited(message.ids);
          break;
        case 'copilot:token':
          tell({ type: 'copilot:token', id: message.id, token: await currentToken(message.force) });
          break;
        case 'copilot:diagram':
          await placeCopilotDiagram(String(message.code ?? ''), !!message.replace);
          break;
        case 'copilot:draft':
          if (message.code === null) showCopilotDraft(null);
          else if (!useStore.getState().viewOnly && typeof message.code === 'string' && message.code.length <= MOST_PLACED.code)
            showCopilotDraft(message.code, !!message.replace);
          break;
        case 'copilot:stickies':
          placeCopilotStickies(message.topic, message.themes);
          break;
        case 'copilot:run': {
          if (typeof message.id !== 'string') break;
          const { undo, ...ran } = await runCopilotPlan(message.ops);
          if (undo) applied.set(message.id, undo);
          tell({ type: 'copilot:ran', id: message.id, ran });
          break;
        }
        case 'copilot:undo': {
          const undo = typeof message.id === 'string' ? applied.get(message.id) : undefined;
          const ok = !!undo && undoPlan(undo);
          if (ok) applied.delete(message.id);
          useStore.getState().toast(translate(ok ? 'copilot.planUndone' : 'copilot.cantUndo'), 'info');
          tell({ type: 'copilot:undone', id: message.id, ok });
          break;
        }
        case 'copilot:query':
          if (typeof message.id !== 'string') break;
          tell({
            type: 'copilot:answer',
            id: message.id,
            answer: message.what === 'snapshot' ? await snapshot().catch(() => null) : elementDetails(message.ids),
          });
          break;
      }
    };
    window.addEventListener('message', onMessage);

    // the board as it changes, a moment after it settles; the theme when it changes
    const unsubscribe = useStore.subscribe((s, prev) => {
      if (s.elements !== prev.elements || s.selectedIds !== prev.selectedIds || s.code !== prev.code || s.boardId !== prev.boardId || s.boardName !== prev.boardName || s.boards !== prev.boards || s.viewOnly !== prev.viewOnly) {
        clearTimeout(timer);
        timer = setTimeout(sendBoard, 300);
      }
      if (s.themeMode !== prev.themeMode || s.appThemeId !== prev.appThemeId || s.appAccent !== prev.appAccent || s.theme !== prev.theme)
        setTimeout(() => tell({ type: 'copilot:theme', dark: useStore.getState().theme === 'dark' }), 50);
    });

    return () => {
      window.removeEventListener('message', onMessage);
      unsubscribe();
      clearTimeout(timer);
      attachCopilotFrame(null);
    };
  }, [wanted, available, mode]);

  // signed out, or no longer allowed: the frame goes, conversation and all
  useEffect(() => {
    if (!available) useCopilotDock.setState({ wanted: false, state: 'closed' });
  }, [available]);

  if (!wanted || !available) return null;

  return (
    <iframe
      ref={ref}
      // the mode in the address: a new one (signing in or out) loads the other Copilot
      src={`${import.meta.env.BASE_URL}copilot.html?mode=${mode}`}
      title={t('copilot.frameTitle')}
      data-testid="copilot-frame"
      className={`copilot-frame copilot-${state}`}
      style={{ position: 'fixed', zIndex: 60, border: 0, background: 'transparent', colorScheme: 'normal', ...PLACE[state] }}
    />
  );
}
