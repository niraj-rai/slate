import { useEffect, useState } from 'react';
import { CloudUpload, Copy, Download, Image as ImageIcon, Link2, Share2 } from 'lucide-react';
import { LiveShareSection } from './Live';
import { EmbedSection } from './EmbedSection';
import { Modal } from './Dialogs';
import { useStore } from '../store/store';
import { encodeShareLink, MAX_LINK_CHARS } from '../lib/share';
import { saveXDraw } from '../lib/export';
import type { XDrawFile } from '../types';
import { useT } from '../i18n';
import { LoadingRegion, SkeletonLine } from './Skeleton';

function currentFile(withImages: boolean): XDrawFile {
  const s = useStore.getState();
  return {
    type: 'slate',
    version: 1,
    name: s.boardName,
    elements: withImages ? s.elements : s.elements.filter((e) => e.type !== 'image'),
    code: s.code,
    themeId: s.themeId,
    canvas: s.canvas,
    presentation: s.presentation,
    author: s.profile?.name || undefined,
  };
}

const kb = (n: number) => (n > 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

export function ShareDialog() {
  const t = useT();
  const open = useStore((s) => s.shareOpen);
  const set = useStore((s) => s.set);
  const elements = useStore((s) => s.elements);
  const toast = useStore((s) => s.toast);
  const [withImages, setWithImages] = useState(true);
  // the last link built, and what it was built from
  const [built, setBuilt] = useState<{ elements: typeof elements; withImages: boolean; link: string } | null>(null);
  const busy = !built || built.elements !== elements || built.withImages !== withImages;
  // nothing to show yet, or the board has changed since: a skeleton rather than another board's link
  const blank = !built || built.elements !== elements;
  const link = built?.link ?? '';
  const hasImages = elements.some((e) => e.type === 'image');

  useEffect(() => {
    if (!open) return;
    let alive = true;
    encodeShareLink(currentFile(withImages))
      .catch(() => '')
      .then((l) => alive && setBuilt({ elements, withImages, link: l }));
    return () => {
      alive = false;
    };
  }, [open, withImages, elements]);

  if (!open) return null;
  const close = () => set({ shareOpen: false });
  const tooLong = link.length > MAX_LINK_CHARS;
  const s = useStore.getState();

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      toast(t('share.linkCopied'));
    } catch {
      toast(t('share.copyFailed'), 'error');
    }
  };

  return (
    <Modal title={t('share.title')} onClose={close} wide>
      <LiveShareSection />

      <section className="share-section">
        <div className="share-head">
          <Link2 size={18} />
          <div>
            <strong>{t('share.linkHeading')}</strong>
            <p className="hint" style={{ margin: 0 }}>
              {t('share.linkHint', { name: s.boardName })}
            </p>
          </div>
        </div>
        <div className="share-link">
          {/* switching images on or off keeps the last link on screen until the new one is ready */}
          <LoadingRegion as="span" className="share-link-field" busy={busy} label={t('loading.shareLink')}>
            <input readOnly aria-label={t('a11y.shareLink')} value={blank ? '' : tooLong ? t('share.tooLarge') : link} onFocus={(e) => e.target.select()} />
            {blank && <SkeletonLine />}
          </LoadingRegion>
          <button className="pill primary" disabled={busy || tooLong || !elements.length} onClick={copy}>
            <Copy size={14} /> {t('share.copyLink')}
          </button>
          {'share' in navigator && (
            <button
              className="pill"
              disabled={busy || tooLong || !elements.length}
              onClick={() => navigator.share({ title: s.boardName, text: t('share.shareText', { name: s.boardName }), url: link }).catch(() => {})}
            >
              <Share2 size={14} /> {t('share.shareButton')}
            </button>
          )}
        </div>
        <div className="row wrap">
          <span className="hint" style={{ margin: 0 }}>
            {t(elements.length ? 'share.linkSize' : 'share.linkSizeEmpty', { size: blank ? '…' : kb(link.length) })}
          </span>
          {hasImages && (
            <label className="check">
              <input type="checkbox" checked={withImages} onChange={(e) => setWithImages(e.target.checked)} /> {t('share.includeImages')}
            </label>
          )}
        </div>
      </section>

      <EmbedSection />

      <section className="share-section">
        <div className="share-options">
          <button
            className="share-option"
            onClick={() => {
              saveXDraw(s.boardName, s.elements, s.code);
              close();
            }}
          >
            <Download size={18} />
            <strong>{t('share.downloadFile')}</strong>
            <small>{t('share.downloadHint')}</small>
          </button>
          <button className="share-option" onClick={() => set({ shareOpen: false, cloudOpen: 'save' })}>
            <CloudUpload size={18} />
            <strong>{t('share.saveToCloud')}</strong>
            <small>{t('share.saveToCloudHint')}</small>
          </button>
          <button className="share-option" onClick={() => set({ shareOpen: false, exportOpen: true })}>
            <ImageIcon size={18} />
            <strong>{t('share.exportImage')}</strong>
            <small>{t('share.exportImageHint')}</small>
          </button>
        </div>
      </section>
    </Modal>
  );
}
