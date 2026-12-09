import { useState } from 'react';
import { RefreshCw, X } from 'lucide-react';
import { applyUpdate, usePwa } from '../pwa';
import { useT } from '../i18n';

/** Shown when a new version has downloaded in the background. Boards are saved, so reloading is safe. */
export function UpdateBanner() {
  const t = useT();
  const ready = usePwa((s) => s.updateReady);
  const [hidden, setHidden] = useState(false);
  if (!ready || hidden) return null;
  return (
    <div className="update-banner island" role="status">
      <RefreshCw size={15} />
      <span>{t('app.updateReady')}</span>
      <button className="pill small accent-pill" onClick={applyUpdate}>
        {t('app.reload')}
      </button>
      <button className="icon-btn ghost" onClick={() => setHidden(true)} title={t('app.later')} aria-label={t('app.later')}>
        <X size={15} />
      </button>
    </div>
  );
}
