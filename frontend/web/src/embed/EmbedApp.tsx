import { useEffect, useRef, useState } from 'react';
import { ExternalLink, Maximize, Minus, Plus } from 'lucide-react';
import { Canvas } from '../canvas/Canvas';
import { DEFAULT_PRESENTATION, useStore } from '../store/store';
import { Toasts } from '../ui/Dialogs';
import { TooltipLayer } from '../ui/Tooltip';
import { useAppPalette } from '../themes/useAppPalette';
import { applyAppPalette } from '../themes/appThemes';
import { DEFAULT_CANVAS, findTheme } from '../themes/themes';
import { decodeShareHash } from '../lib/share';
import { embedRequest, fitView, openUrl, type EmbedRequest } from '../lib/embed';
import { getCommonBounds } from '../lib/geometry';
import { elementsOf } from '../lib/codeBoard';
import { exportSvg } from '../lib/export';
import { BRIDGE_SOURCE } from '../lib/bridge';
import { linkContent, linkInAddress, openLink } from '../platform/sharing';
import { loadClientConfig } from '../platform/clientConfig';
import { useT } from '../i18n';
import { BRAND } from '../brand';
import { BrandMark } from '../brand/Mark';
import type { XDrawFile } from '../types';

type Loaded = Pick<XDrawFile, 'name' | 'elements' | 'code' | 'themeId' | 'canvas' | 'presentation'>;

/** The board an embed shows: from the address (a snapshot) or from the server (a view link). */
async function loadBoard(req: EmbedRequest): Promise<Loaded | null> {
  if (req.source === 'snapshot') {
    const file = await decodeShareHash(location.hash);
    // a snapshot may hold only diagram code (a note app's code block): drawn here
    return file && { ...file, elements: await elementsOf(file) };
  }
  if (req.source === 'live') {
    const link = linkInAddress();
    if (!link) return null;
    await loadClientConfig();
    const linked = await openLink(link.token, link.organisation);
    const content = await linkContent(link.token, link.organisation);
    return { name: linked.board.name, elements: content.elements ?? [], code: content.code ?? '', themeId: content.themeId, canvas: content.canvas, presentation: content.presentation };
  }
  return null;
}

function show(board: Loaded) {
  // straight to the store's own setState: the view-only guard would drop the board's content
  useStore.setState({
    viewOnly: true,
    boardId: null,
    boardName: board.name || '',
    elements: board.elements,
    code: board.code ?? '',
    themeId: board.themeId ?? 'default',
    canvas: board.canvas ?? findTheme(board.themeId, []).canvas ?? DEFAULT_CANVAS,
    presentation: board.presentation ?? DEFAULT_PRESENTATION,
    selectedIds: [],
    editingId: null,
    tool: 'hand',
    grid: false,
    minimap: false,
  });
}

/**
 * A snapshot embed asked for `&notify=1` hands the page around it a picture of the board, which
 * the page already has in the address anyway: a note app's plugin keeps it to show the board
 * offline (plugins/obsidian). Never for a live embed, whose board the page doesn't hold.
 */
async function notifyPicture(board: Loaded) {
  if (window.parent === window || new URLSearchParams(location.search).get('notify') !== '1' || !board.elements.length) return;
  const { svg } = await exportSvg(board.elements, { background: true, dark: false });
  window.parent.postMessage({ source: BRIDGE_SOURCE, type: 'rendered', svg }, '*');
}

/** Set while the viewer itself fits the board, so that isn't taken for someone panning. */
let fitting = false;
const fit = () => {
  const s = useStore.getState();
  fitting = true;
  s.setViewport(fitView(getCommonBounds(s.elements), window.innerWidth, window.innerHeight));
  fitting = false;
};

/**
 * The read-only viewer an `<iframe>` shows (lib/embed.ts): the board, fitted to the frame, with
 * zoom controls and a link that opens it in the app. Nothing is saved in this browser.
 */
export function EmbedApp() {
  const t = useT();
  const [req] = useState(() => embedRequest() ?? { source: 'none' as const, theme: null });
  const [state, setState] = useState<'loading' | 'ready' | 'missing'>('loading');
  const name = useStore((s) => s.boardName);
  const set = useStore((s) => s.set);
  // until someone pans or zooms, the board keeps fitting the frame as it's resized
  const moved = useRef(false);

  // the page's theme: what the embed asks for, otherwise the system's
  useEffect(() => {
    const media = window.matchMedia?.('(prefers-color-scheme: dark)');
    const apply = () => set({ theme: req.theme ?? (media?.matches ? 'dark' : 'light') });
    apply();
    media?.addEventListener?.('change', apply);
    return () => media?.removeEventListener?.('change', apply);
  }, [req.theme, set]);
  const theme = useStore((s) => s.theme);
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.documentElement.dataset.embed = '';
  }, [theme]);
  const palette = useAppPalette();
  useEffect(() => applyAppPalette(palette), [palette]);

  useEffect(() => {
    let alive = true;
    const load = () =>
      loadBoard(req)
        .catch(() => null)
        .then((board) => {
          if (!alive) return;
          if (!board) return setState((was) => (was === 'ready' ? was : 'missing'));
          show(board);
          if (!moved.current) fit();
          setState('ready');
          if (req.source === 'snapshot') void notifyPicture(board);
        });
    void load();
    // a live embed shows the board as it is now: look again when the page comes back into view
    const again = () => req.source === 'live' && document.visibilityState === 'visible' && void load();
    document.addEventListener('visibilitychange', again);
    return () => {
      alive = false;
      document.removeEventListener('visibilitychange', again);
    };
  }, [req]);

  useEffect(() => {
    if (state !== 'ready') return;
    const onResize = () => !moved.current && fit();
    window.addEventListener('resize', onResize);
    const unsub = useStore.subscribe((s, prev) => {
      if (!fitting && s.viewport !== prev.viewport) moved.current = true;
    });
    return () => {
      window.removeEventListener('resize', onResize);
      unsub();
    };
  }, [state]);

  const open = openUrl(location.href);
  const zoom = (k: number) => useStore.getState().zoomAt(k);

  return (
    <div className="app embed" data-testid="embed">
      <main id="canvas" aria-label={name ? t('embed.boardLabel', { name }) : t('a11y.board')}>
        {state === 'ready' && <Canvas />}
        {state === 'loading' && (
          <div className="loading">
            <BrandMark size={40} />
          </div>
        )}
        {state === 'missing' && (
          <div className="embed-missing" role="alert">
            <BrandMark size={40} />
            <p>{t(req.source === 'live' ? 'embed.unavailable' : 'embed.nothing')}</p>
          </div>
        )}
      </main>
      <div className="embed-bar island" role="toolbar" aria-label={t('embed.controls')}>
        <BrandMark size={18} />
        <span className="embed-name" title={name}>
          {name || BRAND.name}
        </span>
        {state === 'ready' && (
          <>
            <button className="icon-btn ghost" aria-label={t('embed.zoomOut')} title={t('embed.zoomOut')} onClick={() => zoom(1 / 1.2)}>
              <Minus size={16} />
            </button>
            <button className="icon-btn ghost" aria-label={t('embed.fit')} title={t('embed.fit')} onClick={() => ((moved.current = false), fit())}>
              <Maximize size={16} />
            </button>
            <button className="icon-btn ghost" aria-label={t('embed.zoomIn')} title={t('embed.zoomIn')} onClick={() => zoom(1.2)}>
              <Plus size={16} />
            </button>
          </>
        )}
        {req.source !== 'none' && (
          <a className="pill small embed-open" href={open} aria-label={t('embed.open')} target="_blank" rel="noopener noreferrer" data-testid="embed-open">
            <ExternalLink size={14} aria-hidden /> <span>{t('embed.open')}</span>
          </a>
        )}
      </div>
      <TooltipLayer />
      <Toasts />
    </div>
  );
}
