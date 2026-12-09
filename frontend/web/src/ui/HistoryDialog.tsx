import { useEffect, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { useT } from '../i18n';
import { Permissions, useCan } from '../platform/permissions';
import { listRevisions, restoreRevision, type CloudRevision } from '../platform/cloudBoards';
import { adoptServerVersion, linkOf, syncBoard } from '../store/cloudSync';
import { openBoard } from '../store/boards';
import { useStore } from '../store/store';
import { Modal } from './Dialogs';

/**
 * A cloud board's history: its saved versions, newest first, and bringing one back. Restoring
 * makes a new version (nothing is lost), and this browser's copy becomes it.
 */
export function HistoryDialog({ boardId, name, onClose }: { boardId: string; name: string; onClose: () => void }) {
  const t = useT();
  const toast = useStore((s) => s.toast);
  const [revisions, setRevisions] = useState<CloudRevision[] | null>(null);
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState<number | null>(null);
  // restoring saves a new version: it needs the right to edit the board
  const canEdit = useCan(Permissions.editBoards);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      // anything still waiting goes first, so the list ends with what's on screen
      await syncBoard(boardId);
      const link = linkOf(boardId);
      if (!link) throw new Error('not a cloud board');
      const list = await listRevisions(link.id);
      if (!cancelled) setRevisions(list);
    })().catch(() => !cancelled && setError(true));
    return () => {
      cancelled = true;
    };
  }, [boardId]);

  const restore = async (n: number) => {
    const link = linkOf(boardId);
    if (!link) return;
    setBusy(n);
    try {
      const outcome = await restoreRevision(link.id, n, link.version);
      if (!outcome.saved) {
        // changed elsewhere since: bring this copy up to date, then try again from the new version
        await adoptServerVersion(boardId);
        const retry = await restoreRevision(link.id, n, linkOf(boardId)!.version);
        if (!retry.saved) throw new Error('conflict');
      }
      await adoptServerVersion(boardId);
      if (useStore.getState().boardId === boardId) await openBoard(boardId);
      toast(t('cloud.restored', { number: n }), 'info');
      onClose();
    } catch {
      toast(t('cloud.restoreFailed'), 'error');
      setBusy(null);
    }
  };

  const kind = (r: CloudRevision) => t(r.kind === 'Checkpoint' ? 'cloud.kindCheckpoint' : r.kind === 'Restore' ? 'cloud.kindRestore' : 'cloud.kindAutosave');

  return (
    <Modal title={t('cloud.historyTitle', { name })} onClose={onClose} className="history-dialog">
      {error && <p className="hint">{t('cloud.historyFailed')}</p>}
      {!error && !revisions && <p className="hint">{t('cloud.historyLoading')}</p>}
      {revisions && (
        <ol className="history-list" data-testid="history-list">
          {revisions.map((r, i) => (
            <li key={r.number} className="history-row">
              <div>
                <strong>{t('cloud.version', { number: r.number })}</strong>
                <small>
                  {kind(r)} · {new Date(r.updatedAt).toLocaleString()}
                </small>
              </div>
              {i === 0 ? (
                <span className="hint">{t('cloud.current')}</span>
              ) : !canEdit ? null : (
                <button className="pill small" disabled={busy !== null} onClick={() => restore(r.number)} aria-label={t('cloud.restoreVersion', { number: r.number })}>
                  <RotateCcw size={13} /> {t('cloud.restore')}
                </button>
              )}
            </li>
          ))}
        </ol>
      )}
    </Modal>
  );
}
