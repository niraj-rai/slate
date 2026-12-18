import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { useEscape } from './useEscape';
import { useStore, type ImportSource } from '../store/store';
import { hasLoopingAnimation } from '../lib/animation';
import { buildXDrawFile, download, exportPngBlob, exportSvg, safeName } from '../lib/export';
import { neutralFile } from '../lib/boardFile';
import { SAMPLE_CODE } from '../dsl/samples';
import { applyCode } from '../dsl/apply';
import { isMermaid } from '../dsl/mermaid-detect';
import { pickFile } from '../lib/export';
import { parseExcalidrawJSON, parseExcalidrawLink } from '../lib/excalidraw';
import { importExcalidrawLink, openExcalidrawScene } from '../store/importExcalidraw';
import { isDrawioXml, parseDrawioLink, readDrawioFile } from '../lib/drawio';
import { importDrawioLink, openDrawioDiagram } from '../store/importDrawio';
import { loadMiroToken, parseMiroBoardId, saveMiroToken } from '../lib/miro';
import { importMiroBoard } from '../store/importMiro';
import type { EraserKind } from '../lib/eraser';
import { importEraserCode } from '../store/importEraser';
import { useT, type TKey } from '../i18n';
import { rich } from '../i18n/rich';
import { LoadingRegion, SkeletonBlock } from './Skeleton';

/** The dialog close button, with its Esc shortcut shown beside it (and Esc wired up). */
export function CloseButton({ onClose, label }: { onClose: () => void; label?: string }) {
  const t = useT();
  useEscape(onClose);
  const tip = t('dialogs.closeWithEsc', { label: label ?? t('common.close') });
  return (
    <span className="dialog-close">
      <kbd className="kbd-chip esc-hint" aria-hidden>
        Esc
      </kbd>
      <button className="icon-btn ghost" onClick={onClose} title={tip} aria-label={tip}>
        <X size={16} />
      </button>
    </span>
  );
}

export function Modal({ title, onClose, children, wide, className = '' }: { title: string; onClose: () => void; children: React.ReactNode; wide?: boolean; className?: string }) {
  return (
    <div className="modal-backdrop" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`modal island ${wide ? 'wide' : ''} ${className}`} onKeyDown={(e) => e.stopPropagation()}>
        <header>
          <h3>{title}</h3>
          <CloseButton onClose={onClose} />
        </header>
        {children}
      </div>
    </div>
  );
}

export function ExportDialog() {
  const t = useT();
  const open = useStore((s) => s.exportOpen);
  const set = useStore((s) => s.set);
  const elements = useStore((s) => s.elements);
  const selectedIds = useStore((s) => s.selectedIds);
  const name = useStore((s) => s.boardName);
  const theme = useStore((s) => s.theme);
  const [onlySelected, setOnlySelected] = useState(false);
  const [background, setBackground] = useState(true);
  const [dark, setDark] = useState(theme === 'dark');
  const [scale, setScale] = useState(2);
  const [animated, setAnimated] = useState(false);
  // the board kept inside the PNG or SVG (lib/sourceImage.ts), to open and edit it again later
  const [withBoard, setWithBoard] = useState(true);
  const [preview, setPreview] = useState('');

  const els = onlySelected && selectedIds.length ? elements.filter((e) => selectedIds.includes(e.id)) : elements;

  useEffect(() => {
    if (!open) return;
    setOnlySelected(selectedIds.length > 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    if (!open || !els.length) return;
    let url = '';
    exportSvg(els, { background, dark }).then(({ svg }) => {
      url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
      setPreview(url);
    });
    return () => {
      if (url) URL.revokeObjectURL(url);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, onlySelected, background, dark, elements]);

  if (!open) return null;
  const close = () => {
    // the next opening starts from a skeleton, not the last board's (revoked) picture
    setPreview('');
    set({ exportOpen: false });
  };
  const toast = useStore.getState().toast;
  const source = () => (withBoard ? neutralFile(buildXDrawFile(name, els, useStore.getState().code)) : undefined);

  return (
    <Modal title={t('dialogs.exportTitle')} onClose={close} wide>
      {!els.length ? (
        <p className="hint">{t('dialogs.exportEmpty')}</p>
      ) : (
        <>
          <LoadingRegion className={`export-preview ${background ? '' : 'checker'}`} busy={!preview} label={t('loading.exportPreview')}>
            {preview ? <img src={preview} alt={t('dialogs.exportPreviewAlt')} /> : <SkeletonBlock width="min(100%, 420px)" radius={4} />}
          </LoadingRegion>
          <div className="row wrap">
            {selectedIds.length > 0 && (
              <label className="check">
                <input type="checkbox" checked={onlySelected} onChange={(e) => setOnlySelected(e.target.checked)} /> {t('dialogs.onlySelected')}
              </label>
            )}
            <label className="check">
              <input type="checkbox" checked={background} onChange={(e) => setBackground(e.target.checked)} /> {t('dialogs.background')}
            </label>
            <label className="check">
              <input type="checkbox" checked={dark} onChange={(e) => setDark(e.target.checked)} /> {t('dialogs.dark')}
            </label>
            {hasLoopingAnimation(els) && (
              <label className="check" title={t('anim.exportAnimatedHint')}>
                <input type="checkbox" checked={animated} onChange={(e) => setAnimated(e.target.checked)} /> {t('anim.exportAnimated')}
              </label>
            )}
            <label className="check" title={t('dialogs.includeBoardHint')}>
              <input type="checkbox" checked={withBoard} onChange={(e) => setWithBoard(e.target.checked)} data-testid="export-with-board" /> {t('dialogs.includeBoard')}
            </label>
            <label className="check">
              {t('dialogs.scale')}
              <select value={scale} onChange={(e) => setScale(Number(e.target.value))}>
                <option value={1}>1×</option>
                <option value={2}>2×</option>
                <option value={3}>3×</option>
              </select>
            </label>
          </div>
          <div className="row">
            <button className="pill primary" onClick={async () => download(await exportPngBlob(els, { background, dark, scale, source: source() }), `${safeName(name)}.png`)}>
              PNG
            </button>
            <button
              className="pill"
              onClick={async () => {
                const { svg } = await exportSvg(els, { background, dark, animated: animated && hasLoopingAnimation(els), source: source() });
                download(new Blob([svg], { type: 'image/svg+xml' }), `${safeName(name)}.svg`);
              }}
            >
              SVG
            </button>
            <button
              className="pill"
              onClick={async () => {
                try {
                  const blob = await exportPngBlob(els, { background, dark, scale });
                  await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
                  toast(t('dialogs.copiedPng'));
                } catch {
                  toast(t('dialogs.clipboardUnavailable'), 'error');
                }
              }}
            >
              {t('dialogs.copyPng')}
            </button>
          </div>
        </>
      )}
    </Modal>
  );
}

export function MermaidDialog() {
  const t = useT();
  const open = useStore((s) => s.mermaidOpen);
  const set = useStore((s) => s.set);
  const [code, setCode] = useState(SAMPLE_CODE.mermaidFlow);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  if (!open) return null;
  const close = () => {
    set({ mermaidOpen: false });
    setError('');
  };
  const insert = async () => {
    if (!isMermaid(code)) {
      setError(t('dialogs.notMermaid'));
      return;
    }
    setBusy(true);
    try {
      const res = await applyCode(code, useStore.getState().style.roughness > 0, 'insert');
      if (res.errors.length) setError(res.errors.map((e) => (e.line ? t('dialogs.lineError', { line: e.line, message: e.message }) : e.message)).join('\n'));
      else {
        if (res.note) useStore.getState().toast(res.note);
        close();
      }
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal title={t('dialogs.mermaidTitle')} onClose={close} wide>
      <p className="hint" style={{ margin: 0 }}>
        {t('dialogs.mermaidHint')}
      </p>
      <textarea className="mermaid-input" aria-label={t('a11y.mermaidCode')} placeholder={t('dialogs.mermaidPlaceholder')} value={code} onChange={(e) => setCode(e.target.value)} spellCheck={false} autoFocus />
      {error && <div className="code-errors" style={{ whiteSpace: 'pre-wrap' }}>{error}</div>}
      <div className="row">
        <button className="pill primary" disabled={busy} onClick={insert}>
          {busy ? t('dialogs.converting') : t('dialogs.insertOnCanvas')}
        </button>
        <button
          className="pill"
          onClick={async () => {
            const f = await pickFile('.mmd,.mermaid,.md,.txt');
            if (f) setCode(await f.text());
          }}
        >
          {t('dialogs.openMmdFile')}
        </button>
        <div className="spacer" />
        <select aria-label={t('dialogs.examples')} value="" onChange={(e) => e.target.value && setCode(SAMPLE_CODE[e.target.value as keyof typeof SAMPLE_CODE])}>
          <option value="">{t('dialogs.examples')}</option>
          <option value="mermaidFlow">{t('dialogs.exampleFlowchart')}</option>
          <option value="mermaidSequence">{t('dialogs.exampleSequence')}</option>
          <option value="mermaidClass">{t('dialogs.exampleClass')}</option>
          <option value="mermaidState">{t('dialogs.exampleState')}</option>
        </select>
      </div>
    </Modal>
  );
}

export function Toasts() {
  const toasts = useStore((s) => s.toasts);
  return (
    // a live region that is always in the page, so screen readers read each toast as it appears (4.1.3)
    <div className="toasts" role="status" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className={`toast island ${t.kind}`} role={t.kind === 'error' ? 'alert' : undefined}>
          {t.message}
        </div>
      ))}
    </div>
  );
}

const IMPORT_SOURCES: { id: ImportSource; label: string }[] = [
  { id: 'excalidraw', label: 'Excalidraw' },
  { id: 'drawio', label: 'draw.io' },
  { id: 'miro', label: 'Miro' },
  { id: 'eraser', label: 'Eraser.io' },
];

const ERASER_KINDS: { id: EraserKind | ''; labelKey: TKey }[] = [
  { id: '', labelKey: 'dialogs.eraserDetect' },
  { id: 'flowchart', labelKey: 'dialogs.eraserFlowchart' },
  { id: 'architecture', labelKey: 'dialogs.eraserArchitecture' },
  { id: 'sequence', labelKey: 'dialogs.eraserSequence' },
  { id: 'erd', labelKey: 'dialogs.eraserErd' },
];

/** Import from another whiteboard tool into a new board: Excalidraw, draw.io, Miro and Eraser.io. */
export function ImportDialog() {
  const t = useT();
  const source = useStore((s) => s.importOpen);
  const set = useStore((s) => s.set);
  const [link, setLink] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState('');
  const [miroToken, setMiroToken] = useState(loadMiroToken);
  const [rememberToken, setRememberToken] = useState(() => !!loadMiroToken());
  const [eraserCode, setEraserCode] = useState('');
  const [eraserKind, setEraserKind] = useState<EraserKind | ''>('');
  if (!source) return null;
  const close = () => {
    set({ importOpen: null });
    setError('');
    setLink('');
    setProgress('');
    setEraserCode('');
  };
  const run = async (task: () => Promise<unknown>) => {
    setBusy(true);
    setError('');
    try {
      await task();
      close();
    } catch (err) {
      setError((err as Error).message || t('dialogs.importFailed'));
    } finally {
      setBusy(false);
      setProgress('');
    }
  };
  const switchTo = (id: ImportSource) => {
    set({ importOpen: id });
    setError('');
    setLink('');
  };
  const chips = (
    <div className="import-sources">
      {IMPORT_SOURCES.map((src) => (
        <button key={src.id} className={source === src.id ? 'active' : ''} onClick={() => switchTo(src.id)}>
          {src.label}
        </button>
      ))}
    </div>
  );

  if (source === 'miro') {
    const importMiro = () => {
      const id = parseMiroBoardId(link);
      if (!id) return setError(t('dialogs.miroBadLink', { example: 'https://miro.com/app/board/uXjV…=/' }));
      const token = miroToken.trim();
      if (!token) return setError(t('dialogs.miroNoToken'));
      saveMiroToken(token, rememberToken);
      void run(() => importMiroBoard(id, token, setProgress));
    };
    return (
      <Modal title={t('dialogs.importTitle')} onClose={close}>
        {chips}
        <p className="hint" style={{ margin: 0 }}>
          {t('dialogs.miroHint')}
        </p>
        <input
          className="excalidraw-link"
          aria-label={t('a11y.boardLink')}
          value={link}
          placeholder="https://miro.com/app/board/uXjV…=/"
          onChange={(e) => setLink(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && !busy && importMiro()}
          spellCheck={false}
          autoFocus
        />
        <input
          className="excalidraw-link"
          type="password"
          aria-label={t('dialogs.miroTokenPlaceholder')}
          value={miroToken}
          placeholder={t('dialogs.miroTokenPlaceholder')}
          autoComplete="off"
          onChange={(e) => setMiroToken(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && !busy && importMiro()}
          spellCheck={false}
        />
        <label className="hint" style={{ display: 'flex', gap: 6, alignItems: 'center', margin: 0 }}>
          <input
            type="checkbox"
            checked={rememberToken}
            onChange={(e) => {
              setRememberToken(e.target.checked);
              if (!e.target.checked) saveMiroToken('', false);
            }}
          />
          {t('dialogs.miroRememberToken')}
        </label>
        <p className="hint" style={{ margin: 0 }}>
          {rich('dialogs.miroTokenHelp', {
            settings: <i>{t('dialogs.miroSettingsPath')}</i>,
            scope: <code>boards:read</code>,
            install: <i>{t('dialogs.miroInstallApp')}</i>,
          })}
        </p>
        {progress && <p className="hint" style={{ margin: 0 }}>{progress}</p>}
        {error && <div className="code-errors" style={{ whiteSpace: 'pre-wrap' }}>{error}</div>}
        <div className="row">
          <button className="pill primary" disabled={busy || !link.trim() || !miroToken.trim()} onClick={importMiro}>
            {busy ? t('dialogs.importing') : t('dialogs.importBoard')}
          </button>
        </div>
      </Modal>
    );
  }

  if (source === 'eraser') {
    const importEraser = (text = eraserCode, name?: string) => {
      if (!text.trim()) return setError(t('dialogs.eraserNoCode'));
      void run(() => importEraserCode(text, name, eraserKind || undefined));
    };
    return (
      <Modal title={t('dialogs.importTitle')} onClose={close} wide>
        {chips}
        <p className="hint" style={{ margin: 0 }}>
          {rich('dialogs.eraserHint', { file: <code>.eraserdiagram</code> })}
        </p>
        <textarea
          className="mermaid-input"
          aria-label={t('a11y.eraserCode')}
          value={eraserCode}
          placeholder={'cloud-architecture-diagram\n\nAPI gateway [icon: aws-api-gateway]\nVPC {\n  Server [icon: aws-ec2]\n  Data [icon: aws-rds]\n}\nAPI gateway > Server > Data: query'}
          onChange={(e) => setEraserCode(e.target.value)}
          spellCheck={false}
          autoFocus
        />
        <p className="hint" style={{ margin: 0 }}>
          {t('dialogs.eraserLimits')}
        </p>
        {error && <div className="code-errors" style={{ whiteSpace: 'pre-wrap' }}>{error}</div>}
        <div className="row">
          <button className="pill primary" disabled={busy || !eraserCode.trim()} onClick={() => importEraser()}>
            {busy ? t('dialogs.importing') : t('common.import')}
          </button>
          <button
            className="pill"
            disabled={busy}
            onClick={async () => {
              const f = await pickFile('.eraserdiagram,.eraser,.md,.markdown,.txt');
              if (f) importEraser(await f.text(), f.name.replace(/\.\w+$/, ''));
            }}
          >
            {t('dialogs.openEraserFile')}
          </button>
          <div className="spacer" />
          <select aria-label={t('a11y.diagramType')} value={eraserKind} onChange={(e) => setEraserKind(e.target.value as EraserKind | '')}>
            {ERASER_KINDS.map((k) => (
              <option key={k.id} value={k.id}>
                {t(k.labelKey)}
              </option>
            ))}
          </select>
        </div>
      </Modal>
    );
  }

  const excalidraw = source === 'excalidraw';
  const importLink = () => {
    if (excalidraw) {
      if (!parseExcalidrawLink(link)) return setError(t('dialogs.excalidrawBadLink'));
      return void run(() => importExcalidrawLink(link));
    }
    if (isDrawioXml(link)) return void run(() => openDrawioDiagram(link));
    if (!parseDrawioLink(link)) return setError(t('dialogs.drawioBadLink'));
    void run(() => importDrawioLink(link));
  };
  const importFile = async () => {
    const f = await pickFile(excalidraw ? '.excalidraw,.json,application/json' : '.drawio,.dio,.xml,.svg,.png');
    if (!f) return;
    const name = f.name.replace(/(\.drawio)?\.\w+$/, '');
    if (excalidraw) {
      const scene = parseExcalidrawJSON(await f.text());
      if (!scene) return setError(t('dialogs.excalidrawNotFile'));
      return void run(() => openExcalidrawScene(scene, name));
    }
    const xml = await readDrawioFile(f);
    if (!xml) return setError(t('dialogs.drawioNoDiagram'));
    void run(() => openDrawioDiagram(xml, name));
  };
  return (
    <Modal title={t('dialogs.importTitle')} onClose={close}>
      {chips}
      <p className="hint" style={{ margin: 0 }}>
        {excalidraw
          ? rich('dialogs.excalidrawHint', { room: <code>#room=…</code>, json: <code>#json=…</code> })
          : rich('dialogs.drawioHint', { file: <code>.drawio</code> })}
      </p>
      <input
        className="excalidraw-link"
        aria-label={t('a11y.boardLink')}
        value={link}
        placeholder={excalidraw ? 'https://excalidraw.com/#room=…' : t('dialogs.drawioPlaceholder')}
        onChange={(e) => setLink(e.target.value)}
        onKeyDown={(e) => e.key === 'Enter' && !busy && importLink()}
        spellCheck={false}
        autoFocus
      />
      <p className="hint" style={{ margin: 0 }}>
        {excalidraw ? t('dialogs.excalidrawPrivacy') : t('dialogs.drawioCloudNote')}
      </p>
      {error && <div className="code-errors" style={{ whiteSpace: 'pre-wrap' }}>{error}</div>}
      <div className="row">
        <button className="pill primary" disabled={busy || !link.trim()} onClick={importLink}>
          {busy ? t('dialogs.importing') : excalidraw ? t('dialogs.importLink') : t('common.import')}
        </button>
        <button className="pill" disabled={busy} onClick={importFile}>
          {excalidraw ? t('dialogs.openExcalidrawFile') : t('dialogs.openDrawioFile')}
        </button>
      </div>
    </Modal>
  );
}
