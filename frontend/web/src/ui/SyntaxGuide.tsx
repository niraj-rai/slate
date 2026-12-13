import { useMemo, useRef, useState } from 'react';
import { BookOpen, Check, Copy, Play } from 'lucide-react';
import { useStore } from '../store/store';
import { SYNTAX, SYNTAX_GROUPS, synKey, type SyntaxSection } from '../help/syntax';
import { highlightCode } from '../help/highlight';
import { tryCode } from '../help/tryCode';
import { Kbd } from './Tooltip';
import { useT } from '../i18n';
import { rich } from '../i18n/rich';

/** Diagram code, coloured as the code panel colours it. Always left to right, even in Arabic. */
export function CodeBlock({ code, label }: { code: string; label: string }) {
  const lines = useMemo(() => highlightCode(code), [code]);
  return (
    <pre className="code-sample" dir="ltr" aria-label={label} tabIndex={0}>
      <code>
        {lines.map((line, i) => (
          <span key={i} className="code-line">
            {line.map((tok, j) =>
              tok.kind ? (
                <span key={j} className={`tok-${tok.kind}`}>
                  {tok.text}
                </span>
              ) : (
                tok.text
              ),
            )}
            {'\n'}
          </span>
        ))}
      </code>
    </pre>
  );
}

function Section({ s }: { s: SyntaxSection }) {
  const t = useT();
  const set = useStore((st) => st.set);
  const [copied, setCopied] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  const name = t(synKey(s.id, 'name'));
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(s.code);
      setCopied(true);
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setCopied(false), 1600);
    } catch {
      useStore.getState().toast(t('help.synCopyFailed'), 'error');
    }
  };
  return (
    <section className="syntax-section" id={`syntax-${s.id}`} data-syntax={s.id} aria-labelledby={`syntax-${s.id}-title`} tabIndex={-1}>
      <header>
        <h4 id={`syntax-${s.id}-title`}>{name}</h4>
        {s.guide && (
          <button className="link-btn" onClick={() => set({ helpTab: 'diagrams', helpGuide: s.guide })}>
            <BookOpen size={13} /> {t('help.synAbout')}
          </button>
        )}
      </header>
      <p className="syntax-desc">{t(synKey(s.id, 'desc'))}</p>
      <div className="syntax-body">
        <div className="syntax-example">
          <CodeBlock code={s.code} label={t('help.synExample', { name })} />
          <div className="syntax-actions">
            <button className="pill small" onClick={() => void copy()} aria-live="polite">
              {copied ? <Check size={13} /> : <Copy size={13} />} {copied ? t('help.synCopied') : t('help.synCopy')}
            </button>
            <button
              className="pill small primary"
              title={t('help.synTryTip')}
              onClick={() => tryCode(s.code)}
              data-testid={`syntax-try-${s.id}`}
            >
              <Play size={13} /> {t('help.synTry')}
            </button>
          </div>
        </div>
        <table className="syntax-rows">
          <thead>
            <tr>
              <th scope="col">{t('help.synSyntax')}</th>
              <th scope="col">{t('help.synMeaning')}</th>
            </tr>
          </thead>
          <tbody>
            {s.rows.map(([code, key]) => (
              <tr key={key}>
                <td>
                  <code dir="ltr">
                    {highlightCode(code)
                      .flat()
                      .map((tok, j) => (tok.kind ? <span key={j} className={`tok-${tok.kind}`}>{tok.text}</span> : tok.text))}
                  </code>
                </td>
                <td>{t(synKey(s.id, key))}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

/**
 * Help's Diagram code tab: an index of the kinds of diagram, then a section for each with an example
 * to copy or try, and the syntax it uses.
 */
export function SyntaxGuide() {
  const t = useT();
  const root = useRef<HTMLDivElement>(null);
  const jump = (id: string) => {
    const el = root.current?.querySelector<HTMLElement>(`#syntax-${id}`);
    if (!el) return;
    el.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
    el.focus({ preventScroll: true });
  };
  return (
    <div className="syntax-guide" ref={root} data-testid="syntax-guide">
      <p className="hint syntax-intro">{rich('help.syntaxIntro', { key: <Kbd keys="⌘K" /> })}</p>
      <nav className="syntax-index" aria-label={t('help.synJump')}>
        {SYNTAX_GROUPS.map((g) => (
          <div key={g.id} className="syntax-index-group">
            <span className="syntax-index-label">{t(g.label)}</span>
            <div className="chips">
              {SYNTAX.filter((s) => s.group === g.id).map((s) => (
                <button key={s.id} className="chip" onClick={() => jump(s.id)} data-jump={s.id}>
                  {t(synKey(s.id, 'name'))}
                </button>
              ))}
            </div>
          </div>
        ))}
      </nav>
      {SYNTAX_GROUPS.map((g) => (
        <div key={g.id} className="syntax-group">
          <h3 className="syntax-group-title">{t(g.label)}</h3>
          {SYNTAX.filter((s) => s.group === g.id).map((s) => (
            <Section key={s.id} s={s} />
          ))}
        </div>
      ))}
    </div>
  );
}
