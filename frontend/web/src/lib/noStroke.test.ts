import { beforeEach, describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { createElement as h } from 'react';
import type { XElement } from '../types';
import { FALLBACK_INK, NO_STROKE, canHaveNoStroke, createElement } from './element';
import { inkOf, textColorOf } from './textFormat';
import { DEFAULT_STYLE } from './constants';
import { getPaths } from '../render/rough';
import { ElementView } from '../render/ElementView';
import { useStore } from '../store/store';
import { exportSvg } from './export';
import { hitTest } from './geometry';
import { sanitizeElement } from '../collab/validate';
import { CLIP_MIME } from './boardActions';
import { elementsFromText } from './paste';
import { BUILTIN_THEMES as THEMES, recolorElements } from '../themes/themes';
import { convertDrawio } from './drawio';

const markup = (el: XElement) => renderToStaticMarkup(h('svg', null, h(ElementView, { el })));
const shape = (type: XElement['type'], props: Partial<XElement> = {}) => createElement(type, { x: 0, y: 0, width: 160, height: 100, strokeColor: NO_STROKE, ...props });

beforeEach(() => {
  useStore.setState({ elements: [], past: [], future: [], selectedIds: [], editingId: null, viewOnly: false, style: { ...DEFAULT_STYLE } });
});

describe('which elements can have no stroke', () => {
  it('is those whose stroke is an outline, not lines, freehand, icons or text', () => {
    for (const t of ['rectangle', 'ellipse', 'diamond', 'cylinder', 'triangle', 'sticky', 'frame', 'table', 'legend'] as const) expect(canHaveNoStroke(t)).toBe(true);
    for (const t of ['arrow', 'line', 'freedraw', 'icon', 'text', 'image'] as const) expect(canHaveNoStroke(t)).toBe(false);
  });
});

describe('drawing with no stroke', () => {
  const kinds = ['rectangle', 'ellipse', 'diamond', 'cylinder', 'triangle'] as const;
  for (const roughness of [0, 0.5, 1, 2]) {
    it(`leaves no outline on any shape (sloppiness ${roughness}), with or without a fill`, () => {
      for (const type of kinds) {
        for (const fill of [{ backgroundColor: 'transparent' }, { backgroundColor: '#a5d8ff', fillStyle: 'solid' as const }, { backgroundColor: '#a5d8ff', fillStyle: 'hachure' as const }, { backgroundColor: '#a5d8ff', fillStyle: 'cross-hatch' as const }]) {
          const paths = getPaths(shape(type, { roughness, ...fill, id: `${type}-${roughness}-${fill.fillStyle}` }));
          expect(paths.every((p) => p.stroke !== NO_STROKE)).toBe(true);
          // what is left is only the fill: solid areas without a stroke, or hachure lines in the fill colour
          for (const p of paths) expect(p.stroke === 'none' ? !!p.fill : p.stroke === '#a5d8ff').toBe(true);
          if (fill.backgroundColor === 'transparent') expect(paths).toEqual([]);
          else expect(paths.length).toBeGreaterThan(0);
        }
      }
    });
  }

  it('draws no grid on a table, no box on a legend and no border on a frame', () => {
    const table = markup(shape('table'));
    expect(table).not.toMatch(/stroke="transparent"/);
    // the grid's lines and box are drawn with no stroke; a header row keeps its tint
    expect(table.match(/stroke="[^"]*"/g)).toEqual(['stroke="none"', 'stroke="none"']);
    const legend = markup(createElement('legend', { strokeColor: NO_STROKE }));
    expect(legend).toMatch(/stroke="none"[^>]*data-legend-box/);
    const frame = markup(shape('frame', { textColor: '#868e96' }));
    expect(frame).toMatch(/<rect[^>]*stroke="none"/);
    // the frame's name stays readable, in the colour its border had
    expect(frame).toMatch(/<text[^>]*fill="#868e96"[^>]*>Frame</);
  });

  it('lays a sticky note flat: no shadow', () => {
    expect(markup(createElement('sticky', { width: 180, height: 160 }))).toContain('data-sticky-shadow');
    expect(markup(shape('sticky'))).not.toContain('data-sticky-shadow');
  });
});

describe('text on an element with no stroke', () => {
  it('keeps its own text colour, or falls back to ink — never transparent', () => {
    expect(textColorOf(shape('rectangle', { text: 'Hi', textColor: '#e03131' }))).toBe('#e03131');
    expect(textColorOf(shape('rectangle', { text: 'Hi' }))).toBe(FALLBACK_INK);
    expect(textColorOf(createElement('text', { strokeColor: NO_STROKE }))).toBe(FALLBACK_INK);
    expect(inkOf(shape('rectangle', { textColor: '#2f9e44' }))).toBe('#2f9e44');
    expect(inkOf(createElement('rectangle', { strokeColor: '#1971c2' }))).toBe('#1971c2');
    const m = markup(shape('rectangle', { text: 'Label', textColor: '#e03131' }));
    expect(m).toMatch(/<text[^>]*fill="#e03131"/);
  });
});

describe('choosing no stroke in the Style panel', () => {
  const select = (els: XElement[]) => useStore.setState({ elements: els, selectedIds: els.map((e) => e.id) });

  it('takes the outline off and keeps the label in the colour it was', () => {
    const r = createElement('rectangle', { width: 100, height: 60, text: 'A', strokeColor: '#1971c2' });
    select([r]);
    useStore.getState().setStyle({ strokeColor: NO_STROKE });
    const after = useStore.getState().elements[0];
    expect(after.strokeColor).toBe(NO_STROKE);
    expect(after.textColor).toBe('#1971c2');
    expect(textColorOf(after)).toBe('#1971c2');
  });

  it('keeps a label colour the element already had', () => {
    const r = createElement('rectangle', { width: 100, height: 60, text: 'A', strokeColor: '#1971c2', textColor: '#e03131' });
    select([r]);
    useStore.getState().setStyle({ strokeColor: NO_STROKE });
    expect(useStore.getState().elements[0].textColor).toBe('#e03131');
  });

  it('leaves lines, freehand, icons and text in a mixed selection with their stroke', () => {
    const r = createElement('rectangle', { width: 100, height: 60, strokeColor: '#1e1e1e' });
    const a = createElement('arrow', { points: [[0, 0], [50, 0]], strokeColor: '#1e1e1e' });
    const t = createElement('text', { text: 'x', strokeColor: '#1e1e1e' });
    const f = createElement('freedraw', { points: [[0, 0], [5, 5]], strokeColor: '#1e1e1e' });
    select([r, a, t, f]);
    useStore.getState().setStyle({ strokeColor: NO_STROKE });
    const [r2, a2, t2, f2] = useStore.getState().elements;
    expect(r2.strokeColor).toBe(NO_STROKE);
    expect([a2.strokeColor, t2.strokeColor, f2.strokeColor]).toEqual(['#1e1e1e', '#1e1e1e', '#1e1e1e']);
    expect(a2.textColor).toBeUndefined();
  });

  it('is one undo step, and a colour brings the outline back', () => {
    const r = createElement('rectangle', { width: 100, height: 60, strokeColor: '#1971c2' });
    select([r]);
    useStore.getState().setStyle({ strokeColor: NO_STROKE });
    useStore.getState().undo();
    expect(useStore.getState().elements[0].strokeColor).toBe('#1971c2');
    useStore.getState().redo();
    expect(useStore.getState().elements[0].strokeColor).toBe(NO_STROKE);
    useStore.getState().setStyle({ strokeColor: '#e03131' });
    expect(useStore.getState().elements[0].strokeColor).toBe('#e03131');
  });

  it('as the default, draws shapes without an outline but lines and text in the ink it replaced', () => {
    useStore.getState().setStyle({ strokeColor: '#1971c2' });
    useStore.getState().setStyle({ strokeColor: NO_STROKE });
    const style = useStore.getState().style;
    expect(style.textColor).toBe('#1971c2');
    const rect = createElement('rectangle', {}, style);
    expect(rect.strokeColor).toBe(NO_STROKE);
    expect(textColorOf(rect)).toBe('#1971c2');
    for (const type of ['arrow', 'line', 'freedraw', 'text', 'icon'] as const) expect(createElement(type, {}, style).strokeColor).toBe('#1971c2');
    // picking no stroke again doesn't lose the ink
    useStore.getState().setStyle({ strokeColor: NO_STROKE });
    expect(useStore.getState().style.textColor).toBe('#1971c2');
    // a colour clears it
    useStore.getState().setStyle({ strokeColor: '#2f9e44' });
    expect(useStore.getState().style.textColor).toBeUndefined();
  });
});

describe('an element with no stroke and no fill', () => {
  it('can still be picked inside its bounds, and a frame by its edge', () => {
    const r = shape('rectangle', { x: 100, y: 100, backgroundColor: 'transparent' });
    expect(hitTest(r, [180, 150], 6)).toBe(true);
    expect(hitTest(r, [400, 400], 6)).toBe(false);
    const f = shape('frame', { x: 0, y: 0 });
    expect(hitTest(f, [0, 50], 6)).toBe(true);
  });
});

describe('no stroke survives', () => {
  const el = () => shape('rectangle', { text: 'Kept', textColor: '#e03131', backgroundColor: '#a5d8ff', fillStyle: 'solid' });

  it('saving and copy/paste (JSON)', () => {
    const e = el();
    const [back] = elementsFromText(JSON.stringify({ type: CLIP_MIME, elements: [e] }))!;
    expect(back).toMatchObject({ strokeColor: NO_STROKE, textColor: '#e03131' });
  });

  it('collaboration sync', () => {
    const e = el();
    const synced = sanitizeElement(e.id, JSON.parse(JSON.stringify(e)))!;
    expect(synced).toMatchObject({ strokeColor: NO_STROKE, textColor: '#e03131' });
  });

  it('SVG export, with no transparent stroke left over', async () => {
    const { svg } = await exportSvg([el(), shape('table'), shape('frame')], { background: false, dark: false });
    expect(svg).not.toMatch(/stroke="transparent"/);
    expect(svg).toContain('Kept');
  });

  it('a theme change, and a note on a dark theme keeps no stroke', () => {
    const light = THEMES[0];
    const dark = THEMES.find((t) => t.stroke[0] === '#f4f1e8') ?? THEMES[1];
    const [r, s] = recolorElements([el(), shape('sticky')], light, dark);
    expect(r.strokeColor).toBe(NO_STROKE);
    expect(s.strokeColor).toBe(NO_STROKE);
  });

  it('draw.io import: strokeColor=none keeps no outline and the label keeps its font colour', async () => {
    const xml = `<mxfile><diagram><mxGraphModel><root><mxCell id="0"/><mxCell id="1" parent="0"/>
      <mxCell id="a" value="Plain" style="rounded=0;whiteSpace=wrap;html=1;strokeColor=none;fontColor=#ff0000;fillColor=#dae8fc;" vertex="1" parent="1"><mxGeometry x="0" y="0" width="120" height="60" as="geometry"/></mxCell>
    </root></mxGraphModel></diagram></mxfile>`;
    const [page] = await convertDrawio(xml);
    const a = page.elements.find((e) => e.text === 'Plain');
    expect(a).toMatchObject({ strokeColor: NO_STROKE, textColor: '#ff0000' });
  });
});
