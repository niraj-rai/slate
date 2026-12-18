import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { createElement as h } from 'react';
import type { XElement } from '../types';
import { createElement } from './element';
import { ElementView } from '../render/ElementView';
import { cleanHref, concatMarks, expand, linkAt, normalize, rangeHas, rangeValue, runs, setMark, sliceMarks, spliceMarks } from './marks';
import { isPlain, marksOp, para, richPatch, tableBlockOp, tableShapeOp, newTableData } from './richText';
import { marks as sanitizeMarks, richBlocks, tableData } from '../collab/validate';
import { draw, readField } from '../canvas/runFieldDom';

describe('marks', () => {
  it('sets a flag on a range, merging neighbours with the same style', () => {
    let m = setMark(undefined, 11, 0, 5, 'b', true);
    expect(m).toEqual([{ from: 0, to: 5, b: true }]);
    m = setMark(m, 11, 5, 8, 'b', true);
    expect(m).toEqual([{ from: 0, to: 8, b: true }]);
    m = setMark(m, 11, 2, 4, 'i', true);
    expect(m).toEqual([
      { from: 0, to: 2, b: true },
      { from: 2, to: 4, b: true, i: true },
      { from: 4, to: 8, b: true },
    ]);
  });

  it('clears a flag, and stores nothing when no formatting is left', () => {
    const m = setMark(undefined, 5, 1, 3, 'u', true);
    expect(setMark(m, 5, 0, 5, 'u', undefined)).toBeUndefined();
  });

  it('tells whether all of a range has a flag', () => {
    const m = setMark(undefined, 10, 2, 6, 'b', true);
    expect(rangeHas(m, 10, 2, 6, 'b')).toBe(true);
    expect(rangeHas(m, 10, 1, 6, 'b')).toBe(false);
    expect(rangeHas(undefined, 10, 1, 6, 'b', true)).toBe(true);
    expect(rangeHas(m, 10, 3, 3, 'b')).toBe(false);
  });

  it('keeps colours and highlights', () => {
    let m = setMark(undefined, 6, 0, 3, 'color', '#e03131');
    m = setMark(m, 6, 2, 6, 'hl', '#ffec99');
    expect(rangeValue(m, 6, 0, 2, 'color')).toBe('#e03131');
    expect(rangeValue(m, 6, 0, 4, 'color')).toBeUndefined();
    expect(rangeValue(m, 6, 2, 6, 'hl')).toBe('#ffec99');
  });

  it('slices, joins and splices with the text', () => {
    const m = setMark(undefined, 10, 3, 7, 'b', true);
    expect(sliceMarks(m, 10, 5, 10)).toEqual([{ from: 0, to: 2, b: true }]);
    expect(concatMarks(m, 10, [{ from: 0, to: 2, i: true }], 4)).toEqual([
      { from: 3, to: 7, b: true },
      { from: 10, to: 12, i: true },
    ]);
    // two characters typed at 5 are unformatted; the run either side keeps its marks
    expect(spliceMarks(m, 10, 5, 0, 2)).toEqual([
      { from: 3, to: 5, b: true },
      { from: 7, to: 9, b: true },
    ]);
  });

  it('normalises overlapping, empty and out-of-range marks', () => {
    expect(normalize([{ from: 4, to: 20, b: true }, { from: 0, to: 0, i: true }, { from: 2, to: 6, b: true }], 8)).toEqual([{ from: 2, to: 8, b: true }]);
    expect(expand([{ from: 1, to: 2, s: true }], 3)).toEqual([undefined, { s: true }, undefined]);
  });

  it('cuts a line into runs of the same style', () => {
    expect(runs('hello world', [{ from: 6, to: 11, b: true }])).toEqual([
      { text: 'hello ', from: 0, style: {} },
      { text: 'world', from: 6, style: { b: true } },
    ]);
    expect(runs('plain', undefined)).toEqual([{ text: 'plain', from: 0, style: {} }]);
  });
});

describe('marks in rich text', () => {
  it('a paragraph with marks is not plain text, and keeps its plain mirror', () => {
    const blocks = [para('one two', undefined, 0, [{ from: 0, to: 3, b: true }])];
    expect(isPlain(blocks)).toBe(false);
    expect(richPatch(blocks)).toEqual({ rich: blocks, text: 'one two' });
    expect(richPatch([para('one two')])).toEqual({ rich: undefined, text: 'one two' });
  });

  it('cell marks follow row and column ops', () => {
    const b = { t: 'table' as const, rows: [['a', 'b'], ['c', 'd']], marks: [[null, [{ from: 0, to: 1, b: true }]], [null, null]] };
    const right = tableBlockOp(b, 'colLeft', 0, 1);
    expect(right?.block.marks).toEqual([[null, null, [{ from: 0, to: 1, b: true }]], [null, null, null]]);
    const del = tableBlockOp(b, 'deleteCol', 0, 1);
    expect(del?.block.marks).toBeUndefined();
    expect(marksOp(undefined, b.rows, 'rowBelow', 0, 0)).toBeUndefined();
  });

  it('a table shape keeps its marks through a new row', () => {
    const data = { ...newTableData(2, 2), marks: [[[{ from: 0, to: 1, i: true }], null], [null, null]] };
    data.rows[0][0] = 'x';
    const res = tableShapeOp({ width: 200, height: 100, table: data }, 'rowAbove', 0, 0);
    expect(res?.patch.table?.marks).toEqual([[null, null], [[{ from: 0, to: 1, i: true }], null], [null, null]]);
  });
});

describe('marks from a collaborator', () => {
  it('keeps good marks and drops bad ones', () => {
    expect(sanitizeMarks([{ from: 0, to: 2, b: true, color: '#e03131', x: 1 }], 5)).toEqual([{ from: 0, to: 2, b: true, color: '#e03131' }]);
    expect(sanitizeMarks([{ from: 0, to: 9, b: true }], 5)).toBeUndefined();
    expect(sanitizeMarks([{ from: 0, to: 2, color: 'url(javascript:x)' }], 5)).toBeUndefined();
    expect(sanitizeMarks([{ from: 1.5, to: 2, b: true }], 5)).toBeUndefined();
    expect(sanitizeMarks('nope', 5)).toBeUndefined();
  });

  it('bad marks leave the text itself in place', () => {
    const blocks = richBlocks([{ t: 'p', text: 'hi', marks: [{ from: 0, to: 7, b: true }] }]);
    expect(blocks).toEqual([{ t: 'p', text: 'hi' }]);
    const t = tableData({ rows: [['ab', 'c']], cols: [1, 1], heights: [1], marks: [[[{ from: 0, to: 2, u: true }], 'junk']] });
    expect(t?.marks).toEqual([[[{ from: 0, to: 2, u: true }], null]]);
  });
});

describe('drawing marks', () => {
  const markup = (el: XElement) => renderToStaticMarkup(h('svg', null, h(ElementView, { el })));

  it('draws formatted runs of a note as tspans, with colour, highlight and underline', () => {
    const rich = [para('plain bold red', undefined, 0, [{ from: 6, to: 10, b: true, u: true }, { from: 11, to: 14, color: '#e03131', hl: '#ffec99' }])];
    const el = createElement('sticky', { width: 400, height: 200, text: 'plain bold red', rich });
    const svg = markup(el);
    expect(svg).toContain('data-marked-line="0"');
    expect(svg).toMatch(/<tspan font-weight="700" data-mark="bu">bold<\/tspan>/);
    expect(svg).toMatch(/<tspan fill="#e03131">red<\/tspan>/);
    expect(svg).toContain('data-mark-highlight=""');
    expect(svg).toContain('data-text-decoration=""');
  });

  it('draws a table shape cell with marks', () => {
    const table = { ...newTableData(1, 2), rows: [['ab', 'cd']], marks: [[[{ from: 0, to: 1, i: true }], null]] };
    const el = createElement('table', { width: 200, height: 40, table, text: 'ab | cd' });
    expect(markup(el)).toMatch(/<tspan font-style="italic" data-mark="i">a<\/tspan>/);
  });

  it('leaves a note without marks drawn as before', () => {
    const el = createElement('sticky', { width: 400, height: 200, text: 'hello' });
    expect(markup(el)).not.toContain('data-marked-line');
  });
});

describe('links', () => {
  it('turns what was typed into a web or mail address, and refuses other kinds', () => {
    expect(cleanHref('https://example.com/a?b=1')).toBe('https://example.com/a?b=1');
    expect(cleanHref(' example.com ')).toBe('https://example.com');
    expect(cleanHref('localhost:5173/board')).toBe('https://localhost:5173/board');
    expect(cleanHref('ana@example.com')).toBe('mailto:ana@example.com');
    expect(cleanHref('mailto:ana@example.com')).toBe('mailto:ana@example.com');
    expect(cleanHref('javascript:alert(1)')).toBeUndefined();
    expect(cleanHref('data:text/html,x')).toBeUndefined();
    expect(cleanHref('   ')).toBeUndefined();
    expect(cleanHref('https://a b')).toBeUndefined();
  });

  it('is a mark like the others: set, found around the caret, and cleared', () => {
    let m = setMark(undefined, 12, 4, 8, 'b', true);
    m = setMark(m, 12, 2, 10, 'href', 'https://example.com');
    expect(rangeValue(m, 12, 2, 10, 'href')).toBe('https://example.com');
    // the link runs across marks with other formatting
    expect(linkAt(m, 5)).toEqual({ from: 2, to: 10, href: 'https://example.com' });
    expect(linkAt(m, 10)).toEqual({ from: 2, to: 10, href: 'https://example.com' });
    expect(linkAt(m, 11)).toBeNull();
    expect(setMark(m, 12, 2, 10, 'href', undefined)).toEqual([{ from: 4, to: 8, b: true }]);
  });

  it('keeps only web and mail links from a collaborator', () => {
    expect(sanitizeMarks([{ from: 0, to: 2, href: 'https://example.com' }], 5)).toEqual([{ from: 0, to: 2, href: 'https://example.com' }]);
    expect(sanitizeMarks([{ from: 0, to: 2, href: 'javascript:alert(1)', b: true }], 5)).toEqual([{ from: 0, to: 2, b: true }]);
    expect(sanitizeMarks([{ from: 0, to: 2, href: 'javascript:alert(1)' }], 5)).toBeUndefined();
  });

  it('draws a link as an <a> around its run, coloured and underlined', () => {
    const rich = [para('see the docs', undefined, 0, [{ from: 8, to: 12, href: 'https://example.com/docs' }])];
    const el = createElement('sticky', { width: 400, height: 200, text: 'see the docs', rich });
    const svg = renderToStaticMarkup(h('svg', null, h(ElementView, { el })));
    expect(svg).toMatch(/<a href="https:\/\/example.com\/docs" target="_blank" rel="noopener noreferrer" data-href="https:\/\/example.com\/docs"><tspan fill="#1971c2">docs<\/tspan><\/a>/);
    expect(svg).toContain('data-link-hit=""');
    expect(svg).toContain('data-text-decoration=""');
  });

  it('draws no link for an address that is not a web or mail one', () => {
    const rich = [para('bad', undefined, 0, [{ from: 0, to: 3, href: 'javascript:alert(1)', b: true }])];
    const el = createElement('sticky', { width: 400, height: 200, text: 'bad', rich });
    const svg = renderToStaticMarkup(h('svg', null, h(ElementView, { el })));
    expect(svg).not.toContain('<a ');
    expect(svg).not.toContain('javascript');
  });

  it('the editing field shows a link and reads it back, its blue not taken for a colour', () => {
    const root = document.createElement('div');
    const marks = [{ from: 4, to: 8, href: 'https://example.com' }, { from: 8, to: 10, b: true }];
    draw(root, 'see docs ok', marks, (url) => `${url} (open)`);
    const a = root.querySelector<HTMLElement>('[data-href]')!;
    expect(a.title).toBe('https://example.com (open)');
    expect(a.style.textDecorationLine).toBe('underline');
    expect(readField(root)).toEqual({ text: 'see docs ok', marks });
  });
});
