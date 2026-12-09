import { useState } from 'react';
import { Cloud, CloudUpload, FileJson, LogOut, RefreshCw } from 'lucide-react';
import { Modal } from './Dialogs';
import { useStore } from '../store/store';
import { availableCloudProviders } from '../cloud/providers';
import { openBoardFromCloud, saveBoardToCloud } from '../cloud/boardSync';
import { useCloudVersion } from '../cloud/useCloud';
import { CloudAuthError, type CloudFile, type CloudProvider } from '../cloud/types';
import { useI18n, useT } from '../i18n';
import { LoadingRegion, Skeleton, SkeletonLine } from './Skeleton';

/** Placeholder rows while a provider lists its files: an icon, a name and a date, like the real ones. */
const SKELETON_ROWS = ['62%', '48%', '70%', '55%'];

const fmtDate = (t?: number) => (t ? new Date(t).toLocaleString(useI18n.getState().lang, { dateStyle: 'medium', timeStyle: 'short' }) : '');
const fmtSize = (n?: number) => (n == null ? '' : n > 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

function ProviderRow({ provider, mode, onDone }: { provider: CloudProvider; mode: 'save' | 'open'; onDone: () => void }) {
  const t = useT();
  useCloudVersion();
  const toast = useStore((s) => s.toast);
  const boardId = useStore((s) => s.boardId);
  const link = useStore((s) => s.boards.find((b) => b.id === boardId)?.cloud);
  const [busy, setBusy] = useState<string | null>(null);
  const [files, setFiles] = useState<CloudFile[] | null>(null);
  const signedIn = provider.isSignedIn();
  const account = provider.account();
  const linkedHere = link?.provider === provider.id ? link : undefined;

  const run = async (label: string, fn: () => Promise<void>) => {
    setBusy(label);
    try {
      await fn();
    } catch (e) {
      toast(e instanceof Error ? e.message : t('cloud.requestFailed', { provider: provider.label }), 'error');
      if (e instanceof CloudAuthError) setFiles(null);
    } finally {
      setBusy(null);
    }
  };

  const loadFiles = () => run('list', async () => setFiles(await provider.list()));
  const signIn = () =>
    run('signin', async () => {
      await provider.signIn();
      if (mode === 'open') setFiles(await provider.list());
    });
  const save = (asCopy: boolean) =>
    run(asCopy ? 'copy' : 'save', async () => {
      const f = await saveBoardToCloud(provider, asCopy);
      toast(t('cloud.savedTo', { provider: provider.label, name: f.name }));
      onDone();
    });
  const open = (f: CloudFile) =>
    run(`open:${f.id}`, async () => {
      await openBoardFromCloud(provider, f);
      toast(t('cloud.openedFrom', { name: f.name, provider: provider.label }));
      onDone();
    });

  return (
    <div className={`cloud-row ${provider.configured ? '' : 'disabled'}`}>
      <div className="cloud-row-head">
        <Cloud size={18} />
        <div className="cloud-row-text">
          <strong>{provider.label}</strong>
          <small>
            {!provider.configured
              ? t('cloud.notSetUp', { envVar: provider.envVar })
              : signedIn
                ? account
                  ? t('cloud.signedInAs', { account, location: provider.location })
                  : t('cloud.signedIn', { location: provider.location })
                : provider.location}
          </small>
          {mode === 'save' && linkedHere && <small>{t('cloud.linkedTo', { name: linkedHere.fileName })}</small>}
        </div>
        <div className="cloud-row-actions">
          {provider.configured && !signedIn && (
            <button className="pill primary" disabled={!!busy} onClick={signIn}>
              {busy === 'signin' ? t('cloud.signingIn') : t('cloud.signIn')}
            </button>
          )}
          {signedIn && mode === 'save' && (
            <>
              <button className="pill primary" disabled={!!busy} onClick={() => save(false)}>
                <CloudUpload size={14} /> {busy === 'save' ? t('cloud.saving') : linkedHere ? t('cloud.update') : t('common.save')}
              </button>
              {linkedHere && (
                <button className="pill" disabled={!!busy} onClick={() => save(true)} title={t('cloud.saveCopyTitle')}>
                  {busy === 'copy' ? t('cloud.saving') : t('cloud.saveCopy')}
                </button>
              )}
            </>
          )}
          {signedIn && mode === 'open' && (
            <button className="pill" disabled={!!busy} onClick={loadFiles} title={t('cloud.refreshTitle')}>
              <RefreshCw size={14} /> {files ? t('cloud.refresh') : t('cloud.showFiles')}
            </button>
          )}
          {signedIn && (
            <button className="icon-btn ghost" disabled={!!busy} title={t('cloud.signOutOf', { provider: provider.label })} onClick={() => run('signout', () => provider.signOut().then(() => setFiles(null)))}>
              <LogOut size={15} />
            </button>
          )}
        </div>
      </div>
      {mode === 'open' && signedIn && (files || busy === 'list') && (
        // a refresh keeps the current list on screen (busy, not replaced) until the new one arrives
        <LoadingRegion className="cloud-files" busy={busy === 'list'} label={t('loading.cloudFiles', { provider: provider.label })}>
          {!files &&
            SKELETON_ROWS.map((w, i) => (
              <div key={i} className="cloud-file skeleton-row" aria-hidden="true">
                <Skeleton width={15} height={15} radius={3} />
                <SkeletonLine width={w} />
                <SkeletonLine width="22%" />
              </div>
            ))}
          {files && !files.length && <p className="hint">{t('cloud.noFiles', { provider: provider.label })}</p>}
          {files?.map((f) => (
            <button key={f.id} className="cloud-file" disabled={!!busy} onClick={() => open(f)}>
              <FileJson size={15} />
              <span>{f.name}</span>
              <small>{busy === `open:${f.id}` ? t('cloud.opening') : [fmtDate(f.modifiedAt), fmtSize(f.size)].filter(Boolean).join(' · ')}</small>
            </button>
          ))}
        </LoadingRegion>
      )}
    </div>
  );
}

export function CloudDialog() {
  const t = useT();
  const mode = useStore((s) => s.cloudOpen);
  const set = useStore((s) => s.set);
  if (!mode) return null;
  const close = () => set({ cloudOpen: null });
  return (
    <Modal title={mode === 'save' ? t('cloud.saveTitle') : t('cloud.openTitle')} onClose={close} className="cloud">
      <div className="row">
        <button className={`pill ${mode === 'save' ? 'active' : ''}`} onClick={() => set({ cloudOpen: 'save' })}>
          {t('cloud.saveTo')}
        </button>
        <button className={`pill ${mode === 'open' ? 'active' : ''}`} onClick={() => set({ cloudOpen: 'open' })}>
          {t('cloud.openFrom')}
        </button>
      </div>
      <div className="cloud-rows">
        {availableCloudProviders().map((p) => (
          <ProviderRow key={p.id} provider={p} mode={mode} onDone={close} />
        ))}
      </div>
      <p className="hint">
        {t('cloud.privacyHint')}
      </p>
    </Modal>
  );
}
