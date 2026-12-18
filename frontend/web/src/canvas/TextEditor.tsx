import { useEffect, useLayoutEffect, useRef } from 'react';
import { useStore, worldToScreen } from '../store/store';
import { FONT_STACKS, LINE_HEIGHT } from '../lib/constants';
import { isLinear } from '../lib/element';
import { arrowLabelLayout, BASELINE, containerLabelLayout, FRAME_LABEL, iconLabelLayout } from '../render/textLayout';
import type { XElement } from '../types';
import { formatKey, isLinkKey, listKey, textColorOf, textDecorationOf } from '../lib/textFormat';
import { toggleTextFlag } from '../lib/textActions';
import { activeRich, canHoldRich, markdownList, para, plainToBlocks } from '../lib/richText';
import { baselineShift, commitBlocks, editToggleList, finishEditing, setCaret, takePendingFocus, type Focus } from './richEditing';
import { EditBar, RichEditor, TableShapeEditor } from './RichEditors';
import { askForLink, formatPlainRange, setPlainSel } from './richFormat';
import { openLegendEditor } from '../ui/legendEditorControl';

/** The editor over the element being edited: plain text, a note's lists and tables, or a table shape's cells. */
export function TextEditor() {
  const editingId = useStore((s) => s.editingId);
  const el = useStore((s) => s.elements.find((e) => e.id === s.editingId));
  const wrap = useRef<HTMLDivElement>(null);

  useEffect(() => () => setCaret(null), [editingId]);
  // a legend's text is edited item by item in the legend editor, not in place
  const legend = el?.type === 'legend';
  useEffect(() => {
    if (legend) openLegendEditor();
  }, [legend, editingId]);

  if (!editingId || !el || legend) return null;
  const kind = el.type === 'table' ? 'table' : activeRich(el) ? 'rich' : 'plain';

  // leaving the editor (and its edit bar) finishes; moving between its fields doesn't
  const onBlur = (e: React.FocusEvent) => {
    const next = e.relatedTarget as Node | null;
    if (next && wrap.current?.contains(next)) return;
    // a paragraph merged away takes the focus with it, and the editor moves it on as it redraws
    window.setTimeout(() => {
      if (wrap.current?.contains(document.activeElement)) return;
      finishEditing(editingId);
    });
  };

  return (
    <div ref={wrap} className="text-edit-layer" style={{ display: 'contents' }} onBlur={onBlur}>
      {kind === 'plain' && <PlainEditor key={el.id} el={el} />}
      {kind === 'rich' && <RichEditor key={el.id} el={el} />}
      {kind === 'table' && <TableShapeEditor key={el.id} el={el} />}
      {(canHoldRich(el) || el.type === 'table') && <EditBar el={el} />}
    </div>
  );
}

function PlainEditor({ el }: { el: XElement }) {
  const viewport = useStore((s) => s.viewport);
  const theme = useStore((s) => s.theme);
  const ref = useRef<HTMLTextAreaElement>(null);
  const taken = useRef<Focus | null | undefined>(undefined);

  useLayoutEffect(() => {
    const t = ref.current;
    if (!t) return;
    t.focus({ preventScroll: true });
    // back from lists to plain text: the caret stays where it was; otherwise the whole text is selected
    // (taken once: a mount run twice, as in development, still finds it)
    if (taken.current === undefined) taken.current = takePendingFocus();
    const f = taken.current;
    if (f?.kind === 'plain') t.setSelectionRange(f.offset, f.end ?? f.offset);
    else if (f?.kind === 'para') {
      // its last formatting taken off, a note is plain text again: the same place in it, a line a paragraph
      const at = t.value.split('\n').slice(0, f.block).reduce((n, line) => n + line.length + 1, 0);
      t.setSelectionRange(at + f.offset, at + (f.end ?? f.offset));
    } else t.select();
    return () => setPlainSel(null);
  }, []);

  useLayoutEffect(() => {
    const t = ref.current;
    if (!t) return;
    t.style.height = '0px';
    t.style.height = `${t.scrollHeight}px`;
  });

  const rich = canHoldRich(el);

  /** A place in the text as a line and how far into it. */
  const lineAt = (value: string, at: number) => {
    const before = value.slice(0, at);
    return { block: before.split('\n').length - 1, offset: at - (before.lastIndexOf('\n') + 1) };
  };
  /** The line the caret is on and how far into it. */
  const caretAt = (t: HTMLTextAreaElement) => lineAt(t.value, t.selectionStart);
  /** The caret, and the selection's end when text is selected (on a later line, endBlock says which). */
  const selAt = (t: HTMLTextAreaElement) => {
    const a = caretAt(t);
    if (t.selectionEnd <= t.selectionStart) return a;
    const b = lineAt(t.value, t.selectionEnd);
    return { ...a, end: b.offset, ...(b.block !== a.block ? { endBlock: b.block } : {}) };
  };

  const onChange = (t: HTMLTextAreaElement) => {
    const value = t.value;
    const s = useStore.getState();
    if (el.type === 'frame') return s.updateElements([el.id], { name: value });
    // "- ", "* " or "1. " typed at the start of a line starts a list there
    if (rich && value.length === el.text.length + 1 && value[t.selectionStart - 1] === ' ') {
      const { block, offset } = caretAt(t);
      const blocks = plainToBlocks(value);
      const line = blocks[block];
      const md = line.t === 'p' ? markdownList(line.text) : null;
      if (md && line.t === 'p' && offset === line.text.length - md.rest.length) {
        blocks[block] = para(md.rest, md.list);
        commitBlocks(el, blocks, { kind: 'para', block, offset: 0 });
        return;
      }
    }
    s.updateElements([el.id], { text: value });
  };

  const z = viewport.zoom;
  const isFrame = el.type === 'frame';
  const family = FONT_STACKS[isFrame ? 'sans' : el.fontFamily];
  const worldSize = isFrame ? FRAME_LABEL.fontSize : el.fontSize;
  const fontSize = worldSize * z;
  const value = isFrame ? (el.name ?? '') : el.text;

  // The text block in the element's own coordinates, from the same layout the canvas draws with:
  // left edge, top of the first line box, width and alignment.
  let box: { x: number; y: number; width: number; align: XElement['textAlign']; minWidth?: number };
  if (el.type === 'text') {
    box = { x: 0, y: 0, width: el.width, align: el.textAlign };
  } else if (isFrame) {
    // the name is placed by its baseline; turn that into the top of its line box
    box = { x: FRAME_LABEL.x, y: FRAME_LABEL.baseline - worldSize * BASELINE, width: Math.max(200 / z, el.width * 0.6), align: 'left' };
  } else if (isLinear(el)) {
    const l = arrowLabelLayout(el);
    box = { x: l.x, y: l.y, width: l.width, align: 'center', minWidth: 160 };
  } else if (el.type === 'icon') {
    box = { ...iconLabelLayout(el), align: 'center' };
  } else {
    box = { ...containerLabelLayout(el), align: el.textAlign };
  }

  const shift = baselineShift(family, isFrame ? 600 : el.bold ? 700 : 400) * fontSize;

  let width = box.width * z;
  let x = box.x * z;
  // room to type past the current width (and a usable box when zoomed far out), grown around the
  // text's alignment so the text that's already there doesn't move
  const extra = Math.max(el.type === 'text' ? fontSize : 0, (box.minWidth ?? 40) - width);
  if (extra) {
    if (box.align === 'center') x -= extra / 2;
    else if (box.align === 'right') x -= extra;
    width += extra;
  }

  // linear elements aren't rotated around their box; everything else is, about its centre
  const rotated = !!el.angle && !isLinear(el);
  const [ox, oy] = worldToScreen(el.x, el.y, viewport);
  const left = ox + x;
  const top = oy + box.y * z + shift;
  const style: React.CSSProperties = {
    left,
    top,
    width,
    fontSize,
    lineHeight: LINE_HEIGHT,
    fontFamily: family,
    fontWeight: isFrame ? 600 : el.bold ? 700 : undefined,
    fontStyle: !isFrame && el.italic ? 'italic' : undefined,
    textDecoration: isFrame ? undefined : textDecorationOf(el),
    color: textColorOf(el) === 'transparent' ? '#1e1e1e' : textColorOf(el),
    textAlign: box.align,
    filter: theme === 'dark' ? 'invert(93%) hue-rotate(180deg)' : undefined,
    transform: rotated ? `rotate(${el.angle}rad)` : undefined,
    transformOrigin: rotated ? `${ox + (el.width * z) / 2 - left}px ${oy + (el.height * z) / 2 - top}px` : undefined,
  };

  const track = (t: HTMLTextAreaElement) => {
    if (!rich) return;
    setCaret(selAt(t));
    setPlainSel({ id: el.id, start: t.selectionStart, end: t.selectionEnd });
  };

  return (
    <textarea
      ref={ref}
      className="text-editor"
      style={style}
      value={value}
      spellCheck={false}
      onChange={(e) => onChange(e.target)}
      onSelect={(e) => track(e.currentTarget)}
      onFocus={(e) => track(e.currentTarget)}
      onPointerDown={(e) => e.stopPropagation()}
      onKeyDown={(e) => {
        e.stopPropagation();
        const flag = isFrame ? null : formatKey(e);
        if (flag) {
          e.preventDefault();
          // a selected part of a note's or text box's text gets the format; otherwise all of it
          const t = e.currentTarget;
          // (all of it selected, as when editing starts, is the whole element)
          const part = t.selectionEnd > t.selectionStart && (t.selectionStart > 0 || t.selectionEnd < t.value.length);
          if (!(rich && part && formatPlainRange(el, t.selectionStart, t.selectionEnd, { flag }))) toggleTextFlag(flag);
          return;
        }
        if (rich && isLinkKey(e)) {
          e.preventDefault();
          track(e.currentTarget);
          askForLink();
          return;
        }
        const list = rich ? listKey(e) : null;
        if (list) {
          e.preventDefault();
          track(e.currentTarget);
          editToggleList(list);
          return;
        }
        if (e.key === 'Escape' || (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) || (e.key === 'Enter' && el.type === 'frame')) {
          e.preventDefault();
          finishEditing(el.id);
        }
      }}
    />
  );
}
