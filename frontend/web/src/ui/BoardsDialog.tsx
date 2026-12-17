import { useEffect, useMemo, useRef, useState } from 'react';
import { Cloud, CloudOff, CloudUpload, Copy, History, LayoutGrid, List, Pencil, Plus, Search, Share2, Trash2, UserRound, Users } from 'lucide-react';
import { useStore } from '../store/store';
import { createBoard, deleteBoard, duplicateBoard, openBoard, renameBoard } from '../store/boards';
import { storage } from '../storage/storage';
import { ElementView } from '../render/ElementView';
import { CanvasBackground } from '../canvas/CanvasBackground';
import { getCommonBounds } from '../lib/geometry';
import { DEFAULT_CANVAS, findTheme } from '../themes/themes';
import type { BoardMeta, CanvasStyle, XElement } from '../types';
import { Modal } from './Dialogs';
import { useEscape } from './useEscape';
import { t as translate, useI18n, useT } from '../i18n';
import { LoadingRegion, Skeleton } from './Skeleton';
import { useLoading } from './skeleton/useLoading';
import { Permissions, useCan } from '../platform/permissions';
import { chooseWorkspace, createWorkspace, loadWorkspaces, useWorkspaces, type Workspace } from '../platform/workspaces';
import { canKeepOnlyHere, boardsOnlyHere, cloudAvailable, keepOnlyHere, moveAllToCloud, moveToCloud, refreshBoards } from '../store/cloudSync';
import { useSession } from '../platform/session';
import { HistoryDialog } from './HistoryDialog';
import { ShareBoardDialog } from './ShareBoardDialog';
import { useOrganisationSettings } from '../platform/sharing';

/** Boards at or above this count get a search box. */
const SEARCH_FROM = 7;
/** Smallest area (in canvas units) a thumbnail shows, so one small shape doesn't fill the card. */
const MIN_VIEW = { w: 480, h: 300 };

interface Snapshot {
  elements: XElement[];
  canvas: CanvasStyle;
}

/** Thumbnails already read from storage, by board id and save time, so reopening the dialog is instant. */
const snapshots = new Map<string, Snapshot>();
const snapshotKey = (b: BoardMeta) => `${b.id}:${b.updatedAt}`;

// dates follow the interface language rather than the browser's
function timeAgo(t: number, now: number) {
  const lang = useI18n.getState().lang;
  const rtf = new Intl.RelativeTimeFormat(lang, { numeric: 'auto' });
  const s = Math.round((t - now) / 1000);
  const abs = Math.abs(s);
  if (abs < 45) return translate('boards.justNow');
  if (abs < 3600) return rtf.format(Math.round(s / 60), 'minute');
  if (abs < 86400) return rtf.format(Math.round(s / 3600), 'hour');
  if (abs < 86400 * 7) return rtf.format(Math.round(s / 86400), 'day');
  return new Date(t).toLocaleDateString(lang, { day: 'numeric', month: 'short', year: new Date(t).getFullYear() === new Date(now).getFullYear() ? undefined : 'numeric' });
}

/**
 * A scaled, read-only render of a board, fitted to its content on its canvas background.
 * Other boards are read from storage only once the card scrolls into view; the open board renders live.
 */
function BoardThumb({ meta, current }: { meta: BoardMeta; current: boolean }) {
  const t = useT();
  const ref = useRef<HTMLDivElement>(null);
  const key = snapshotKey(meta);
  const [loaded, setLoaded] = useState<{ key: string; snap: Snapshot | null } | null>(null);
  // the key being read from storage (in view, not back yet): keeps the grid `aria-busy`
  const [reading, setReading] = useState<string | null>(null);
  const liveElements = useStore((s) => s.elements);
  const liveCanvas = useStore((s) => s.canvas);
  const customThemes = useStore((s) => s.customThemes);
  const grid = useStore((s) => s.grid);
  const dark = useStore((s) => s.theme === 'dark');

  const cached = snapshots.get(key);
  useEffect(() => {
    if (current || snapshots.has(key)) return;
    const node = ref.current;
    if (!node) return;
    let cancelled = false;
    const io = new IntersectionObserver(
      (entries) => {
        if (!entries.some((e) => e.isIntersecting)) return;
        io.disconnect();
        setReading(key);
        storage.loadBoard(meta.id).then((data) => {
          const snap = data ? { elements: data.elements ?? [], canvas: data.canvas ?? findTheme(data.themeId, customThemes).canvas ?? DEFAULT_CANVAS } : null;
          if (snap) snapshots.set(key, snap);
          if (!cancelled) setLoaded({ key, snap });
        });
      },
      { rootMargin: '200px' },
    );
    io.observe(node);
    return () => {
      cancelled = true;
      io.disconnect();
    };
  }, [current, key, meta.id, customThemes]);

  const snap: Snapshot | null | undefined = current ? { elements: liveElements, canvas: liveCanvas } : (cached ?? (loaded?.key === key ? loaded.snap : undefined));

  useLoading(snap === undefined && reading === key);

  const elements = snap?.elements;
  const view = useMemo(() => {
    if (!elements?.length) return null;
    const b = getCommonBounds(elements);
    if (!b) return null;
    const pad = Math.max(b.maxX - b.minX, b.maxY - b.minY) * 0.06 + 10;
    const w = Math.max(b.maxX - b.minX + pad * 2, MIN_VIEW.w);
    const h = Math.max(b.maxY - b.minY + pad * 2, MIN_VIEW.h);
    const cx = (b.minX + b.maxX) / 2;
    const cy = (b.minY + b.maxY) / 2;
    const ordered = [...elements.filter((e) => e.type === 'frame'), ...elements.filter((e) => e.type !== 'frame')];
    return { box: `${cx - w / 2} ${cy - h / 2} ${w} ${h}`, ordered };
  }, [elements]);

  const canvas = snap?.canvas ?? DEFAULT_CANVAS;
  return (
    <div className="board-thumb" ref={ref}>
      {snap === undefined && <Skeleton />}
      {snap !== undefined && (
        <div className={`board-thumb-scene ${dark ? 'dark' : ''}`}>
          <svg className="board-thumb-bg" width="100%" height="100%" aria-hidden>
            <CanvasBackground canvas={canvas} viewport={{ x: 0, y: 0, zoom: 0.5 }} showPattern={grid} />
          </svg>
          {view && (
            <svg className="board-thumb-content" viewBox={view.box} preserveAspectRatio="xMidYMid meet" aria-hidden>
              {view.ordered.map((el) => (
                <ElementView key={el.id} el={el} canvasBg={canvas.background} />
              ))}
            </svg>
          )}
        </div>
      )}
      {snap === null && <span className="board-thumb-note">{t('boards.previewUnavailable')}</span>}
      {snap && !view && <span className="board-thumb-note">{t('boards.emptyBoard')}</span>}
    </div>
  );
}

export function BoardsDialog() {
  const t = useT();
  const open = useStore((s) => s.boardsOpen);
  const boards = useStore((s) => s.boards);
  const current = useStore((s) => s.boardId);
  const view = useStore((s) => s.boardsView);
  const set = useStore((s) => s.set);
  const [renaming, setRenaming] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [confirming, setConfirming] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [now] = useState(() => Date.now());
  // Canvas cloud: offered while someone is signed in to a deployment that has it
  useSession((x) => x.status);
  const cloud = cloudAvailable();
  // what this person's roles allow on Canvas cloud (everything in a personal account)
  const canCreate = useCan(Permissions.createBoards);
  const canDelete = useCan(Permissions.deleteBoards);
  const canShare = useCan(Permissions.shareBoards);
  // the organisation may not keep boards on Canvas cloud
  const cloudAllowed = useOrganisationSettings((s) => !s.settings || s.settings.allowedLocations.includes('cloud'));
  const [sharing, setSharing] = useState<BoardMeta | null>(null);
  // a cloud board this browser keeps for another account on it isn't this person's to share
  const me = useSession((x) => x.user?.id);
  const [history, setHistory] = useState<BoardMeta | null>(null);
  const [moving, setMoving] = useState(false);
  const toast = useStore((s) => s.toast);
  const onlyHere = boardsOnlyHere(boards);
  const safely = async (work: () => Promise<unknown>) => {
    try {
      await work();
    } catch {
      toast(t('cloud.actionFailed'), 'error');
    }
  };

  const q = query.trim().toLowerCase();
  const list = q ? boards.filter((b) => b.name.toLowerCase().includes(q)) : boards;
  if (!open) return null;

  const close = () => {
    set({ boardsOpen: false });
    setRenaming(null);
    setConfirming(null);
    setQuery('');
  };
  // reopening the board you're on would reset its undo history, so just close
  const go = (id: string) => (id === current ? close() : openBoard(id));
  const startRename = (b: BoardMeta) => {
    setConfirming(null);
    setRenaming(b.id);
    setName(b.name);
  };
  const commitRename = (b: BoardMeta) => {
    if (renaming !== b.id) return;
    const next = name.trim();
    if (next && next !== b.name) renameBoard(b.id, next);
    setRenaming(null);
  };

  const nameField = (b: BoardMeta) =>
    renaming === b.id ? (
      <input
        className="board-rename"
        placeholder={t('boards.namePlaceholder')}
        data-own-escape
        autoFocus
        aria-label={t('boards.nameLabel')}
        value={name}
        onClick={(e) => e.stopPropagation()}
        onChange={(e) => setName(e.target.value)}
        onFocus={(e) => e.target.select()}
        onBlur={() => commitRename(b)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
          if (e.key === 'Escape') setRenaming(null);
        }}
      />
    ) : (
      <strong title={b.name}>{b.name}</strong>
    );

  const meta = (b: BoardMeta) => (
    <small title={t('boards.editedAt', { date: new Date(b.updatedAt).toLocaleString() })}>
      {t('boards.meta', { count: b.elementCount, time: timeAgo(b.updatedAt, now) })}
      {b.server && (
        <span className={`cloud-badge ${b.server.dirty ? 'waiting' : ''}`} data-testid="cloud-badge" title={t(b.cloudOnly ? 'cloud.badgeElsewhere' : b.server.dirty ? 'cloud.badgeWaiting' : 'cloud.badgeSynced')}>
          <Cloud size={12} aria-hidden /> {t(b.cloudOnly ? 'cloud.badgeElsewhereShort' : b.server.dirty ? 'cloud.badgeWaitingShort' : 'cloud.badgeSyncedShort')}
        </span>
      )}
      {b.server?.role && (
        <span className="cloud-badge" data-testid="shared-badge" title={t('sharing.sharedWithYou')}>
          <Users size={12} aria-hidden /> {t(b.server.role === 'Editor' ? 'sharing.badgeEditor' : 'sharing.badgeViewer')}
        </span>
      )}
    </small>
  );

  const confirm = (b: BoardMeta) => (
    <DeleteConfirm
      name={b.name}
      onCancel={() => setConfirming(null)}
      onDelete={() => {
        setConfirming(null);
        deleteBoard(b.id);
      }}
    />
  );

  // a card keeps its actions while asking (the question covers its picture, so the card keeps its
  // size); a list row swaps its actions for the question
  const actions = (b: BoardMeta, overlay = false) =>
    confirming === b.id && !overlay ? (
      confirm(b)
    ) : (
      <div className="board-actions" onClick={(e) => e.stopPropagation()}>
        {cloud && canCreate && cloudAllowed && !b.server && (
          <button className="icon-btn ghost" title={t('cloud.keepOnCloud')} aria-label={t('cloud.keepOnCloudBoard', { name: b.name })} onClick={() => safely(() => moveToCloud(b.id))}>
            <CloudUpload size={14} />
          </button>
        )}
        {cloud && canShare && b.server && !b.server.role && b.server.owner === me && (
          <button className="icon-btn ghost" title={t('sharing.shareAction')} aria-label={t('sharing.shareBoard', { name: b.name })} onClick={() => setSharing(b)}>
            <Share2 size={14} />
          </button>
        )}
        {cloud && b.server && !b.cloudOnly && (
          <>
            <button className="icon-btn ghost" title={t('cloud.history')} aria-label={t('cloud.historyBoard', { name: b.name })} onClick={() => setHistory(b)}>
              <History size={14} />
            </button>
            {canDelete && canKeepOnlyHere(b.server) && (
              <button className="icon-btn ghost" title={t('cloud.keepOnlyHere')} aria-label={t('cloud.keepOnlyHereBoard', { name: b.name })} onClick={() => safely(() => keepOnlyHere(b.id))}>
                <CloudOff size={14} />
              </button>
            )}
          </>
        )}
        {!b.cloudOnly && (!b.server?.role || b.server.role === 'Editor') && (
          <>
            <button className="icon-btn ghost" title={t('common.rename')} aria-label={t('boards.renameBoard', { name: b.name })} onClick={() => startRename(b)}>
              <Pencil size={14} />
            </button>
            <button className="icon-btn ghost" title={t('common.duplicate')} aria-label={t('boards.duplicateBoard', { name: b.name })} onClick={() => duplicateBoard(b.id)}>
              <Copy size={14} />
            </button>
          </>
        )}
        {!b.server?.role && <button
          className={`icon-btn ghost danger ${confirming === b.id ? 'on' : ''}`}
          aria-expanded={overlay ? confirming === b.id : undefined}
          title={t('common.delete')}
          aria-label={t('boards.deleteBoard', { name: b.name })}
          onClick={() => {
            setRenaming(null);
            setConfirming(b.id);
          }}
        >
          <Trash2 size={14} />
        </button>}
      </div>
    );

  return (
    <Modal title={t('boards.title')} onClose={close} wide className="boards">
      <div className="boards-toolbar">
        <button className="pill primary" onClick={() => createBoard()}>
          <Plus size={14} /> {t('boards.blankBoard')}
        </button>
        <button className="pill" onClick={() => set({ boardsOpen: false, templatesOpen: true })}>
          <Plus size={14} /> {t('boards.fromTemplate')}
        </button>
        <div className="spacer" />
        {cloud && <WorkspaceSwitcher />}
        {boards.length >= SEARCH_FROM && (
          <div className="search boards-search">
            <Search size={14} />
            <input placeholder={t('boards.searchPlaceholder')} aria-label={t('boards.searchLabel')} value={query} onChange={(e) => setQuery(e.target.value)} />
          </div>
        )}
        <div className="island style-toggle icons boards-view" role="group" aria-label={t('boards.layout')}>
          <button className={view === 'grid' ? 'active' : ''} aria-pressed={view === 'grid'} title={t('boards.cards')} onClick={() => set({ boardsView: 'grid' })}>
            <LayoutGrid size={15} />
          </button>
          <button className={view === 'list' ? 'active' : ''} aria-pressed={view === 'list'} title={t('boards.list')} onClick={() => set({ boardsView: 'list' })}>
            <List size={15} />
          </button>
        </div>
      </div>

      {cloud && canCreate && onlyHere.length > 0 && (
        <div className="cloud-banner" role="note" data-testid="cloud-banner">
          <CloudUpload size={16} aria-hidden />
          <span>{t('cloud.onlyHere', { count: onlyHere.length })}</span>
          <button
            className="pill small primary"
            disabled={moving}
            onClick={async () => {
              setMoving(true);
              await safely(async () => toast(t('cloud.moved', { count: await moveAllToCloud() }), 'info'));
              setMoving(false);
            }}
          >
            {t(moving ? 'cloud.moving' : 'cloud.moveAll')}
          </button>
        </div>
      )}

      {view === 'grid' ? (
        <LoadingRegion className="board-grid" label={t('loading.boards')}>
          {list.map((b) => (
            <div key={b.id} className={`board-card ${b.id === current ? 'current' : ''}`}>
              <div className="board-card-body">
                <button className="board-card-open" onClick={() => go(b.id)} title={b.id === current ? t('boards.thisBoardIsOpen') : t('boards.openBoard', { name: b.name })} disabled={renaming === b.id}>
                  <BoardThumb meta={b} current={b.id === current} />
                  {b.id === current && <span className="board-current-badge">{t('boards.openNow')}</span>}
                </button>
                <div className="board-card-info">
                  <div className="board-name">
                    {nameField(b)}
                    {meta(b)}
                  </div>
                </div>
                {confirming === b.id && confirm(b)}
              </div>
              {actions(b, true)}
            </div>
          ))}
        </LoadingRegion>
      ) : (
        <div className="board-list">
          {list.map((b) => (
            <div key={b.id} className={`board-row ${b.id === current ? 'current' : ''}`} onClick={() => renaming !== b.id && go(b.id)}>
              <div className="board-name">
                {nameField(b)}
                {meta(b)}
              </div>
              {actions(b)}
            </div>
          ))}
        </div>
      )}
      {!list.length && <p className="hint">{q ? t('boards.noMatch', { query: query.trim() }) : t('boards.noBoards')}</p>}
      <p className="hint">{t(cloud ? 'cloud.storageHint' : 'boards.storageHint')}</p>
      {history && <HistoryDialog boardId={history.id} name={history.name} onClose={() => setHistory(null)} />}
      {sharing && <ShareBoardDialog boardId={sharing.id} name={sharing.name} onClose={() => setSharing(null)} />}
    </Modal>
  );
}

/**
 * Which workspace the list shows, and where boards kept on Canvas cloud go: the person's own
 * ("Personal") or one of the organisation's they may see. Administrators can start another.
 */
function WorkspaceSwitcher() {
  const t = useT();
  const { list, current } = useWorkspaces();
  const toast = useStore((s) => s.toast);
  const permissionsKnown = !!useSession((s) => s.user?.permissions);
  const canManage = useCan('platform.workspaces.manage') && permissionsKnown;
  useEffect(() => {
    if (!list.length) void loadWorkspaces().then(refreshBoards, () => {});
  }, [list.length]);
  const chosen = list.find((w) => w.id === current);
  const nameOf = (w: Workspace) => (w.personal ? t('cloud.personal') : w.name);
  if (!list.length) return null;
  return (
    <label className="workspace-chip" title={chosen?.personal ? t('cloud.personalHint') : t('cloud.sharedHint', { name: chosen?.name ?? '' })}>
      {chosen?.personal ? <UserRound size={13} aria-hidden /> : <Users size={13} aria-hidden />}
      <select
        data-testid="workspace-select"
        aria-label={t('cloud.workspace')}
        value={current ?? ''}
        onChange={async (e) => {
          if (e.target.value === NEW) {
            const name = prompt(t('cloud.newWorkspacePrompt'))?.trim();
            if (!name) return;
            try {
              const created = await createWorkspace(name);
              chooseWorkspace(created.id);
              toast(t('cloud.workspaceCreated', { name }), 'info');
            } catch {
              toast(t('cloud.workspaceFailed'), 'error');
              return;
            }
          } else chooseWorkspace(e.target.value);
          await refreshBoards();
        }}
      >
        {list.map((w) => (
          <option key={w.id} value={w.id}>
            {nameOf(w)}
          </option>
        ))}
        {canManage && <option value={NEW}>{t('cloud.newWorkspace')}</option>}
      </select>
    </label>
  );
}

const NEW = '__new__';

/** Asks before deleting a board. Esc cancels it (not the whole dialog), and focus goes back to the button that asked. */
function DeleteConfirm({ name, onCancel, onDelete }: { name: string; onCancel: () => void; onDelete: () => void }) {
  const t = useT();
  // what had focus when it opened: the delete button, when it was reached from the keyboard
  const [opener] = useState(() => (document.activeElement instanceof HTMLElement ? document.activeElement : null));
  const cancel = () => {
    onCancel();
    requestAnimationFrame(() => opener?.isConnected && opener.focus());
  };
  useEscape(cancel);
  return (
    <div className="board-confirm" onClick={(e) => e.stopPropagation()} role="alertdialog" aria-label={t('boards.deleteBoardQuestion', { name })}>
      <Trash2 className="board-confirm-icon" size={18} aria-hidden />
      <strong className="board-confirm-name">{name}</strong>
      <span>{t('boards.deleteConfirm')}</span>
      <div className="row">
        <button className="pill small" autoFocus onClick={cancel}>
          {t('common.cancel')}
        </button>
        <button className="pill small danger-fill" onClick={onDelete}>
          <Trash2 size={13} /> {t('common.delete')}
        </button>
      </div>
    </div>
  );
}
