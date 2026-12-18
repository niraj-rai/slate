import type { Mark, MarkStyle } from '../types';

/**
 * Formatting on part of a paragraph or cell: bold, italic, underline, strikethrough, colour,
 * highlight and links, kept as ranges over its text ({ from, to, ...style }). The text itself stays a plain
 * string, so everything that reads text still works, and text without marks has none stored.
 *
 * Marks are kept normalised: sorted, not overlapping, no empty ranges, neighbours with the same
 * style merged. Every function here returns them that way.
 */

export type MarkFlag = 'b' | 'i' | 'u' | 's';
export const MARK_FLAGS: MarkFlag[] = ['b', 'i', 'u', 's'];
const KEYS: (keyof MarkStyle)[] = ['b', 'i', 'u', 's', 'color', 'hl', 'href'];

const clean = (s: MarkStyle): MarkStyle => {
  const out: MarkStyle = {};
  for (const k of KEYS) if (s[k]) (out as Record<string, unknown>)[k] = s[k];
  return out;
};
const same = (a: MarkStyle, b: MarkStyle) => KEYS.every((k) => (a[k] ?? undefined) === (b[k] ?? undefined));
const empty = (s: MarkStyle) => KEYS.every((k) => !s[k]);

/** A style per character of a text `len` long (undefined: unformatted). */
export function expand(marks: Mark[] | undefined, len: number): (MarkStyle | undefined)[] {
  const out: (MarkStyle | undefined)[] = new Array(len).fill(undefined);
  for (const m of marks ?? []) {
    const style = clean(m);
    for (let i = Math.max(0, m.from); i < Math.min(len, m.to); i++) out[i] = { ...out[i], ...style };
  }
  return out;
}

/** Characters' styles back into normalised marks; none at all as undefined. */
export function compress(chars: (MarkStyle | undefined)[]): Mark[] | undefined {
  const out: Mark[] = [];
  chars.forEach((c, i) => {
    if (!c || empty(c)) return;
    const last = out[out.length - 1];
    if (last && last.to === i && same(last, c)) last.to = i + 1;
    else out.push({ from: i, to: i + 1, ...clean(c) });
  });
  return out.length ? out : undefined;
}

export const normalize = (marks: Mark[] | undefined, len: number) => compress(expand(marks, len));

/** The marks of text[from, to), moved to start at 0. */
export const sliceMarks = (marks: Mark[] | undefined, len: number, from: number, to: number) => compress(expand(marks, len).slice(from, to));

/** Marks of a + b, for text a (aLen long) followed by text b. */
export const concatMarks = (a: Mark[] | undefined, aLen: number, b: Mark[] | undefined, bLen: number) => compress([...expand(a, aLen), ...expand(b, bLen)]);

/** Marks after `count` characters at `at` are replaced by `insert` (unformatted). */
export function spliceMarks(marks: Mark[] | undefined, len: number, at: number, count: number, insert: number): Mark[] | undefined {
  const chars = expand(marks, len);
  chars.splice(at, count, ...new Array(insert).fill(undefined));
  return compress(chars);
}

/** Whether every character of [from, to) has the flag (`base`: the whole element has it already). */
export function rangeHas(marks: Mark[] | undefined, len: number, from: number, to: number, flag: MarkFlag, base = false): boolean {
  if (to <= from) return false;
  const chars = expand(marks, len);
  for (let i = from; i < to; i++) if (!(base || chars[i]?.[flag])) return false;
  return true;
}

/** Sets (or clears, with undefined/false) one style key on [from, to). */
export function setMark<K extends keyof MarkStyle>(marks: Mark[] | undefined, len: number, from: number, to: number, key: K, value: MarkStyle[K] | undefined): Mark[] | undefined {
  const chars = expand(marks, len);
  for (let i = Math.max(0, from); i < Math.min(len, to); i++) {
    const c: MarkStyle = { ...chars[i] };
    if (value) (c as Record<string, unknown>)[key] = value;
    else delete c[key];
    chars[i] = c;
  }
  return compress(chars);
}

/** The value one style key has everywhere in [from, to), or undefined when it isn't the same throughout. */
export function rangeValue(marks: Mark[] | undefined, len: number, from: number, to: number, key: 'color' | 'hl' | 'href'): string | undefined {
  const chars = expand(marks, len).slice(from, to);
  const first = chars[0]?.[key];
  return chars.every((c) => c?.[key] === first) ? first : undefined;
}

/** Runs of a line: the text cut where its style changes, each with its style (empty when unformatted). */
export function runs(text: string, marks: Mark[] | undefined): { text: string; from: number; style: MarkStyle }[] {
  if (!marks?.length) return [{ text, from: 0, style: {} }];
  const chars = expand(marks, text.length);
  const out: { text: string; from: number; style: MarkStyle }[] = [];
  for (let i = 0; i < text.length; i++) {
    const style = chars[i] ?? {};
    const last = out[out.length - 1];
    if (last && same(last.style, style)) last.text += text[i];
    else out.push({ text: text[i], from: i, style });
  }
  return out.length ? out : [{ text: '', from: 0, style: {} }];
}

/** Colours a mark may hold: #rgb, #rrggbb or #rrggbbaa. */
export const MARK_COLOR = /^#[0-9a-f]{3}([0-9a-f]{3}([0-9a-f]{2})?)?$/i;

/** Links' text colour, when the text has no colour of its own. */
export const LINK_COLOR = '#1971c2';

/** The longest link address kept. */
export const MAX_HREF = 2048;

/** Links a mark may hold: web and mail addresses only, never `javascript:` and the like. */
export const isMarkHref = (v: unknown): v is string => typeof v === 'string' && v.length <= MAX_HREF && /^(https?:\/\/|mailto:)\S/i.test(v) && !/[\s<>"]/.test(v);

/**
 * What someone typed as a link, as an address a mark can hold: "example.com" becomes
 * https://example.com, "ana@example.com" a mailto: link. Undefined when it can't be one
 * (empty, or another kind of address such as javascript:).
 */
export function cleanHref(input: string): string | undefined {
  const v = input.trim();
  if (!v) return undefined;
  let url: string;
  if (/^(https?:\/\/|mailto:)/i.test(v)) url = v;
  else if (/^[a-z][a-z0-9+.-]*:/i.test(v) && !/^[^:/]+:\d/.test(v)) return undefined;
  else if (/^[^\s/@]+@[^\s/@]+\.[^\s/@]+$/.test(v)) url = `mailto:${v}`;
  else url = `https://${v.replace(/^\/+/, '')}`;
  return isMarkHref(url) ? url : undefined;
}

/** The link around `offset` (the character after it, or before it at a link's end): its range and address. */
export function linkAt(marks: Mark[] | undefined, offset: number): { from: number; to: number; href: string } | null {
  for (const m of marks ?? []) if (m.href && m.from <= offset && offset <= m.to) return linkRun(marks!, m);
  return null;
}

// neighbouring marks with the same link but other formatting are one link
function linkRun(marks: Mark[], m: Mark) {
  let from = m.from;
  let to = m.to;
  for (;;) {
    const before = marks.find((x) => x.to === from && x.href === m.href);
    if (!before) break;
    from = before.from;
  }
  for (;;) {
    const after = marks.find((x) => x.from === to && x.href === m.href);
    if (!after) break;
    to = after.to;
  }
  return { from, to, href: m.href! };
}
