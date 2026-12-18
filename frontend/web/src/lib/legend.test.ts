import { describe, expect, it } from 'vitest';
import { createElement, fitTextElement } from './element';
import { addItem, generateLegendItems, legendItem, legendToPlain, moveItem, newLegendData, removeItem, updateItem, usableLegend } from './legend';
import { fitLegend, legendItemAt, legendLayout } from '../render/legendLayout';
import { legendData, sanitizeElement } from '../collab/validate';
import { BUILTIN_THEMES as THEMES, recolorElements } from '../themes/themes';
import type { LegendData, XElement } from '../types';

const shape = (type: XElement['type'], props: Partial<XElement> = {}) => createElement(type, { width: 100, height: 60, ...props });

describe('generating a legend from a diagram', () => {
  it('makes one item per kind of shape and colour, most used first, with examples of its labels', () => {
    const els = [
      shape('rectangle', { backgroundColor: '#a5d8ff', strokeColor: '#1971c2', text: 'Login' }),
      shape('rectangle', { backgroundColor: '#a5d8ff', strokeColor: '#1971c2', text: 'Signup' }),
      shape('diamond', { backgroundColor: '#ffec99', strokeColor: '#e8590c', text: 'Valid?' }),
      shape('rectangle', { backgroundColor: '#a5d8ff', strokeColor: '#1971c2', text: 'Home' }),
    ];
    const items = generateLegendItems(els);
    expect(items.map((i) => i.marker)).toEqual(['rectangle', 'diamond']);
    expect(items[0]).toMatchObject({ fill: '#a5d8ff', stroke: '#1971c2', name: 'Rectangle' });
    expect(items[0].desc).toContain('Login, Signup, Home');
  });

  it('tells shapes of one kind apart by colour alone', () => {
    const items = generateLegendItems([shape('ellipse', { backgroundColor: '#ffc9c9' }), shape('ellipse', { backgroundColor: '#b2f2bb' }), shape('ellipse', { backgroundColor: '#ffc9c9' })]);
    expect(items.map((i) => [i.marker, i.fill])).toEqual([
      ['swatch', '#ffc9c9'],
      ['swatch', '#b2f2bb'],
    ]);
    // the same name twice is numbered
    expect(items.map((i) => i.name)).toEqual(['Colour 1', 'Colour 2']);
  });

  it('makes items for line styles, with or without arrowheads, and for icons', () => {
    const els = [
      createElement('arrow', { strokeStyle: 'dashed', endArrowhead: 'arrow', points: [[0, 0], [50, 0]] }),
      createElement('line', { strokeStyle: 'solid', points: [[0, 0], [50, 0]] }),
      createElement('icon', { icon: { id: 'lucide:server', viewBox: '0 0 24 24', mode: 'stroke', nodes: [] }, text: 'API' }),
    ];
    const items = generateLegendItems(els);
    expect(items.map((i) => [i.marker, i.dash, i.head, i.name])).toEqual([
      ['line', 'dashed', true, 'Dashed arrow'],
      ['line', 'solid', false, 'Line'],
      ['icon', undefined, undefined, 'Server'],
    ]);
  });

  it('caps the number of items and makes none from an empty board', () => {
    const many = Array.from({ length: 30 }, (_, i) => shape(i % 2 ? 'rectangle' : 'diamond', { backgroundColor: `#0000${(i + 10).toString(16).padStart(2, '0')}` }));
    expect(generateLegendItems(many)).toHaveLength(12);
    expect(generateLegendItems([])).toEqual([]);
  });
});

describe('editing a legend', () => {
  const d = newLegendData([legendItem('swatch', 'A'), legendItem('dot', 'B'), legendItem('line', 'C')]);
  const [a, b, c] = d.items;

  it('adds, removes, updates and reorders items', () => {
    expect(addItem(d).items).toHaveLength(4);
    expect(removeItem(d, b.id).items.map((i) => i.name)).toEqual(['A', 'C']);
    expect(updateItem(d, a.id, { name: 'Alpha', desc: 'first' }).items[0]).toMatchObject({ name: 'Alpha', desc: 'first' });
    expect(moveItem(d, c.id, -1).items.map((i) => i.name)).toEqual(['A', 'C', 'B']);
    expect(moveItem(d, a.id, -1)).toBe(d);
    expect(moveItem(d, c.id, 1)).toBe(d);
  });

  it('keeps its text in step: title, then names, with descriptions when detailed', () => {
    const x = updateItem(d, a.id, { desc: 'first' });
    expect(legendToPlain(x)).toBe('Legend\nA\nB\nC');
    expect(legendToPlain({ ...x, detail: 'detailed', title: undefined })).toBe('A: first\nB\nC');
  });

  it('reads anything a file holds as a usable legend', () => {
    expect(usableLegend(undefined).items).toEqual([]);
    expect(usableLegend({ items: [{ id: 'x', marker: 'nope', name: 'x' }, a] } as unknown as LegendData).items).toEqual([a]);
  });
});

describe('legend layout', () => {
  const el = (over: Partial<LegendData> = {}) => createElement('legend', { legend: newLegendData([legendItem('swatch', 'One', { desc: 'The first thing' }), legendItem('line', 'Two'), legendItem('diamond', 'Three')], over) });

  it('sizes a new legend to its content', () => {
    const e = el();
    const l = legendLayout(e);
    expect(e.width).toBeGreaterThan(0);
    expect(e.height).toBe(l.height);
    expect(e.text).toBe('Legend\nOne\nTwo\nThree');
  });

  it('stacks items vertically with their names lined up, or runs them side by side', () => {
    const v = legendLayout(el());
    expect(new Set(v.items.map((i) => i.tx)).size).toBe(1);
    expect(v.items[1].y).toBeGreaterThan(v.items[0].y);
    const hEl = el({ layout: 'horizontal' });
    const h = legendLayout(hEl, 2000);
    expect(new Set(h.items.map((i) => i.y)).size).toBe(1);
    expect(h.items[1].x).toBeGreaterThan(h.items[0].x);
    // narrow, side by side items wrap onto more rows
    const narrow = legendLayout(hEl, 120);
    expect(new Set(narrow.items.map((i) => i.y)).size).toBeGreaterThan(1);
  });

  it('shows descriptions only when detailed, and grows to fit them', () => {
    expect(legendLayout(el()).items[0].desc).toEqual([]);
    const d = el({ detail: 'detailed' });
    expect(legendLayout(d).items[0].desc.join(' ')).toBe('The first thing');
    expect(fitTextElement({ ...el(), legend: d.legend }).height).toBeGreaterThan(el().height);
  });

  it('finds the item under a point', () => {
    const e = { ...el(), x: 100, y: 50 };
    const l = legendLayout(e);
    const it2 = l.items[1];
    expect(legendItemAt(e, [100 + it2.tx + 2, 50 + it2.y + 4])).toBe(it2.item.id);
    expect(legendItemAt(e, [0, 0])).toBeNull();
  });

  it('keeps no less than a minimum width when resized', () => {
    const e = fitLegend({ ...el(), width: 10 });
    expect(e.width).toBeGreaterThanOrEqual(e.fontSize * 6);
  });
});

describe('legends from others in a live session', () => {
  it('rebuilds items field by field and drops ones that cannot be shown', () => {
    const raw = {
      items: [
        { id: 'a1', marker: 'line', name: 'Async', dash: 'dashed', head: true, stroke: '#1971c2', extra: 'x' },
        { id: 'bad id!', marker: 'dot', name: 'x' },
        { id: 'b2', marker: 'blob', name: 'x' },
        { id: 'c3', marker: 'icon', name: 'Icon', icon: { id: 'lucide:star', viewBox: '0 0 24 24', mode: 'stroke', nodes: [['path', { d: 'M0 0' }]] } },
      ],
      title: 'Key',
      layout: 'horizontal',
      detail: 'detailed',
      boxed: false,
    };
    const d = legendData(raw)!;
    expect(d.items.map((i) => i.id)).toEqual(['a1', 'c3']);
    expect(d.items[0]).toEqual({ id: 'a1', marker: 'line', name: 'Async', dash: 'dashed', head: true, stroke: '#1971c2' });
    expect(d).toMatchObject({ title: 'Key', layout: 'horizontal', detail: 'detailed', boxed: false });
    expect(legendData('nope')).toBeUndefined();
  });

  it('turns a legend element with no usable data into an empty legend, its text matching', () => {
    const el = sanitizeElement('L1', { type: 'legend', x: 0, y: 0, width: 200, height: 100, legend: { items: [{ id: 'a', marker: 'dot', name: 'Up' }] } })!;
    expect(el.legend!.items).toHaveLength(1);
    expect(el.text).toBe('Up');
    expect(sanitizeElement('L2', { type: 'legend', legend: 5 })!.legend!.items).toEqual([]);
  });
});

describe('themes', () => {
  it('recolours legend items with the shapes they stand for', () => {
    const [from, to] = [THEMES[0], THEMES.find((t) => t.fill[1] && t.fill[1] !== THEMES[0].fill[1])!];
    const el = createElement('legend', { legend: newLegendData([legendItem('rectangle', 'A', { fill: from.fill[1], stroke: from.stroke[1] })]) });
    const [out] = recolorElements([el], from, to);
    expect(out.legend!.items[0]).toMatchObject({ fill: to.fill[1], stroke: to.stroke[1] });
  });
});
