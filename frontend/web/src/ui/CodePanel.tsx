import { PanelResizer } from './PanelResizer';
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { Play, Plus, X, BookOpen, AlignLeft, FilePlus2, FileCode2 } from 'lucide-react';
import { useStore } from '../store/store';
import type { ParseError } from '../dsl/parser';
import { SAMPLE_CODE, type SampleKey } from '../dsl/samples';
import { applyCode } from '../dsl/apply';
import { diagramCode, diagramIds, LEGACY, selectedDiagram } from '../dsl/diagrams';
import { isC4, isMermaid } from '../dsl/mermaid-detect';
import { REFERENCE } from '../dsl/reference';
import type { EditorHandle } from './code/CodeEditor';
import { loadIcons } from '../icons/registry';
import { useT, type TKey } from '../i18n';
import { LoadingRegion, SkeletonLines } from './Skeleton';
import { ConvertBanner } from './ConvertBanner';
import { clearConversion, convertToCode, useConversion } from '../lib/convertToCode';
import type { Conversion } from '../dsl/toCode';

// the editor (CodeMirror) loads with the panel, not with the app
const loadEditor = () => import('./code/CodeEditor');
const CodeEditor = lazy(loadEditor);

/** The editor's box while CodeMirror downloads: a gutter and ragged lines of code. */
function CodeEditorSkeleton() {
  const t = useT();
  return (
    <LoadingRegion busy label={t('loading.codeEditor')} className="code-editor code-skeleton">
      <span className="code-skeleton-gutter">
        <SkeletonLines widths={['100%', '100%', '100%', '100%', '100%', '100%']} />
      </span>
      <span className="code-skeleton-lines">
        <SkeletonLines widths={['38%', '72%', '64%', '20%', '81%', '55%']} />
      </span>
    </LoadingRegion>
  );
}

const PLACEHOLDER_EXAMPLE = 'User > API > Database';
const PLACEHOLDER_MERMAID = 'flowchart LR\n  A --> B';

const SAMPLES: [SampleKey, TKey][] = [
  ['architecture', 'code.sampleArchitecture'],
  ['flowchart', 'code.sampleFlowchart'],
  ['sequence', 'code.sampleSequence'],
  ['erd', 'code.sampleErd'],
  ['swimlane', 'code.sampleSwimlane'],
  ['crossFunctional', 'code.sampleCrossFunctional'],
  ['aws', 'code.sampleAws'],
  ['azure', 'code.sampleAzure'],
  ['gcp', 'code.sampleGcp'],
  ['mermaidFlow', 'code.sampleMermaidFlow'],
  ['mermaidSequence', 'code.sampleMermaidSequence'],
  ['mermaidClass', 'code.sampleMermaidClass'],
  ['mermaidState', 'code.sampleMermaidState'],
  ['mermaidGantt', 'code.sampleMermaidGantt'],
  ['mermaidJourney', 'code.sampleMermaidJourney'],
  ['mermaidArchitecture', 'code.sampleMermaidArchitecture'],
  ['c4Context', 'code.sampleC4Context'],
  ['c4Container', 'code.sampleC4Container'],
];

/**
 * Which diagram the panel opens on: the selected one, else the one it was on, else the board's only
 * diagram. null: the board's own code (an older board's diagram, or a board with none yet).
 * 'new': a new diagram.
 */
function pickDiagram(): string | null | 'new' {
  const s = useStore.getState();
  const sel = selectedDiagram(s.elements, s.selectedIds);
  if (sel) return sel === LEGACY ? null : sel;
  const ids = diagramIds(s.elements);
  if (s.codeDiagram && ids.includes(s.codeDiagram)) return s.codeDiagram;
  if (ids.length === 1 && ids[0] !== LEGACY) return ids[0];
  return !ids.length || ids.includes(LEGACY) ? null : 'new';
}

export function CodePanel() {
  const t = useT();
  const code = useStore((s) => s.code);
  const target = useStore((s) => s.codeDiagram);
  // the diagram's code as it is on the board (changes with undo, Copilot, others in a live session)
  const stored = useStore((s) => (s.codeDiagram ? diagramCode(s.elements, s.codeDiagram, s.code) : undefined));
  const set = useStore((s) => s.set);
  const boardId = useStore((s) => s.boardId);
  // the text on a diagram of its own, or for a new one; otherwise the text is the board's `code`
  const [draft, setDraft] = useState('');
  const [fresh, setFresh] = useState(false);
  const own = !!target || fresh;
  const text = own ? draft : code;
  const textRef = useRef(text);
  textRef.current = text;
  const setText = (c: string) => (own ? setDraft(c) : set({ code: c }));
  // the text as last loaded or drawn: Auto doesn't draw it again
  const loaded = useRef(text);
  const [errors, setErrors] = useState<ParseError[]>([]);
  const [auto, setAuto] = useState(true);
  const [sketch, setSketch] = useState(() => useStore.getState().style.roughness > 0);
  const [note, setNote] = useState<string | undefined>();
  const [showRef, setShowRef] = useState(false);
  const [busy, setBusy] = useState(false);
  const lastSketch = useRef(sketch);
  // a copy just inserted is selected, but the panel stays on the diagram it was on
  const inserting = useRef(false);
  const editor = useRef<EditorHandle>(null);
  // Auto waits while the code has errors, so half-typed lines aren't drawn
  const hasErrors = useRef(false);
  const autoRef = useRef(auto);
  autoRef.current = auto;
  const onErrors = (e: boolean) => {
    const fixed = hasErrors.current && !e;
    hasErrors.current = e;
    if (fixed && autoRef.current) void run('replace');
  };

  /** Puts the panel on a diagram (null: the board's own code; 'new': a new diagram, starting from `start`). */
  const open = (d: string | null | 'new', start = '') => {
    const s = useStore.getState();
    if (useConversion.getState().conv) clearConversion();
    setErrors([]);
    setNote(undefined);
    if (d === 'new') {
      setFresh(true);
      setDraft(start);
      loaded.current = '';
      s.set({ codeDiagram: null });
      return;
    }
    setFresh(false);
    const c = d ? diagramCode(s.elements, d, s.code) : undefined;
    if (d && c !== undefined) {
      setDraft(c);
      loaded.current = c;
      s.set({ codeDiagram: d });
    } else {
      loaded.current = s.code;
      s.set({ codeDiagram: null });
    }
  };

  /**
   * Shows a drawing converted to code ("Convert to code") as a new diagram's code that isn't drawn:
   * the banner over the editor redraws the drawing from it, or copies it.
   */
  const openConversion = (c: Conversion) => {
    setErrors([]);
    setNote(undefined);
    setFresh(true);
    setDraft(c.code);
    loaded.current = c.code;
    useStore.getState().set({ codeDiagram: null });
    // redrawing needs the icons, which are big: they load while the person reads the code, after the editor
    void loadEditor()
      .catch(() => {})
      .then(loadIcons);
  };
  const conv = useConversion((s) => s.conv);
  const convRef = useRef(conv);
  convRef.current = conv;

  // one run at a time, each reading the panel as it is when it starts: applying by hand while Auto
  // is about to apply too would otherwise draw a new diagram twice
  const queue = useRef<Promise<void>>(Promise.resolve());
  const freshRef = useRef(fresh);
  freshRef.current = fresh;
  const sketchRef = useRef(sketch);
  sketchRef.current = sketch;
  const draw = async (mode: 'replace' | 'insert') => {
    const s = useStore.getState();
    const drawn = textRef.current;
    // the board's own code redraws an older board's diagram, if it has one
    const into = s.codeDiagram ?? (!freshRef.current && diagramIds(s.elements).includes(LEGACY) ? LEGACY : null);
    inserting.current = mode === 'insert';
    try {
      const res = await applyCode(drawn, sketchRef.current, mode, into);
      // drawn as a diagram of its own: the drawing it was converted from stays as it is
      if (res.diagram && useConversion.getState().conv) clearConversion();
      setErrors(res.errors);
      setNote(res.note);
      // from now on the panel edits the diagram it drew
      if (mode === 'replace' && res.diagram) {
        freshRef.current = false;
        setFresh(false);
        // keeping what was typed while it drew, which Auto then draws in turn
        setDraft(textRef.current);
        loaded.current = drawn;
        useStore.getState().set({ codeDiagram: res.diagram });
      }
    } finally {
      inserting.current = false;
    }
  };
  const run = (mode: 'replace' | 'insert' = 'replace') => {
    setBusy(true);
    const next = queue.current.then(() => draw(mode)).catch((e: unknown) => console.error(e));
    queue.current = next;
    // busy until the last queued run is done
    return next.then(() => {
      if (queue.current === next) setBusy(false);
    });
  };

  // opens on the selected diagram, and again when another board opens; code handed over (Help's
  // “Try it”) opens as a new diagram, which Auto then draws
  // (read once, as the panel opens: its effects may run twice, and the second run must open it too)
  const seed = useRef<string | null | undefined>(undefined);
  if (seed.current === undefined) seed.current = useStore.getState().codeSeed;
  const seedBoard = useRef(boardId);
  useEffect(() => {
    if (boardId !== seedBoard.current) seed.current = null;
    const pending = useConversion.getState();
    if (pending.conv && pending.boardId !== boardId) clearConversion();
    if (seed.current === null && pending.conv && pending.boardId === boardId) openConversion(pending.conv);
    else if (seed.current === null) open(pickDiagram());
    else {
      open('new', seed.current);
      if (useStore.getState().codeSeed !== null) set({ codeSeed: null });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [boardId]);

  // code handed over while the panel is already open
  useEffect(
    () =>
      useStore.subscribe((s, prev) => {
        if (s.codeSeed === null || s.codeSeed === prev.codeSeed) return;
        open('new', s.codeSeed);
        s.set({ codeSeed: null });
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  // a drawing converted while the panel is open; once the conversion is let go, its code is as if
  // drawn, so Auto doesn't draw it as a new diagram over the drawing
  useEffect(
    () =>
      useConversion.subscribe((c, prev) => {
        if (c.conv && c.conv !== prev.conv) openConversion(c.conv);
        else if (!c.conv && prev.conv) loaded.current = textRef.current;
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  // selecting a diagram on the board puts the panel on it
  useEffect(
    () =>
      useStore.subscribe((s, prev) => {
        if (s.selectedIds === prev.selectedIds || inserting.current) return;
        const d = selectedDiagram(s.elements, s.selectedIds);
        if (!d) return;
        if (d === LEGACY ? s.codeDiagram !== null || fresh : d !== s.codeDiagram) open(d === LEGACY ? null : d);
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [fresh],
  );

  // the diagram's code changed on the board (undo, Copilot, someone else): show it
  useEffect(() => {
    if (stored === undefined || stored === loaded.current) return;
    setDraft(stored);
    loaded.current = stored;
  }, [stored]);

  // auto-apply on change (debounced); text that was just loaded or drawn isn't drawn again
  useEffect(() => {
    const restyled = lastSketch.current !== sketch;
    lastSketch.current = sketch;
    if (!auto || convRef.current || (!restyled && text === loaded.current)) return;
    const t = setTimeout(() => !hasErrors.current && run('replace'), 600);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text, auto, sketch]);

  return (
    <aside className="side-panel island code-panel">
      <PanelResizer />
      <header>
        <strong>{t('code.title')}</strong>
        {isMermaid(text) && <span className="badge">{isC4(text) ? 'C4' : 'Mermaid'}</span>}
        <div className="spacer" />
        <button className="icon-btn ghost" title={t('convert.fromBoardTip')} aria-label={t('convert.fromBoard')} data-testid="convert-to-code" onClick={() => convertToCode()}>
          <FileCode2 size={16} />
        </button>
        <button className="icon-btn ghost" title={t('code.formatTip', { key: '⇧⌥F' })} aria-label={t('code.format')} onClick={() => editor.current?.format()}>
          <AlignLeft size={16} />
        </button>
        <button className="icon-btn ghost" title={t('code.syntaxReference')} onClick={() => setShowRef(!showRef)}>
          <BookOpen size={16} />
        </button>
        <button className="icon-btn ghost" onClick={() => set({ panel: null })} title={t('common.close')} aria-label={t('common.close')}>
          <X size={16} />
        </button>
      </header>
      <div className="code-toolbar">
        <select
          aria-label={t('code.samples')}
          value=""
          onChange={(e) => {
            const k = e.target.value as SampleKey;
            if (!k) return;
            // the board's own code is replaced, as before; on a diagram of its own, a template starts a new one
            if (own) open('new', SAMPLE_CODE[k]);
            else if (!code.trim() || confirm(t('code.replaceConfirm'))) set({ code: SAMPLE_CODE[k] });
          }}
        >
          <option value="">{t('code.samples')}</option>
          {SAMPLES.map(([k, label]) => (
            <option key={k} value={k}>
              {t(label)}
            </option>
          ))}
        </select>
        <label className="check">
          <input type="checkbox" checked={auto} onChange={(e) => setAuto(e.target.checked)} /> {t('code.auto')}
        </label>
        <label className="check">
          <input type="checkbox" checked={sketch} onChange={(e) => setSketch(e.target.checked)} /> {t('code.sketchy')}
        </label>
      </div>
      {showRef && <pre className="code-ref">{REFERENCE}</pre>}
      {conv && (
        <ConvertBanner
          text={text}
          setText={setText}
          sketch={sketch}
          onErrors={setErrors}
          onReplaced={(diagram, drawn) => {
            freshRef.current = false;
            setFresh(false);
            setDraft(drawn);
            loaded.current = drawn;
            useStore.getState().set({ codeDiagram: diagram });
          }}
        />
      )}
      <Suspense fallback={<CodeEditorSkeleton />}>
        <CodeEditor ref={editor} code={text} onChange={setText} onRun={() => void run('replace')} extraErrors={errors} onErrors={onErrors} placeholder={t('code.placeholder', { example: PLACEHOLDER_EXAMPLE, mermaid: PLACEHOLDER_MERMAID })} />
      </Suspense>
      {note && !errors.length && <div className="code-note">{note}</div>}
      <footer>
        <button className="pill primary" disabled={busy} onClick={() => run('replace')} title={t('code.applyTip', { key: '⌘Enter' })}>
          <Play size={14} /> {t('common.apply')}
        </button>
        <button className="pill" disabled={busy} onClick={() => run('insert')} title={t('code.insertCopyTip')}>
          <Plus size={14} /> {t('code.insertCopy')}
        </button>
        <button className="pill" disabled={busy} aria-pressed={fresh} onClick={() => open('new')} title={t('code.newDiagramTip')}>
          <FilePlus2 size={14} /> {t('code.newDiagram')}
        </button>
      </footer>
      <p className="hint">{t('code.hint')}</p>
    </aside>
  );
}
