import { useLayoutEffect, useRef, type CSSProperties, type FocusEvent, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import type { Mark, MarkStyle } from '../types';
import { normalize, spliceMarks } from '../lib/marks';
import { draw, fieldSel, readField, setFieldSel, type FieldSel } from './runFieldDom';
import { safeLink } from '../lib/safe';
import { t } from '../i18n';
import { IS_MAC } from '../lib/keys';
const linkTip = (url: string) => `${url}\n${t('marks.linkTip', { key: IS_MAC ? '⌘' : 'Ctrl' })}`;

export interface RunFieldProps {
  value: string;
  marks?: Mark[];
  /** Formatting the whole element has (it isn't read back as marks). */
  base?: MarkStyle;
  /** The text was edited in the field: its new text and marks, and the caret. */
  onEdit: (value: string, marks: Mark[] | undefined, sel: FieldSel) => void;
  onKeyDown?: (e: ReactKeyboardEvent<HTMLDivElement>) => void;
  /** The selection moved within the field (or it took the focus). */
  onSel?: (sel: FieldSel) => void;
  onFocus?: (e: FocusEvent<HTMLDivElement>) => void;
  label: string;
  style?: CSSProperties;
  className?: string;
  /** data-block / data-cell, for finding the field again. */
  data: Record<string, string>;
}

/** A field showing formatted text, edited in place: see runFieldDom.ts. */
export function RunField({ value, marks, base, onEdit, onKeyDown, onSel, onFocus, label, style, className, data }: RunFieldProps) {
  const root = useRef<HTMLDivElement>(null);
  const composing = useRef(false);
  // the latest handlers, for the listeners set up once
  const cb = useRef({ onEdit, onSel, base });
  useLayoutEffect(() => {
    cb.current = { onEdit, onSel, base };
  });

  // redraw only when what it shows isn't what it should
  const caret = useRef<FieldSel | null>(null);
  useLayoutEffect(() => {
    const r = root.current;
    if (!r || composing.current) return;
    const want = normalize(marks, value.length);
    const shown = readField(r, base);
    const same = shown.text === value && JSON.stringify(shown.marks ?? null) === JSON.stringify(want ?? null);
    // a trailing newline needs its <br> to show the empty line after it
    const open = !value.endsWith('\n') || (r.lastChild instanceof HTMLElement && r.lastChild.dataset.end !== undefined);
    const next = caret.current;
    caret.current = null;
    if (same && open) {
      if (next) setFieldSel(r, next.start, next.end);
      return;
    }
    const focused = r.ownerDocument.activeElement === r;
    const sel = next ?? (focused ? fieldSel(r) : null);
    draw(r, value, want, linkTip);
    if (focused && sel) setFieldSel(r, Math.min(sel.start, value.length), Math.min(sel.end, value.length));
  });

  /** Puts text in place of the selection without the browser (newlines, pastes), unformatted. */
  const splice = (text: string) => {
    const r = root.current;
    if (!r) return;
    const cur = readField(r, cb.current.base);
    const sel = fieldSel(r) ?? { start: cur.text.length, end: cur.text.length };
    const nextText = cur.text.slice(0, sel.start) + text + cur.text.slice(sel.end);
    const nextMarks = spliceMarks(cur.marks, cur.text.length, sel.start, sel.end - sel.start, text.length);
    const at = sel.start + text.length;
    caret.current = { start: at, end: at };
    cb.current.onEdit(nextText, nextMarks, { start: at, end: at });
  };

  // selection moves while the field has the focus
  useLayoutEffect(() => {
    const doc = root.current?.ownerDocument;
    if (!doc) return;
    const onChange = () => {
      const r = root.current;
      if (!r || doc.activeElement !== r) return;
      const s = fieldSel(r);
      if (s) cb.current.onSel?.(s);
    };
    doc.addEventListener('selectionchange', onChange);
    return () => doc.removeEventListener('selectionchange', onChange);
  }, []);

  const report = () => {
    const r = root.current;
    if (!r) return;
    const { text, marks: m } = readField(r, cb.current.base);
    cb.current.onEdit(text, m, fieldSel(r) ?? { start: text.length, end: text.length });
  };

  return (
    <div
      ref={root}
      className={className}
      {...Object.fromEntries(Object.entries(data).map(([k, v]) => [`data-${k}`, v]))}
      contentEditable="plaintext-only"
      suppressContentEditableWarning
      role="textbox"
      aria-multiline="true"
      aria-label={label}
      spellCheck={false}
      tabIndex={0}
      style={{ whiteSpace: 'pre-wrap', overflowWrap: 'break-word', outline: 'none', minHeight: '1lh', ...style }}
      onInput={() => {
        if (!composing.current) report();
      }}
      onCompositionStart={() => {
        composing.current = true;
      }}
      onCompositionEnd={() => {
        composing.current = false;
        report();
      }}
      onPaste={(e) => {
        // only text comes in, typed as if by hand
        e.preventDefault();
        const text = e.clipboardData.getData('text/plain').replace(/\r\n?/g, '\n');
        if (text) splice(text);
      }}
      onDrop={(e) => e.preventDefault()}
      onClick={(e) => {
        // ⌘-click (Ctrl-click) a link opens it, as on the canvas
        if (!(e.metaKey || e.ctrlKey)) return;
        const href = safeLink((e.target as HTMLElement).closest<HTMLElement>('[data-href]')?.dataset.href);
        if (!href) return;
        e.preventDefault();
        window.open(href, '_blank', 'noopener,noreferrer');
      }}
      onKeyDown={(e) => {
        onKeyDown?.(e);
        // a new line in the text (the browser would make it a block of its own)
        if (!e.defaultPrevented && e.key === 'Enter' && !e.metaKey && !e.ctrlKey && !e.altKey && !e.nativeEvent.isComposing) {
          e.preventDefault();
          splice('\n');
        }
      }}
      onFocus={(e) => {
        const s = fieldSel(e.currentTarget);
        if (s) cb.current.onSel?.(s);
        onFocus?.(e);
      }}
    />
  );
}
