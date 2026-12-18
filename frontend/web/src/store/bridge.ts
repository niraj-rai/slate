import { useStore } from './store';
import { createBoard, flushSave, openBoard } from './boards';
import { storage } from '../storage/storage';
import { BRIDGE_SOURCE, bridgeBoards, bridgeFile, parseLoad, replyOrigin, useBridge, type BridgeLoad, type BridgeOutgoing } from '../lib/bridge';
import { buildXDrawFile, exportSvg } from '../lib/export';
import { elementsOf } from '../lib/codeBoard';
import { zoomToFit } from '../lib/viewport';
import { t } from '../i18n';

/** The page that sent the board, and which local board holds it. */
interface Session {
  id: string;
  boardId: string;
  to: MessageEventSource;
  origin: string;
}

let session: Session | null = null;
let loading = false;
let timer: ReturnType<typeof setTimeout> | undefined;
/** How long after the last edit the board goes back to the page. */
const SETTLE_MS = 600;

const send = (to: MessageEventSource, origin: string, msg: BridgeOutgoing) => (to as Window).postMessage(msg, { targetOrigin: replyOrigin(origin) });

async function load(msg: BridgeLoad, to: MessageEventSource, origin: string) {
  loading = true;
  try {
    const file = msg.board;
    const name = msg.name ?? file?.name ?? t('canvas.untitledBoard');
    const elements = await elementsOf({ elements: file?.elements, code: file?.code ?? msg.code, themeId: file?.themeId });
    const code = file?.code ?? msg.code ?? '';
    const look = { themeId: file?.themeId, canvas: file?.canvas, presentation: file?.presentation };
    const known = bridgeBoards.get(msg.id);
    const exists = known && (await storage.listBoards()).some((b) => b.id === known);
    if (exists) {
      await openBoard(known);
      // the page's copy is the one that counts: whatever was here is replaced
      useStore.setState({
        boardName: name,
        elements,
        code,
        ...(look.themeId ? { themeId: look.themeId } : {}),
        ...(look.canvas ? { canvas: look.canvas } : {}),
        ...(look.presentation ? { presentation: look.presentation } : {}),
        selectedIds: [],
        past: [],
        future: [],
        viewOnly: false,
      });
    } else {
      await createBoard(name, elements, code, look);
      bridgeBoards.set(msg.id, useStore.getState().boardId!);
    }
    session = { id: msg.id, boardId: useStore.getState().boardId!, to, origin };
    zoomToFit();
    useBridge.setState({ status: 'active', app: msg.app });
    send(to, origin, { source: BRIDGE_SOURCE, type: 'loaded', id: msg.id });
  } finally {
    loading = false;
  }
}

async function sendBoard(type: 'change' | 'done') {
  const s = useStore.getState();
  if (!session || s.boardId !== session.boardId) return;
  const board = bridgeFile(buildXDrawFile(s.boardName, s.elements, s.code));
  const svg = s.elements.length ? (await exportSvg(s.elements, { background: true, dark: false }).catch(() => ({ svg: '' }))).svg : '';
  send(session.to, session.origin, { source: BRIDGE_SOURCE, type, id: session.id, board, svg });
}

/** The person is finished: the board goes back one last time, and the page may close the frame. */
export async function finishBridge() {
  clearTimeout(timer);
  await flushSave();
  await sendBoard('done');
  useBridge.setState({ status: 'done' });
}

let started = false;
/** Listens for the page's board and tells the page it may send it. Once, in a bridge (lib/bridge.ts). */
export function startBridge() {
  if (started) return;
  started = true;
  useBridge.setState({ status: 'waiting' });
  window.addEventListener('message', (ev) => {
    // only the page around this frame may drive it
    if (ev.source !== window.parent) return;
    const msg = parseLoad(ev.data);
    if (msg && ev.source) void load(msg, ev.source, ev.origin);
  });
  useStore.subscribe((s, prev) => {
    if (loading || !session || s.boardId !== session.boardId) return;
    if (s.elements === prev.elements && s.code === prev.code && s.boardName === prev.boardName) return;
    if (useBridge.getState().status === 'done') useBridge.setState({ status: 'active' });
    clearTimeout(timer);
    timer = setTimeout(() => void sendBoard('change'), SETTLE_MS);
  });
  window.parent.postMessage({ source: BRIDGE_SOURCE, type: 'ready' } satisfies BridgeOutgoing, '*');
}
