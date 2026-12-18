import { Check, Link2 } from 'lucide-react';
import { useT } from '../i18n';
import { useBridge } from '../lib/bridge';
import { finishBridge } from '../store/bridge';

/**
 * Shown while the editor edits another app's board (lib/bridge.ts): that the changes go back to it
 * as they're made, and a Done button that sends the board one last time.
 */
export function BridgeBanner() {
  const t = useT();
  const { status, app } = useBridge();
  if (status === 'off') return null;
  const text =
    status === 'waiting'
      ? t('embed.bridgeWaiting')
      : status === 'done'
        ? t('embed.bridgeSaved', { app: app || t('embed.bridgeOtherApp') })
        : t('embed.bridgeEditing', { app: app || t('embed.bridgeOtherApp') });
  return (
    <div className="update-banner island link-banner" role="status" data-testid="bridge-banner">
      <Link2 size={16} aria-hidden />
      <span>{text}</span>
      {status !== 'waiting' && (
        <button className="pill small primary" onClick={() => void finishBridge()} data-testid="bridge-done">
          <Check size={14} aria-hidden /> {t('embed.bridgeDone')}
        </button>
      )}
    </div>
  );
}
