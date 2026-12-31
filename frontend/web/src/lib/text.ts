import { FONT_STACKS, LINE_HEIGHT } from './constants';
import type { FontFamily } from '../types';

/** Anything that measures text like a 2D canvas context: the browser's, or a server-side canvas. */
export interface TextMeasureContext {
  font: string;
  measureText(text: string): { width: number };
}

let ctx: TextMeasureContext | null = null;
function getCtx(): TextMeasureContext {
  if (!ctx) {
    const c = document.createElement('canvas').getContext('2d')!;
    // exact letter widths: Chrome on Linux otherwise rounds each letter to a whole pixel, so the same
    // board would get other sizes there than on a Mac or from the diagram engine
    c.textRendering = 'geometricPrecision';
    ctx = c;
  }
  return ctx;
}

/**
 * Measures text with another canvas. The diagram engine service (workers/diagram-engine) runs this
 * code in Node, where there is no DOM, and measures with a server-side canvas that has the app's
 * fonts, so diagrams lay out as they do in the browser.
 */
export function setTextMeasureContext(c: TextMeasureContext) {
  ctx = c;
}

/** Bold and italic change how wide text is; underline and strikethrough don't. */
export interface FontVariant {
  bold?: boolean;
  italic?: boolean;
}

export function fontString(size: number, family: FontFamily, variant?: FontVariant) {
  return `${variant?.italic ? 'italic ' : ''}${variant?.bold ? '700 ' : ''}${size}px ${FONT_STACKS[family]}`;
}

export function measureLine(text: string, size: number, family: FontFamily, variant?: FontVariant) {
  const c = getCtx();
  c.font = fontString(size, family, variant);
  return c.measureText(text).width;
}

/** Measures multi-line text without wrapping. */
export function measureText(text: string, size: number, family: FontFamily, variant?: FontVariant) {
  const lines = text.split('\n');
  const width = Math.max(...lines.map((l) => measureLine(l || ' ', size, family, variant)));
  return { width: Math.ceil(width) + 4, height: Math.ceil(lines.length * size * LINE_HEIGHT) };
}

/** Wraps text to fit maxWidth; respects explicit newlines. */
export function wrapText(text: string, size: number, family: FontFamily, maxWidth: number, variant?: FontVariant): string[] {
  if (!text) return [];
  const out: string[] = [];
  for (const para of text.split('\n')) {
    if (maxWidth <= 0) {
      out.push(para);
      continue;
    }
    const words = para.split(/(\s+)/);
    let line = '';
    for (const w of words) {
      const candidate = line + w;
      if (line && measureLine(candidate.trimEnd(), size, family, variant) > maxWidth) {
        out.push(line.trimEnd());
        line = w.trimStart();
        // hard-break very long words
        while (line && measureLine(line, size, family, variant) > maxWidth && line.length > 1) {
          let i = line.length;
          while (i > 1 && measureLine(line.slice(0, i), size, family, variant) > maxWidth) i--;
          out.push(line.slice(0, i));
          line = line.slice(i);
        }
      } else {
        line = candidate;
      }
    }
    out.push(line.trimEnd());
  }
  return out;
}
