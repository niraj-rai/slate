import { useState } from 'react';
import { Copy, RefreshCw, X } from 'lucide-react';
import { useStore } from '../store/store';
import { useT } from '../i18n';
import type { ParseError } from '../dsl/parser';
import { isMermaid } from '../dsl/mermaid-detect';
import { clearConversion, leftOutText, recode, replaceDrawing, useConversion, type CodeFormat } from '../lib/convertToCode';

interface Props {
  /** The code in the panel's editor. */
  text: string;
  setText: (code: string) => void;
  sketch: boolean;
  /** The drawing was redrawn as diagram `diagram` from `code`: the panel edits it from now on. */
  onReplaced: (diagram: string, code: string) => void;
  onErrors: (errors: ParseError[]) => void;
}

/**
 * Over the code panel's editor after "Convert to code": what the code holds and what it left out,
 * Canvas code or Mermaid, and the two ways on: redraw the drawing from the code, or copy the code.
 */
export function ConvertBanner({ text, setText, sketch, onReplaced, onErrors }: Props) {
  const t = useT();
  const conv = useConversion((s) => s.conv);
  const viewOnly = useStore((s) => s.viewOnly);
  const [busy, setBusy] = useState(false);
  if (!conv) return null;
  const format: CodeFormat = isMermaid(text) ? 'mermaid' : 'canvas';
  const leftOut = leftOutText(conv);

  const switchTo = async (to: CodeFormat) => {
    if (to === format) return;
    setBusy(true);
    try {
      setText(await recode(text, to, conv));
    } finally {
      setBusy(false);
    }
  };
  const replace = async () => {
    setBusy(true);
    try {
      const res = await replaceDrawing(text, sketch);
      onErrors(res.errors);
      if (res.diagram) {
        onReplaced(res.diagram, text);
        useStore.getState().toast(t('convert.redrawn'));
      }
    } finally {
      setBusy(false);
    }
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      useStore.getState().toast(t('convert.copied'));
    } catch {
      useStore.getState().toast(t('convert.copyFailed'), 'error');
    }
  };

  return (
    <section className="convert-banner" data-testid="convert-banner" aria-label={t('action.convertToCode')}>
      <div className="convert-head">
        <strong>{t('action.convertToCode')}</strong>
        <div className="spacer" />
        <button className="icon-btn ghost" onClick={clearConversion} title={t('common.close')} aria-label={t('common.close')}>
          <X size={14} />
        </button>
      </div>
      <p className="convert-summary" data-testid="convert-summary">
        {t('convert.summary', { nodes: conv.nodes, edges: conv.edges, groups: conv.groups })}
      </p>
      <p className={leftOut ? 'convert-left-out' : 'convert-summary'} data-testid="convert-left-out">
        {leftOut ?? t('convert.nothingLeftOut')}
      </p>
      <div className="convert-formats" role="radiogroup" aria-label={t('convert.format')}>
        {(['canvas', 'mermaid'] as const).map((f) => (
          <button key={f} role="radio" aria-checked={format === f} disabled={busy} className={format === f ? 'pill small primary' : 'pill small'} onClick={() => void switchTo(f)}>
            {f === 'canvas' ? 'Canvas' : 'Mermaid'}
          </button>
        ))}
      </div>
      <div className="convert-actions">
        <button className="pill small" disabled={busy} onClick={() => void copy()} title={t('convert.copyTip')}>
          <Copy size={14} /> {t('convert.copy')}
        </button>
        <button className="pill small primary" disabled={busy || viewOnly} onClick={() => void replace()} title={t('convert.replaceTip')}>
          <RefreshCw size={14} /> {t('convert.replace')}
        </button>
      </div>
    </section>
  );
}
