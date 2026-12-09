import { useEffect, useLayoutEffect, useRef } from 'react';
import { useStore, worldToScreen } from '../store/store';
import { FONT_STACKS, LINE_HEIGHT } from '../lib/constants';
import { isLinear } from '../lib/element';
import { arrowLabelLayout, BASELINE, containerLabelLayout, FRAME_LABEL, iconLabelLayout } from '../render/textLayout';
import type { XElement } from '../types';
import { formatKey, textColorOf, textDecorationOf } from '../lib/textFormat';
import { toggleTextFlag } from '../lib/textActions';


const metricsCache = new Map<string, { ascent: number; descent: number }>();

/** Ascent and descent of a font as fractions of its size, as the browser lays out a line of text. */
function fontMetrics(family: string, weight: number) {
  const key = `${weight} ${family}`;
  const cached = metricsCache.get(key);
  if (cached) return cached;
  let m = { ascent: 0.8, descent: 0.2 };
  try {
    const ctx = document.createElement('canvas').getContext('2d');
    if (ctx) {
      ctx.font = `${weight} 100px ${family}`;
      const t = ctx.measureText('Hg');
      if (t.fontBoundingBoxAscent) m = { ascent: t.fontBoundingBoxAscent / 100, descent: t.fontBoundingBoxDescent / 100 };
    }
  } catch {
    /* no canvas (tests): keep the typical values */
  }
  // web fonts may still be loading; only remember metrics from a loaded font
  if (typeof document === 'undefined' || !document.fonts || document.fonts.status === 'loaded') metricsCache.set(key, m);
  return m;
}

export function TextEditor() {
  const editingId = useStore((s) => s.editingId);
  const el = useStore((s) => s.elements.find((e) => e.id === s.editingId));
  const viewport = useStore((s) => s.viewport);
  const theme = useStore((s) => s.theme);
  const ref = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (!editingId) return;
    const t = ref.current;
    if (t) {
      t.focus();
      t.select();
    }
  }, [editingId]);

  useLayoutEffect(() => {
    const t = ref.current;
    if (!t) return;
    t.style.height = '0px';
    t.style.height = `${t.scrollHeight}px`;
  });

  if (!editingId || !el) return null;

  const finish = () => {
    const s = useStore.getState();
    const cur = s.elements.find((e) => e.id === editingId);
    s.set({ editingId: null });
    if (cur && cur.type === 'text' && !cur.text.trim()) s.setElements(s.elements.filter((e) => e.id !== cur.id));
  };

  const onChange = (value: string) => {
    const s = useStore.getState();
    if (el.type === 'frame') s.updateElements([el.id], { name: value });
    else s.updateElements([el.id], { text: value });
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

  // A textarea puts its first baseline at half-leading + ascent below the top; the canvas puts it at
  // BASELINE × font size. Shift the textarea by the difference so the glyphs land on the same pixels.
  const { ascent, descent } = fontMetrics(family, isFrame ? 600 : el.bold ? 700 : 400);
  const shift = (BASELINE - ((LINE_HEIGHT - ascent - descent) / 2 + ascent)) * fontSize;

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

  return (
    <textarea
      ref={ref}
      className="text-editor"
      style={style}
      value={value}
      spellCheck={false}
      onChange={(e) => onChange(e.target.value)}
      onBlur={finish}
      onPointerDown={(e) => e.stopPropagation()}
      onKeyDown={(e) => {
        e.stopPropagation();
        const flag = isFrame ? null : formatKey(e);
        if (flag) {
          e.preventDefault();
          toggleTextFlag(flag);
          return;
        }
        if (e.key === 'Escape' || (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) || (e.key === 'Enter' && el.type === 'frame')) {
          e.preventDefault();
          finish();
        }
      }}
    />
  );
}
