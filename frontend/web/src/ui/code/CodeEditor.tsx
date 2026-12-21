import { useEffect, useImperativeHandle, useRef, useState, type Ref } from 'react';
import { EditorState, Compartment, type Extension } from '@codemirror/state';
import { EditorView, keymap, lineNumbers, highlightActiveLine, highlightActiveLineGutter, drawSelection, placeholder as placeholderExt } from '@codemirror/view';
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands';
import { bracketMatching, indentOnInput, indentService, indentUnit, syntaxHighlighting } from '@codemirror/language';
import { autocompletion, closeBrackets, closeBracketsKeymap, completionKeymap } from '@codemirror/autocomplete';
import { forceLinting, linter, lintGutter, lintKeymap, type Diagnostic } from '@codemirror/lint';
import { searchKeymap, highlightSelectionMatches } from '@codemirror/search';
import { AlertCircle, AlertTriangle, Info, Wand2 } from 'lucide-react';
import { highlight, mermaidLanguage, xdrawLanguage } from './language';
import { complete, renderPreview } from './complete';
import { lintCode, type Fix, type Problem } from '../../dsl/lint';
import { formatCode } from '../../dsl/format';
import { isC4, isMermaid } from '../../dsl/mermaid-detect';
import { ensureIcons, iconExists, suggestIcons } from '../../dsl/iconNames';
import { iconsLoaded } from '../../icons/registry';
import type { ParseError } from '../../dsl/parser';
import { t as translate, useLanguage, useT } from '../../i18n';

/**
 * The diagram-as-code editor: highlighting, suggestions, problems with fixes and formatting,
 * for our diagram language and for Mermaid.
 */

export interface EditorHandle {
  format(): void;
}

interface Props {
  code: string;
  onChange(code: string): void;
  onRun(): void;
  /** errors from drawing the diagram that the linter doesn't know about */
  extraErrors: ParseError[];
  /** whether the code currently has errors (warnings don't count) */
  onErrors?(hasErrors: boolean): void;
  placeholder: string;
  ref?: Ref<EditorHandle>;
}

const MERMAID_OPEN = /^(subgraph|loop|alt|opt|par|critical|break|rect|box)\b|\{$/;
const MERMAID_CLOSE = /^(end|\})$/;

/** Indentation from the blocks the line is in (`group {…}`, Mermaid `subgraph … end`). */
const indentation = indentService.of((cx, pos) => {
  // the line being indented, as the context sees it (Enter splits a line before it exists)
  const line = cx.lineAt(pos, 1);
  const doc = cx.state.doc.toString();
  const mermaid = isMermaid(doc);
  let depth = 0;
  let header = false;
  for (const raw of cx.state.doc.sliceString(0, line.from).split('\n')) {
    const t = raw.replace(mermaid ? /%%.*$/ : /(^|\s)\/\/.*$/, '').trim();
    if (!t) continue;
    if (mermaid && !header) {
      header = true;
      continue;
    }
    if (mermaid ? MERMAID_CLOSE.test(t) : t === '}') depth = Math.max(0, depth - 1);
    if (mermaid ? MERMAID_OPEN.test(t) : t.endsWith('{')) depth++;
  }
  const cur = line.text.trim();
  if (mermaid ? /^(end|\}|else|and|option)\b/.test(cur) : cur.startsWith('}')) depth = Math.max(0, depth - 1);
  return (mermaid && header ? depth + 1 : depth) * cx.unit;
});

/** Formats the document as one minimal change, so the cursor stays where it was. */
function formatView(view: EditorView) {
  const old = view.state.doc.toString();
  const next = formatCode(old);
  if (next === old) return;
  let a = 0;
  while (a < old.length && a < next.length && old[a] === next[a]) a++;
  let b = 0;
  while (b < old.length - a && b < next.length - a && old[old.length - 1 - b] === next[next.length - 1 - b]) b++;
  view.dispatch({ changes: { from: a, to: old.length - b, insert: next.slice(a, next.length - b) }, userEvent: 'format' });
}

/** C4 code (Mermaid C4 or C4-PlantUML): unknown macros, aliases used before they're defined, unbalanced braces. */
async function c4Problems(code: string): Promise<Problem[]> {
  const c4 = await import('../../dsl/c4');
  return c4.c4Problems(code).map((p) => ({
    line: p.line,
    from: p.from,
    to: p.to,
    severity: p.severity,
    message: p.message,
    fixes: p.fix ? [{ label: translate('lint.c4FixMacro', { name: p.fix }), changes: [{ from: p.from, to: p.to, insert: p.fix }] }] : [],
  }));
}

async function mermaidProblems(code: string): Promise<Problem[]> {
  if (isC4(code)) return c4Problems(code);
  const { mermaidError } = await import('../../dsl/mermaid');
  const err = await mermaidError(code);
  if (!err) return [];
  const lines = code.split('\n');
  let i = Math.min(Math.max(err.line - 1, 0), lines.length - 1);
  while (i > 0 && !lines[i].trim()) i--;
  const start = lines.slice(0, i).reduce((n, l) => n + l.length + 1, 0);
  const text = lines[i];
  const lead = text.length - text.trimStart().length;
  const fixes: Fix[] = [];
  const arrow = text.indexOf(' -> ');
  if (arrow >= 0 && /^(graph|flowchart)\b/.test(code.trimStart())) fixes.push({ label: translate('lint.mermaidFixArrow'), changes: [{ from: start + arrow + 1, to: start + arrow + 3, insert: '-->' }] });
  return [{ line: i + 1, from: start + lead, to: start + Math.max(text.trimEnd().length, lead + 1), severity: 'error', message: err.message, fixes }];
}

function toDiagnostic(p: Problem, length: number): Diagnostic {
  const from = Math.min(p.from, length);
  return {
    from,
    to: Math.min(Math.max(p.to, from), length),
    severity: p.severity,
    message: p.message,
    actions: p.fixes.map((f) => ({ name: f.label, apply: (view: EditorView) => view.dispatch({ changes: f.changes, userEvent: 'fix' }) })),
  };
}

const theme = EditorView.theme({
  '&': { height: '100%', backgroundColor: 'var(--code-bg)', color: 'var(--text)', fontSize: '12.5px' },
  '&.cm-focused': { outline: 'none' },
  '.cm-scroller': { fontFamily: "'JetBrains Mono', ui-monospace, Menlo, Consolas, monospace", lineHeight: '19px' },
  '.cm-content': { caretColor: 'var(--accent)', padding: '8px 0' },
  '.cm-cursor': { borderLeftColor: 'var(--accent)', borderLeftWidth: '2px' },
  '.cm-gutters': { backgroundColor: 'var(--code-bg)', color: 'var(--muted)', border: 'none' },
  '.cm-activeLine': { backgroundColor: 'color-mix(in srgb, var(--accent) 6%, transparent)' },
  '.cm-activeLineGutter': { backgroundColor: 'transparent', color: 'var(--text)' },
  '&.cm-focused .cm-selectionBackground, .cm-selectionBackground, ::selection': { backgroundColor: 'color-mix(in srgb, var(--accent) 22%, transparent) !important' },
  '.cm-selectionMatch': { backgroundColor: 'color-mix(in srgb, var(--accent) 12%, transparent)' },
  '.cm-matchingBracket': { backgroundColor: 'color-mix(in srgb, var(--accent) 20%, transparent)', outline: 'none' },
  '.cm-placeholder': { color: 'var(--muted)' },
  '.cm-tooltip': { backgroundColor: 'var(--island)', border: '1px solid var(--island-border)', borderRadius: '8px', boxShadow: 'var(--shadow)', overflow: 'hidden' },
  '.cm-tooltip-autocomplete > ul': { fontFamily: 'inherit', maxHeight: '15em' },
  '.cm-tooltip-autocomplete > ul > li': { padding: '3px 8px !important', display: 'flex', alignItems: 'center', gap: '6px' },
  '.cm-tooltip-autocomplete > ul > li[aria-selected]': { backgroundColor: 'var(--accent-soft)', color: 'var(--accent-ink)' },
  '.cm-completionDetail': { marginLeft: 'auto', paddingLeft: '12px', color: 'var(--muted)', fontStyle: 'normal', fontSize: '11px' },
  '.cm-completionMatchedText': { textDecoration: 'none', fontWeight: '700' },
  '.cm-completionInfo': { padding: '6px 8px', maxWidth: '240px', fontSize: '12px' },
  '.cm-completionIcon': { display: 'none' },
  '.cm-tooltip-lint': { padding: '0' },
  '.cm-diagnostic': { padding: '6px 10px', fontSize: '12px', borderLeftWidth: '3px' },
  '.cm-diagnostic-error': { borderLeftColor: 'var(--danger)' },
  '.cm-diagnostic-warning': { borderLeftColor: 'var(--code-warning)' },
  '.cm-diagnostic-info': { borderLeftColor: 'var(--accent)' },
  '.cm-diagnosticAction': { backgroundColor: 'var(--accent)', color: 'var(--accent-text)', borderRadius: '6px', padding: '2px 8px', marginLeft: '8px', font: 'inherit', fontSize: '11px' },
  '.cm-lintRange-warning': { backgroundImage: 'none', textDecoration: 'underline wavy var(--code-warning)', textUnderlineOffset: '3px' },
  '.cm-lintRange-error': { backgroundImage: 'none', textDecoration: 'underline wavy var(--danger)', textUnderlineOffset: '3px' },
  '.cm-lintRange-info': { backgroundImage: 'none', textDecoration: 'underline dotted var(--accent)', textUnderlineOffset: '3px' },
  '.cm-gutter-lint': { width: '14px' },
  '.cm-lint-marker': { width: '10px', height: '10px' },
});

const SEVERITY_ICON = { error: AlertCircle, warning: AlertTriangle, info: Info };

export default function CodeEditor({ code, onChange, onRun, extraErrors, onErrors, placeholder, ref }: Props) {
  const t = useT();
  const host = useRef<HTMLDivElement>(null);
  const viewRef = useRef<EditorView | null>(null);
  const [problems, setProblems] = useState<Problem[]>([]);
  const latest = useRef({ onChange, onRun, onErrors });
  latest.current = { onChange, onRun, onErrors };

  useImperativeHandle(ref, () => ({ format: () => viewRef.current && formatView(viewRef.current) }), []);
  // parts that hold interface text, rebuilt when the language changes
  const wording = useRef({ words: new Compartment(), checks: new Compartment(), lint: (): Extension => [] });
  const lang = useLanguage();
  const latestPlaceholder = useRef(placeholder);
  latestPlaceholder.current = placeholder;
  const words = (): Extension => [
    placeholderExt(latestPlaceholder.current),
    EditorView.contentAttributes.of({ spellcheck: 'false', autocorrect: 'off', autocapitalize: 'off', 'aria-label': translate('code.editorLabel'), tabindex: '0' }),
  ];

  useEffect(() => {
    const language = new Compartment();
    const langFor = (doc: string): Extension => (isMermaid(doc) ? mermaidLanguage : xdrawLanguage);

    const makeLint = () => linter(
      async (view) => {
        const doc = view.state.doc.toString();
        let found: Problem[];
        if (isMermaid(doc)) found = await mermaidProblems(doc);
        else {
          if (/\bicon\s*:/.test(doc) && !iconsLoaded()) void ensureIcons().then(() => viewRef.current && forceLinting(viewRef.current));
          found = lintCode(doc, { iconExists, suggestIcons });
        }
        if (view.state.doc.toString() !== doc) return [];
        setProblems(found);
        latest.current.onErrors?.(found.some((p) => p.severity === 'error'));
        return found.map((p) => toDiagnostic(p, view.state.doc.length));
      },
      { delay: 350 },
    );
    wording.current.lint = makeLint;

    const view = new EditorView({
      parent: host.current!,
      state: EditorState.create({
        doc: code,
        extensions: [
          lineNumbers(),
          highlightActiveLineGutter(),
          highlightActiveLine(),
          drawSelection(),
          history(),
          bracketMatching(),
          closeBrackets(),
          highlightSelectionMatches(),
          indentUnit.of('  '),
          indentation,
          indentOnInput(),
          EditorState.languageData.of(() => [{ indentOnInput: /^\s*(\}|end|else|and)$/ }]),
          EditorState.tabSize.of(2),
          language.of(langFor(code)),
          syntaxHighlighting(highlight),
          autocompletion({ override: [complete], addToOptions: [{ render: renderPreview, position: 20 }], icons: false, activateOnTypingDelay: 80 }),
          wording.current.checks.of(makeLint()),
          lintGutter(),
          wording.current.words.of(words()),
          EditorView.lineWrapping,
          keymap.of([
            { key: 'Mod-Enter', run: () => (latest.current.onRun(), true) },
            { key: 'Shift-Alt-f', run: (v) => (formatView(v), true) },
            ...closeBracketsKeymap,
            ...completionKeymap,
            ...lintKeymap,
            ...searchKeymap,
            ...historyKeymap,
            indentWithTab,
            ...defaultKeymap,
          ]),
          // tidy up when leaving the editor
          EditorView.domEventHandlers({ blur: (_e, v) => void formatView(v) }),
          EditorView.updateListener.of((u) => {
            if (!u.docChanged) return;
            const doc = u.state.doc.toString();
            const was = isMermaid(u.startState.doc.toString());
            if (was !== isMermaid(doc)) setTimeout(() => u.view.dispatch({ effects: language.reconfigure(langFor(u.view.state.doc.toString())) }));
            latest.current.onChange(doc);
          }),
          theme,
        ],
      }),
    });
    viewRef.current = view;
    return () => {
      view.destroy();
      viewRef.current = null;
    };
    // the editor is created once; later code changes are synced below
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // a new interface language: re-word the placeholder and label, and re-check the code so problems are re-worded
  const firstLang = useRef(lang);
  useEffect(() => {
    const view = viewRef.current;
    if (!view || lang === firstLang.current) return;
    firstLang.current = lang;
    const { words: w, checks, lint } = wording.current;
    view.dispatch({ effects: [w.reconfigure(words()), checks.reconfigure(lint())] });
    forceLinting(view);
    // words() reads the latest placeholder through a ref
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lang, placeholder]);

  // code replaced from outside (a template, another board)
  useEffect(() => {
    const view = viewRef.current;
    if (view && view.state.doc.toString() !== code) view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: code } });
  }, [code]);

  const jump = (p: { from: number; to: number }) => {
    const view = viewRef.current;
    if (!view) return;
    const len = view.state.doc.length;
    view.dispatch({ selection: { anchor: Math.min(p.from, len), head: Math.min(p.to, len) }, scrollIntoView: true });
    view.focus();
  };
  const applyFix = (f: Fix) => {
    viewRef.current?.dispatch({ changes: f.changes, userEvent: 'fix' });
    viewRef.current?.focus();
  };

  // drawing errors on lines the linter has nothing to say about
  const lineStart = (n: number) => {
    const doc = viewRef.current?.state.doc;
    if (!doc || n < 1 || n > doc.lines) return { from: 0, to: 0 };
    const l = doc.line(n);
    return { from: l.from, to: l.to };
  };
  const extra = extraErrors.filter((e) => !problems.some((p) => p.line === e.line));
  const shown = problems.slice(0, 6);

  return (
    <>
      {/* code reads left to right whatever the interface language */}
      <div className="code-editor" dir="ltr" ref={host} onKeyDown={(e) => e.stopPropagation()} />
      {(shown.length > 0 || extra.length > 0) && (
        <div className="code-problems" role="list" aria-label={t('code.problems')}>
          {shown.map((p, i) => {
            const Icon = SEVERITY_ICON[p.severity];
            return (
              <div key={`${p.from}-${i}`} className={`problem ${p.severity}`} role="listitem">
                <button className="problem-main" onClick={() => jump(p)} title={t('code.showInCode')}>
                  <Icon size={13} />
                  <span className="problem-line">{t('code.line', { line: p.line })}</span>
                  <span className="problem-msg">{p.message}</span>
                </button>
                {p.fixes.slice(0, 2).map((f) => (
                  <button key={f.label} className="problem-fix" onClick={() => applyFix(f)} title={t('code.applyFix')}>
                    <Wand2 size={12} /> {f.label}
                  </button>
                ))}
              </div>
            );
          })}
          {problems.length > shown.length && <div className="problem-more">{t('code.moreProblems', { count: problems.length - shown.length })}</div>}
          {extra.slice(0, 3).map((e, i) => (
            <div key={`x${i}`} className="problem error" role="listitem">
              <button className="problem-main" onClick={() => e.line && jump(lineStart(e.line))}>
                <AlertCircle size={13} />
                {e.line > 0 && <span className="problem-line">{t('code.line', { line: e.line })}</span>}
                <span className="problem-msg">{e.message}</span>
              </button>
            </div>
          ))}
        </div>
      )}
    </>
  );
}
