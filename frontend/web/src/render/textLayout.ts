import type { XElement } from '../types';
import { LINE_HEIGHT } from '../lib/constants';
import { wrapText } from '../lib/text';
import { effectiveVAlign } from '../lib/element';
import { arrowLabelSize, polylineLength, polylineMidpoint, renderedPoints } from '../lib/geometry';
import { activeRich } from '../lib/richText';
import { layoutRich, type RichLayout } from './richLayout';

/**
 * Where text sits on the canvas, in the element's own coordinates. The SVG renderer and the
 * on-canvas text editor both use these, so the editor opens exactly over the text it replaces.
 */

/** The first line's baseline sits this far below the top of its line box (SVG text is placed by baseline). */
export const BASELINE = 0.95;

/** Frame names: drawn above the frame's top-left corner. */
export const FRAME_LABEL = { x: 4, baseline: -8, fontSize: 14 } as const;

export interface TextBox {
  /** Left of the text block and the top of its first line box. */
  x: number;
  y: number;
  width: number;
  lines: string[];
}

/** Label inside a shape, sticky note or cylinder, with the icon above it when the shape has one. */
export function containerLabelLayout(el: XElement): TextBox & { iconSize: number; iconY: number; rich: RichLayout | null } {
  const pad = el.type === 'sticky' ? 16 : 10;
  const icon = el.icon && el.type !== 'icon' ? el.icon : null;
  const iconSize = icon ? Math.min(36, Math.max(16, el.height * 0.4)) : 0;
  const inset = el.type === 'diamond' ? el.width * 0.18 : el.type === 'ellipse' ? el.width * 0.12 : el.type === 'triangle' ? el.width * 0.2 : 0;
  const width = el.width - pad * 2 - inset * 2;
  // a note with lists or tables lays those out instead of plain lines
  const blocks = activeRich(el);
  const rich = blocks ? layoutRich(blocks, el, width) : null;
  const lines = !rich && el.text ? wrapText(el.text, el.fontSize, el.fontFamily, width, el) : [];
  const textH = rich ? rich.height : lines.length * el.fontSize * LINE_HEIGHT;
  const gap = icon && (lines.length || rich) ? 6 : 0;
  const contentH = iconSize + gap + textH;
  // a cylinder's lid takes room at the top; a triangle is wide enough for a label only below its middle
  const cylOffset = el.type === 'cylinder' ? Math.min(el.height * 0.15, 18) / 2 : el.type === 'triangle' ? el.height * 0.12 : 0;
  const va = effectiveVAlign(el);
  const top = va === 'top' ? pad + (el.type === 'triangle' ? el.height * 0.4 : cylOffset * 2) : va === 'bottom' ? el.height - pad - contentH : (el.height - contentH) / 2 + cylOffset;
  return { x: pad + inset, y: top + iconSize + gap, width, lines, iconSize, iconY: top, rich };
}

/** Label under an icon element. */
export function iconLabelLayout(el: XElement): TextBox {
  return { x: -40, y: el.height + 6, width: el.width + 80, lines: el.text.split('\n') };
}

/** Label on an arrow or line: its background box, centred on the middle of the line (or beside a short one). */
export function arrowLabelLayout(el: XElement): TextBox & { cx: number; boxY: number; boxW: number; boxH: number } {
  const pts = renderedPoints(el);
  const { width: w, height: h } = arrowLabelSize(el.text, el.fontSize, LINE_HEIGHT);
  let [mx, my] = polylineMidpoint(pts);
  // a label wider than its arrow would hide the whole line and arrowhead: put it beside the line instead
  if (polylineLength(pts) < w + 28) {
    const dx = pts[pts.length - 1][0] - pts[0][0];
    const dy = pts[pts.length - 1][1] - pts[0][1];
    if (Math.abs(dx) >= Math.abs(dy)) my -= h / 2 + 4;
    else mx += w / 2 + 6;
  }
  return { x: mx - w / 2, y: my - h / 2 + 2, width: w, lines: el.text.split('\n'), cx: mx, boxY: my - h / 2, boxW: w, boxH: h };
}
