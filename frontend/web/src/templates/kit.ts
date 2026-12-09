import type { Point, StyleDefaults, XElement } from '../types';
import { createElement, fitTextElement, newId, normalizeLinear } from '../lib/element';
import { DEFAULT_STYLE } from '../lib/constants';
import { getIcon } from '../icons/registry';

/** Sticky-note colours shared by the whiteboard templates. */
export const STICKY = { yellow: '#fff3bf', orange: '#ffd8a8', red: '#ffc9c9', green: '#d3f9d8', blue: '#d0ebff', purple: '#e5dbff', gray: '#f1f3f5' };

/** Soft fills and matching strokes for diagram boxes. */
export const TINT = {
  blue: ['#1971c2', '#e7f5ff'],
  green: ['#2f9e44', '#ebfbee'],
  orange: ['#e8590c', '#fff4e6'],
  red: ['#e03131', '#fff5f5'],
  purple: ['#6741d9', '#f3f0ff'],
  teal: ['#0c8599', '#e3fafc'],
  yellow: ['#f08c00', '#fff9db'],
  gray: ['#495057', '#f8f9fa'],
} as const satisfies Record<string, readonly [string, string]>;

export interface ShapeOpts {
  bg?: string;
  stroke?: string;
  fontSize?: number;
  strokeWidth?: number;
  strokeStyle?: XElement['strokeStyle'];
  roundness?: boolean;
  textAlign?: XElement['textAlign'];
  verticalAlign?: XElement['verticalAlign'];
  opacity?: number;
  fontFamily?: XElement['fontFamily'];
  icon?: string;
}

/**
 * Element builders for templates and built-in library items. Templates keep their own neutral
 * colours; only the look (sketch or clean) and the font follow the user's style.
 */
export function mk(userStyle: StyleDefaults) {
  const style: StyleDefaults = { ...DEFAULT_STYLE, roughness: userStyle.roughness, fontFamily: userStyle.fontFamily };
  const base = { roughness: style.roughness, fontFamily: style.fontFamily } as const;
  const shape = (type: XElement['type'], x: number, y: number, w: number, h: number, text = '', o: ShapeOpts = {}) => {
    const icon = o.icon ? getIcon(o.icon) : null;
    return createElement(
      type,
      {
        ...base,
        x,
        y,
        width: w,
        height: h,
        text,
        icon,
        backgroundColor: o.bg ?? 'transparent',
        fillStyle: 'solid',
        fontSize: o.fontSize ?? 18,
        strokeColor: o.stroke ?? '#1e1e1e',
        ...(o.strokeWidth !== undefined && { strokeWidth: o.strokeWidth }),
        ...(o.strokeStyle && { strokeStyle: o.strokeStyle }),
        ...(o.roundness !== undefined && { roundness: o.roundness }),
        ...(o.textAlign && { textAlign: o.textAlign }),
        ...(o.verticalAlign && { verticalAlign: o.verticalAlign }),
        ...(o.opacity !== undefined && { opacity: o.opacity }),
        ...(o.fontFamily && { fontFamily: o.fontFamily }),
      },
      style,
    );
  };
  return {
    roughness: style.roughness,
    frame: (x: number, y: number, w: number, h: number, name: string, bg = 'transparent') =>
      createElement('frame', { x, y, width: w, height: h, name, backgroundColor: bg }),
    sticky: (x: number, y: number, text: string, color: string = STICKY.yellow, w = 170, h = 130) =>
      createElement('sticky', { ...base, x, y, width: w, height: h, text, backgroundColor: color, fontSize: 16, textAlign: 'left' }, style),
    text: (x: number, y: number, text: string, fontSize = 20, color = '#1e1e1e', align: XElement['textAlign'] = 'left') =>
      fitTextElement(createElement('text', { ...base, x, y, text, fontSize, strokeColor: color, textAlign: align }, style)),
    /** Text centred on a point. */
    textAt: (cx: number, cy: number, text: string, fontSize = 20, color = '#1e1e1e') => {
      const el = fitTextElement(createElement('text', { ...base, x: 0, y: 0, text, fontSize, strokeColor: color, textAlign: 'center' }, style));
      return { ...el, x: Math.round(cx - el.width / 2), y: Math.round(cy - el.height / 2) };
    },
    box: (x: number, y: number, w: number, h: number, text: string, bg = 'transparent', type: XElement['type'] = 'rectangle', stroke = '#1e1e1e') =>
      shape(type, x, y, w, h, text, { bg, stroke }),
    shape,
    /** A glyph from the icon sets (e.g. `lucide:wifi`), or nothing when it isn't loaded. */
    icon: (x: number, y: number, size: number, id: string, color = '#1e1e1e'): XElement[] => {
      const icon = getIcon(id);
      if (!icon) return [];
      return [createElement('icon', { ...base, x, y, width: size, height: size, icon, strokeColor: color, backgroundColor: 'transparent' }, style)];
    },
    link: (a: XElement, b: XElement, head: 'arrow' | 'none' = 'arrow', stroke = '#495057', text = '', routing: XElement['routing'] = 'straight') => {
      const pa: Point = [a.x + a.width / 2, a.y + a.height / 2];
      const pb: Point = [b.x + b.width / 2, b.y + b.height / 2];
      const el = createElement('arrow', { ...base, strokeColor: stroke, text, fontSize: 14, routing, startArrowhead: 'none', endArrowhead: head, startBinding: { elementId: a.id }, endBinding: { elementId: b.id } }, style);
      return { ...el, ...normalizeLinear(el, [pa, pb]) };
    },
    line: (pts: Point[], stroke = '#868e96', head: 'arrow' | 'none' = 'none', width = 2, strokeStyle: XElement['strokeStyle'] = 'solid') => {
      const el = createElement('arrow', { ...base, strokeColor: stroke, strokeWidth: width, strokeStyle, startArrowhead: 'none', endArrowhead: head }, style);
      return { ...el, ...normalizeLinear(el, pts) };
    },
  };
}

export type Kit = ReturnType<typeof mk>;

/** Puts elements in one group, so they select and move together. */
export function grouped(els: XElement[]): XElement[] {
  const g = newId();
  return els.map((e) => ({ ...e, groupIds: [...e.groupIds, g] }));
}

/** Moves elements by an offset. */
export function moved(els: XElement[], dx: number, dy: number): XElement[] {
  return els.map((e) => ({ ...e, x: e.x + dx, y: e.y + dy }));
}
