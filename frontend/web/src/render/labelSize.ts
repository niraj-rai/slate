import type { XElement } from '../types';
import { LINE_HEIGHT } from '../lib/constants';
import { wrapText } from '../lib/text';
import { activeRich } from '../lib/richText';
import { layoutRich, type RichLayout } from './richLayout';

/** Room between a container's edge and its label: notes get more. */
export const labelPad = (el: XElement) => (el.type === 'sticky' ? 16 : 10);

/**
 * What a shape's or note's label takes up: its icon, the gap under it, and its lines or lists and
 * tables, wrapped to the room the container leaves. Where it sits is up to containerLabelLayout.
 */
export function labelContent(el: XElement) {
  const pad = labelPad(el);
  const icon = el.icon && el.type !== 'icon' ? el.icon : null;
  const iconSize = icon ? Math.min(36, Math.max(16, el.height * 0.4)) : 0;
  const inset = el.type === 'diamond' ? el.width * 0.18 : el.type === 'ellipse' ? el.width * 0.12 : el.type === 'triangle' ? el.width * 0.2 : 0;
  const width = el.width - pad * 2 - inset * 2;
  // a note with lists or tables lays those out instead of plain lines
  const blocks = activeRich(el);
  const rich: RichLayout | null = blocks ? layoutRich(blocks, el, width) : null;
  const lines = !rich && el.text ? wrapText(el.text, el.fontSize, el.fontFamily, width, el) : [];
  const textH = rich ? rich.height : lines.length * el.fontSize * LINE_HEIGHT;
  const gap = icon && (lines.length || rich) ? 6 : 0;
  return { pad, inset, width, iconSize, gap, rich, lines, height: iconSize + gap + textH };
}

/** A note grows taller when what it holds no longer fits; it never shrinks on its own. */
export function fitNote(el: XElement): XElement {
  const need = Math.ceil(labelContent(el).height + labelPad(el) * 2);
  return need > el.height ? { ...el, height: need } : el;
}
