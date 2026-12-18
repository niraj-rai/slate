import type { Mark, MarkStyle } from '../types';
import { compress, isMarkHref, LINK_COLOR, runs } from '../lib/marks';

/**
 * The page side of RunField, a text field that shows formatting on parts of its text: a
 * contentEditable element standing in for a textarea. It is uncontrolled while typing (what's typed is read back from the page and
 * reported through onEdit), and redrawn from `value` and `marks` only when they differ from what
 * it shows, keeping the caret where it was. Pasted text arrives plain.
 *
 * Text and caret offsets count characters the way a textarea's value does, "\n" included.
 */

/** Where the selection is in a field, in characters. */
export interface FieldSel {
  start: number;
  end: number;
}

const BLOCK = /^(DIV|P|LI)$/;

/** The field's text, and each character's formatting, read from what it shows. */
export function readField(root: HTMLElement, base: MarkStyle = {}): { text: string; marks: Mark[] | undefined } {
  let text = '';
  const chars: (MarkStyle | undefined)[] = [];
  const walk = (node: Node, style: MarkStyle) => {
    node.childNodes.forEach((n, idx) => {
      if (n.nodeType === Node.TEXT_NODE) {
        const s = n.nodeValue ?? '';
        text += s;
        for (let k = 0; k < s.length; k++) chars.push(style);
      } else if (n instanceof HTMLElement) {
        if (n.tagName === 'BR') {
          // the last <br> only keeps an empty last line open
          if (n.dataset.end !== undefined || (idx === node.childNodes.length - 1 && node === root)) return;
          text += '\n';
          chars.push(undefined);
          return;
        }
        if (BLOCK.test(n.tagName) && text && !text.endsWith('\n')) {
          // a line the browser made a block of
          text += '\n';
          chars.push(undefined);
        }
        walk(n, { ...style, ...styleOf(n, base) });
      }
    });
  };
  walk(root, {});
  return { text, marks: compress(chars) };
}

function styleOf(n: HTMLElement, base: MarkStyle): MarkStyle {
  const s: MarkStyle = {};
  const st = n.style;
  const weight = st.fontWeight;
  if (n.dataset.b !== undefined || n.tagName === 'B' || n.tagName === 'STRONG' || weight === 'bold' || Number(weight) >= 600) s.b = true;
  if (n.dataset.i !== undefined || n.tagName === 'I' || n.tagName === 'EM' || st.fontStyle === 'italic') s.i = true;
  const deco = `${st.textDecoration} ${st.textDecorationLine}`;
  // (a link's own underline isn't underlined text)
  if (n.dataset.u !== undefined || n.tagName === 'U' || (deco.includes('underline') && n.dataset.href === undefined)) s.u = true;
  if (n.dataset.s !== undefined || n.tagName === 'S' || n.tagName === 'STRIKE' || deco.includes('line-through')) s.s = true;
  // a link's own blue isn't a colour of its text
  const color = n.dataset.color ?? (n.dataset.href !== undefined ? undefined : hex(st.color));
  if (color) s.color = color;
  const hl = n.dataset.hl ?? hex(st.backgroundColor);
  if (hl) s.hl = hl;
  const href = n.dataset.href;
  if (isMarkHref(href)) s.href = href;
  // what the whole element has already isn't the text's own formatting
  for (const k of ['b', 'i', 'u', 's'] as const) if (base[k]) delete s[k];
  return s;
}

/** A CSS colour as #rrggbb(aa); undefined when there isn't one. */
function hex(css: string): string | undefined {
  const m = /^rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)$/.exec(css.trim());
  if (!m) return /^#[0-9a-f]{3,8}$/i.test(css) ? css : undefined;
  const a = m[4] === undefined ? 1 : Number(m[4]);
  if (a === 0) return undefined;
  const h = (v: number) => v.toString(16).padStart(2, '0');
  return `#${h(+m[1])}${h(+m[2])}${h(+m[3])}${a < 1 ? h(Math.round(a * 255)) : ''}`;
}

/** Draws text and its marks into the field (`linkTip`: the tooltip on links, the address put in for {url}). */
export function draw(root: HTMLElement, text: string, marks: Mark[] | undefined, linkTip?: (url: string) => string) {
  root.textContent = '';
  for (const r of runs(text, marks)) {
    if (!r.text) continue;
    const st = r.style;
    if (!st.b && !st.i && !st.u && !st.s && !st.color && !st.hl && !st.href) {
      root.appendChild(document.createTextNode(r.text));
      continue;
    }
    const span = document.createElement('span');
    if (st.b) {
      span.dataset.b = '';
      span.style.fontWeight = '700';
    }
    if (st.i) {
      span.dataset.i = '';
      span.style.fontStyle = 'italic';
    }
    const deco = [(st.u || st.href) && 'underline', st.s && 'line-through'].filter(Boolean).join(' ');
    if (st.u) span.dataset.u = '';
    if (st.s) span.dataset.s = '';
    if (deco) span.style.textDecorationLine = deco;
    if (st.color) {
      span.dataset.color = st.color;
      span.style.color = st.color;
    }
    if (st.hl) {
      span.dataset.hl = st.hl;
      span.style.backgroundColor = st.hl;
    }
    if (st.href) {
      span.dataset.href = st.href;
      if (!st.color) span.style.color = LINK_COLOR;
      span.title = linkTip ? linkTip(st.href) : st.href;
    }
    span.textContent = r.text;
    root.appendChild(span);
  }
  // an empty last line needs something to stand on
  if (!text || text.endsWith('\n')) {
    const br = document.createElement('br');
    br.dataset.end = '';
    root.appendChild(br);
  }
}

/** Characters before (node, offset) within root, counted as readField counts them. */
export function offsetOf(root: HTMLElement, node: Node, offset: number): number {
  let count = 0;
  let done = false;
  const visit = (n: Node, idx: number, parent: Node): void => {
    if (done) return;
    if (n.nodeType === Node.TEXT_NODE) {
      count += (n.nodeValue ?? '').length;
      return;
    }
    if (!(n instanceof HTMLElement)) return;
    if (n.tagName === 'BR') {
      if (!(n.dataset.end !== undefined || (idx === parent.childNodes.length - 1 && parent === root))) count += 1;
      return;
    }
    if (BLOCK.test(n.tagName) && count > 0) count += 1;
    walkTo(n);
  };
  const walkTo = (n: Node) => {
    for (let k = 0; k < n.childNodes.length; k++) {
      if (done) return;
      const c = n.childNodes[k];
      if (n === node && k === offset) {
        done = true;
        return;
      }
      if (c === node && c.nodeType === Node.TEXT_NODE) {
        count += offset;
        done = true;
        return;
      }
      visit(c, k, n);
      if (c === node) {
        done = true;
        return;
      }
    }
  };
  if (node === root && offset === 0) return 0;
  walkTo(root);
  return count;
}

/** The selection within a field, or null when it isn't in it. */
export function fieldSel(root: HTMLElement): FieldSel | null {
  const sel = root.ownerDocument.getSelection();
  if (!sel || !sel.rangeCount) return null;
  const r = sel.getRangeAt(0);
  if (!root.contains(r.startContainer) || !root.contains(r.endContainer)) return null;
  const a = offsetOf(root, r.startContainer, r.startOffset);
  const b = offsetOf(root, r.endContainer, r.endOffset);
  return { start: Math.min(a, b), end: Math.max(a, b) };
}

/** The node and offset at character `at` of a field drawn by draw(). */
export function pointAt(root: HTMLElement, at: number): [Node, number] {
  let left = at;
  for (let k = 0; k < root.childNodes.length; k++) {
    const n = root.childNodes[k];
    const t = n.nodeType === Node.TEXT_NODE ? n : n.firstChild;
    if (t && t.nodeType === Node.TEXT_NODE) {
      const len = (t.nodeValue ?? '').length;
      if (left <= len) {
        // at a run's end, stay in it unless the next run starts here (typing carries the run on)
        return [t, left];
      }
      left -= len;
    }
  }
  return [root, root.childNodes.length - (root.lastChild instanceof HTMLBRElement ? 1 : 0)];
}

/** Selects [start, end) of a field. */
export function setFieldSel(root: HTMLElement, start: number, end = start) {
  const sel = root.ownerDocument.getSelection();
  if (!sel) return;
  const range = root.ownerDocument.createRange();
  const [sn, so] = pointAt(root, start);
  const [en, eo] = end === start ? [sn, so] : pointAt(root, end);
  range.setStart(sn, so);
  range.setEnd(en, eo);
  sel.removeAllRanges();
  sel.addRange(range);
}

export const fieldText = (root: HTMLElement) => readField(root).text;

