import { useEffect, useMemo, useState } from 'react';
import { Code2, Copy, Download } from 'lucide-react';
import { useStore } from '../store/store';
import { useT, type TKey } from '../i18n';
import { encodeShareLink, MAX_LINK_CHARS } from '../lib/share';
import { buildXDrawFile, download, exportSvg, safeName } from '../lib/export';
import { getCommonBounds } from '../lib/geometry';
import { embedElements, embedUrl, htmlDocument, htmlSnippet, iframeSnippet, mermaidSnippet, obsidianSnippet, suggestedHeight, type EmbedTheme } from '../lib/embed';
import { Permissions, useCan } from '../platform/permissions';
import { clientConfig } from '../platform/clientConfig';
import type { XElement } from '../types';
import { LoadingRegion } from './Skeleton';

export type EmbedFormat = 'iframe' | 'link' | 'html' | 'mermaid' | 'obsidian';

const FORMATS: { id: EmbedFormat; label: TKey; where: TKey }[] = [
  { id: 'iframe', label: 'embed.formatIframe', where: 'embed.whereIframe' },
  { id: 'link', label: 'embed.formatLink', where: 'embed.whereLink' },
  { id: 'html', label: 'embed.formatHtml', where: 'embed.whereHtml' },
  { id: 'mermaid', label: 'embed.formatMermaid', where: 'embed.whereMermaid' },
  { id: 'obsidian', label: 'embed.formatObsidian', where: 'embed.whereObsidian' },
];

/** An embed snapshot: the board's file without images, which would make the address far too long. */
function fileOf(els: XElement[]) {
  const s = useStore.getState();
  return buildXDrawFile(s.boardName, els.filter((e) => e.type !== 'image'), s.code);
}

/** What was last built, and from what: a board changed since isn't shown. */
interface Built {
  els: XElement[];
  kind: 'link' | 'svg';
  link: string;
  svg: string;
}

/**
 * The Share dialog's Embed section (lib/embed.ts): the board, or what's selected, as an `<iframe>`,
 * an embed link, a self-contained HTML image or the Mermaid code, ready to paste into another page.
 */
export function EmbedSection() {
  const t = useT();
  const elements = useStore((s) => s.elements);
  const selectedIds = useStore((s) => s.selectedIds);
  const code = useStore((s) => s.code);
  const name = useStore((s) => s.boardName);
  const toast = useStore((s) => s.toast);
  // a live embed needs a cloud board's view link: only where this deployment has accounts
  const cloudSharing = useCan(Permissions.shareBoards) && clientConfig().signIn.enabled;
  const [format, setFormat] = useState<EmbedFormat>('iframe');
  const [onlySelection, setOnlySelection] = useState(false);
  const [theme, setTheme] = useState<EmbedTheme | ''>('');
  const [built, setBuilt] = useState<Built | null>(null);

  const scoped = onlySelection && selectedIds.length > 0;
  const els = useMemo(() => (scoped ? embedElements(elements, selectedIds) : elements), [scoped, elements, selectedIds]);
  const mermaid = useMemo(() => mermaidSnippet(elements, code, scoped ? els : undefined), [elements, code, scoped, els]);
  const formats = FORMATS.filter((f) => f.id !== 'mermaid' || mermaid);
  const current = format === 'mermaid' && !mermaid ? 'iframe' : format;
  // a code block or Mermaid is written straight from the board; the rest are built first
  const immediate = current === 'mermaid' || current === 'obsidian';
  const kind = current === 'html' ? 'svg' : 'link';

  useEffect(() => {
    if (!els.length || immediate) return;
    let alive = true;
    const job =
      kind === 'svg'
        ? exportSvg(els, { background: true, dark: false }).then(({ svg }) => ({ link: '', svg }))
        : encodeShareLink(fileOf(els)).then((link) => ({ link, svg: '' }));
    void job.catch(() => ({ link: '', svg: '' })).then((b) => alive && setBuilt({ els, kind, ...b }));
    return () => {
      alive = false;
    };
  }, [els, immediate, kind]);

  const obsidian = useMemo(() => (current === 'obsidian' && els.length ? obsidianSnippet(buildXDrawFile(name, els, code)) : ''), [current, els, name, code]);
  const ready = immediate || (built?.els === els && built.kind === kind && !!(kind === 'svg' ? built.svg : built.link));
  const tooLong = current !== 'html' && !immediate && !!built && built.link.length > MAX_LINK_CHARS;
  const url = built?.link ? embedUrl(built.link, theme || null) : '';
  const title = name || t('a11y.board');
  const snippet = !els.length
    ? ''
    : current === 'mermaid'
      ? (mermaid ?? '')
      : current === 'obsidian'
        ? obsidian
        : !ready
        ? ''
        : tooLong
          ? t('embed.tooLarge')
          : current === 'iframe'
            ? iframeSnippet(url, title, suggestedHeight(getCommonBounds(els)))
            : current === 'link'
              ? url
              : htmlSnippet(built!.svg, title);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(snippet);
      toast(t('embed.copied'));
    } catch {
      toast(t('share.copyFailed'), 'error');
    }
  };
  const where = FORMATS.find((f) => f.id === current)!.where;
  const canCopy = !!snippet && ready && !tooLong;

  return (
    <section className="share-section" data-testid="embed-section">
      <div className="share-head">
        <Code2 size={18} />
        <div>
          <strong>{t('embed.heading')}</strong>
          <p className="hint" style={{ margin: 0 }}>
            {t('embed.hint')}
          </p>
        </div>
      </div>
      <div className="embed-formats" role="radiogroup" aria-label={t('embed.formatLabel')}>
        {formats.map((f) => (
          <button key={f.id} role="radio" aria-checked={current === f.id} className={current === f.id ? 'pill small primary' : 'pill small'} onClick={() => setFormat(f.id)}>
            {t(f.label)}
          </button>
        ))}
      </div>
      <p className="hint" style={{ margin: 0 }}>
        {t(where)}
      </p>
      <LoadingRegion as="div" busy={!!els.length && !ready} label={t('embed.codeLabel')}>
        <textarea className="embed-code" readOnly aria-label={t('embed.codeLabel')} data-testid="embed-code" value={snippet} onFocus={(e) => e.target.select()} />
      </LoadingRegion>
      <div className="row wrap">
        <button className="pill primary" disabled={!canCopy} onClick={copy}>
          <Copy size={14} /> {t('embed.copy')}
        </button>
        {current === 'html' && (
          <button
            className="pill"
            disabled={!canCopy}
            onClick={() => download(new Blob([htmlDocument(built!.svg, title)], { type: 'text/html' }), `${safeName(title)}.html`)}
          >
            <Download size={14} /> {t('embed.downloadHtml')}
          </button>
        )}
        {(current === 'iframe' || current === 'link') && (
          <select aria-label={t('embed.themeLabel')} value={theme} onChange={(e) => setTheme(e.target.value as EmbedTheme | '')}>
            <option value="">{t('embed.themeAuto')}</option>
            <option value="light">{t('embed.themeLight')}</option>
            <option value="dark">{t('embed.themeDark')}</option>
          </select>
        )}
        {selectedIds.length > 0 && (
          <label className="check">
            <input type="checkbox" checked={onlySelection} onChange={(e) => setOnlySelection(e.target.checked)} /> {t('embed.onlySelection')}
          </label>
        )}
      </div>
      {current !== 'html' && !immediate && (
        <p className="hint" style={{ margin: 0 }}>
          {t(cloudSharing ? 'embed.snapshotNoteLive' : 'embed.snapshotNote')}
        </p>
      )}
    </section>
  );
}
