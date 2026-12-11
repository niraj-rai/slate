import { useState } from 'react';
import { Check, ChevronRight, Copy } from 'lucide-react';
import { RichText, useOptionalCopilot, type CopilotBlockRenderer } from '@slate/ui/src/copilot';
import { segments, type Segment } from './segments';
import { useT } from '../../i18n';

/**
 * A reply's words, when they hold more than the platform's own renderer draws: fenced code with a
 * Copy button (long code folds), and collapsible sections, written as
 * `<details><summary>Title</summary> … </details>` or `:::details Title … :::`. Everything else is
 * the platform's RichText, which renders markdown as React nodes and never as HTML; the section
 * markers here are read as text and never become HTML either.
 */

/** Code longer than this many lines shows folded, with a way to show it all. */
const FOLD_AT = 14;

export const Markdown: CopilotBlockRenderer<{ text: string }> = ({ data }) => {
  const copilot = useOptionalCopilot();
  if (typeof data?.text !== 'string') return null;
  return (
    <div className="space-y-2.5" data-testid="copilot-markdown">
      <Segments list={segments(data.text)} navigate={copilot?.navigateTo} />
    </div>
  );
};

function Segments({ list, navigate }: { list: Segment[]; navigate?: (path: string) => void }) {
  return (
    <>
      {list.map((s, i) =>
        s.kind === 'text' ? (
          <RichText key={i} text={s.text} onNavigate={navigate} />
        ) : s.kind === 'code' ? (
          <CodeBlock key={i} text={s.text} language={s.language} />
        ) : (
          <Section key={i} title={s.title} open={s.open}>
            <Segments list={s.body} navigate={navigate} />
          </Section>
        ),
      )}
    </>
  );
}

function Section({ title, open, children }: { title: string; open: boolean; children: React.ReactNode }) {
  const t = useT();
  const [shown, setShown] = useState(open);
  return (
    <div className="rounded-lg border border-border" data-testid="copilot-section">
      <button
        type="button"
        onClick={() => setShown((s) => !s)}
        aria-expanded={shown}
        className="cv-button flex w-full items-center gap-1.5 px-3 py-2 text-start text-label font-medium hover:bg-secondary/60"
      >
        <ChevronRight className={`size-3.5 shrink-0 transition-transform rtl:-scale-x-100 ${shown ? 'rotate-90 rtl:-rotate-90' : ''}`} aria-hidden />
        {title || t('copilot.details')}
      </button>
      {shown && <div className="space-y-2.5 border-t border-border px-3 py-2">{children}</div>}
    </div>
  );
}

function CodeBlock({ text, language }: { text: string; language?: string }) {
  const t = useT();
  const [copied, setCopied] = useState(false);
  const lines = text.split('\n');
  const long = lines.length > FOLD_AT;
  const [all, setAll] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // no clipboard in this frame: select it for the person to copy
      const area = document.createElement('textarea');
      area.value = text;
      document.body.append(area);
      area.select();
      document.execCommand('copy');
      area.remove();
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div className="overflow-hidden rounded-lg border border-border bg-muted/60" data-testid="copilot-code">
      <div className="flex items-center justify-between gap-2 border-b border-border px-2 py-1">
        <span className="font-mono text-caption text-muted-foreground">{language || t('copilot.code')}</span>
        <button
          type="button"
          onClick={() => void copy()}
          className="cv-button inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-caption text-muted-foreground hover:bg-secondary hover:text-foreground"
          aria-label={copied ? t('copilot.copied') : t('copilot.copyCode')}
        >
          {copied ? <Check className="size-3.5" aria-hidden /> : <Copy className="size-3.5" aria-hidden />}
          {copied ? t('copilot.copied') : t('common.copy')}
        </button>
      </div>
      {/* code reads left to right whatever the page's direction */}
      <pre dir="ltr" className="max-h-96 overflow-auto px-3 py-2 font-mono text-[0.8rem] leading-relaxed" aria-label={language ? t('copilot.codeIn', { language }) : undefined}>
        <code>{long && !all ? lines.slice(0, FOLD_AT).join('\n') : text}</code>
      </pre>
      {long && (
        <button type="button" onClick={() => setAll((a) => !a)} aria-expanded={all} className="cv-button w-full border-t border-border px-3 py-1 text-caption font-medium text-primary hover:bg-secondary/60">
          {all ? t('copilot.showFewer') : t('copilot.showAllLines', { count: lines.length })}
        </button>
      )}
    </div>
  );
}
