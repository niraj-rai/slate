import { describe, expect, it } from 'vitest';
import type { RichBlock, XElement } from '../types';
import { createElement, fitTextElement } from './element';
import {
  activeRich,
  blocksOf,
  cellVAlign,
  deleteRange,
  dragBorder,
  headerCount,
  insertText,
  rangeText,
  splitAt,
  tableBlockOp,
  vOffset,
  withHeaderRows,
  withVAlign,
  indent,
  listMarkers,
  listOf,
  markdownList,
  newTableData,
  para,
  richPatch,
  richToPlain,
  table,
  tableOp,
  tableShapeOp,
  toggleList,
} from './richText';
import { layoutRich, fitTableShape, tableShapeLayout } from '../render/richLayout';
import { sanitizeElement } from '../collab/validate';

const LIST: RichBlock[] = [para('Plan'), para('a', 'bullet'), para('b', 'bullet', 1), para('c', 'bullet', 1), para('one', 'ordered'), para('two', 'ordered'), para('x', 'ordered', 1), para('three', 'ordered')];

describe('rich text model', () => {
  it('numbers ordered items per level, and a plain paragraph or a table restarts them', () => {
    expect(listMarkers(LIST)).toEqual(['', '•', '◦', '◦', '1.', '2.', '1.', '3.']);
    expect(listMarkers([para('a', 'ordered'), para('b'), para('c', 'ordered')])).toEqual(['1.', '', '1.']);
    expect(listMarkers([para('a', 'ordered'), table(1, 1), para('c', 'ordered')])).toEqual(['1.', '', '1.']);
    // a bullet at the same level ends a numbered run
    expect(listMarkers([para('a', 'ordered'), para('b', 'bullet'), para('c', 'ordered')])).toEqual(['1.', '•', '1.']);
  });

  it('keeps a plain-text copy: bullets, numbers, indents and table rows', () => {
    expect(richToPlain([para('Plan'), para('a', 'bullet'), para('b', 'ordered', 1), { t: 'table', rows: [['x', 'y\nz'], ['1', '2']] }])).toBe('Plan\n• a\n  1. b\nx | y z\n1 | 2');
  });

  it('stores plain text as plain text, and blocks only when something needs them', () => {
    expect(richPatch([para('a'), para('b')])).toEqual({ rich: undefined, text: 'a\nb' });
    const patch = richPatch([para('a', 'bullet')]);
    expect(patch).toEqual({ rich: [{ t: 'p', text: 'a', list: 'bullet' }], text: '• a' });
  });

  it('ignores blocks that no longer match the text (changed by something that only knows text)', () => {
    const note = createElement('sticky', richPatch([para('a', 'bullet')]));
    expect(activeRich(note)).toEqual(note.rich);
    expect(activeRich({ ...note, text: 'edited elsewhere' })).toBeNull();
    expect(blocksOf({ ...note, text: 'x\ny' })).toEqual([para('x'), para('y')]);
    // and blocks on elements that can't hold them, or malformed ones, are ignored too
    expect(activeRich({ ...note, type: 'rectangle' })).toBeNull();
    expect(activeRich({ ...note, rich: [{ t: 'table' } as unknown as RichBlock] })).toBeNull();
    // a board saved before lists existed: no `rich`, plain text
    expect(activeRich(createElement('sticky', { text: '- not a list' }))).toBeNull();
  });

  it('recognises markdown list starts', () => {
    expect(markdownList('- item')).toEqual({ list: 'bullet', rest: 'item' });
    expect(markdownList('* ')).toEqual({ list: 'bullet', rest: '' });
    expect(markdownList('1. go')).toEqual({ list: 'ordered', rest: 'go' });
    expect(markdownList('12) go')).toEqual({ list: 'ordered', rest: 'go' });
    expect(markdownList('-item')).toBeNull();
    expect(markdownList('a. b')).toBeNull();
  });

  it('toggles lists on a range, and off when the whole range already has that kind', () => {
    const blocks = [para('a'), para('b'), table(1, 1)];
    const on = toggleList(blocks, 'bullet');
    expect(listOf(on)).toBe('bullet');
    expect(on[2]).toBe(blocks[2]);
    const off = toggleList(on, 'bullet');
    expect(off.slice(0, 2)).toEqual([para('a'), para('b')]);
    expect(listOf(toggleList(on, 'ordered', 0, 0), 0, 0)).toBe('ordered');
  });

  it('indents between level 0 and 5', () => {
    let b: RichBlock[] = [para('a', 'bullet')];
    for (let i = 0; i < 8; i++) b = indent(b, 1);
    expect(b[0]).toEqual(para('a', 'bullet', 5));
    expect(indent([para('a', 'bullet')], -1)[0]).toEqual(para('a', 'bullet'));
  });
});

describe('tables', () => {
  const rows = [['a', 'b'], ['c', 'd']];

  it('adds and removes rows and columns next to a cell', () => {
    expect(tableOp(rows, 'rowAbove', 1, 0)).toEqual({ rows: [['a', 'b'], ['', ''], ['c', 'd']], row: 1, col: 0 });
    expect(tableOp(rows, 'rowBelow', 1, 0)!.rows).toEqual([['a', 'b'], ['c', 'd'], ['', '']]);
    expect(tableOp(rows, 'colLeft', 0, 0)).toEqual({ rows: [['', 'a', 'b'], ['', 'c', 'd']], row: 0, col: 0 });
    expect(tableOp(rows, 'colRight', 0, 1)!.rows).toEqual([['a', 'b', ''], ['c', 'd', '']]);
    expect(tableOp(rows, 'deleteRow', 1, 1)).toEqual({ rows: [['a', 'b']], row: 0, col: 1 });
    expect(tableOp(rows, 'deleteCol', 0, 1)).toEqual({ rows: [['a'], ['c']], row: 0, col: 0 });
    // the last row or column can't go: that's deleting the table
    expect(tableOp([['a']], 'deleteRow', 0, 0)).toBeNull();
    expect(tableOp([['a']], 'deleteCol', 0, 0)).toBeNull();
  });

  it('keeps a table shape’s sizes in step: a new column takes room of its own', () => {
    const el = createElement('table', { width: 300, height: 120 });
    const res = tableShapeOp(el, 'colRight', 0, 2)!;
    expect(res.patch.table!.cols).toEqual([1, 1, 1, 1]);
    expect(res.patch.width).toBe(400);
    expect(res.patch.height).toBe(120);
    const del = tableShapeOp({ ...el, ...res.patch }, 'deleteRow', 0, 0)!;
    expect(del.patch.table!.rows).toHaveLength(2);
    expect(del.patch.height).toBe(80);
  });

  it('moves a border between two columns without changing the total, never below the minimum', () => {
    const w = dragBorder([1, 1, 1], 300, 0, 50, 20);
    expect(w[0] * 300).toBeCloseTo(150);
    expect(w[1] * 300).toBeCloseTo(50);
    expect(w[2] * 300).toBeCloseTo(100);
    const clamped = dragBorder([1, 1, 1], 300, 0, 500, 20);
    expect(clamped[1] * 300).toBeCloseTo(20);
    expect(dragBorder([1, 1], 100, 1, 10, 5)).toEqual([1, 1]);
  });

  it('a new table shape: 3 × 3, header row, its cells mirrored as text', () => {
    const el = createElement('table', { width: 360, height: 120 });
    expect(el.table).toEqual(newTableData());
    expect(el.table!.header).toBe(true);
    expect(el.text).toBe(' |  | \n |  | \n |  | ');
  });
});

describe('layout', () => {
  const el = createElement('sticky', { fontSize: 20, fontFamily: 'sans', textAlign: 'center' });

  it('indents list items and leaves room for their markers, left-aligned', () => {
    const l = layoutRich([para('top'), para('a', 'bullet'), para('b', 'bullet', 1)], el, 200);
    const [p, a, b] = l.blocks;
    expect(p.kind === 'p' && p.align).toBe('center');
    expect(a.kind === 'p' && [a.x, a.align, a.marker]).toEqual([30, 'left', '•']);
    expect(b.kind === 'p' && b.x).toBe(55);
    expect(l.height).toBe(75);
  });

  it('splits a note’s width evenly between a table’s columns', () => {
    const l = layoutRich([table(2, 4)], el, 200);
    const t = l.blocks[0];
    expect(t.kind === 'table' && t.colWidths).toEqual([50, 50, 50, 50]);
    expect(t.kind === 'table' && t.rowHeights.length).toBe(2);
  });

  it('sizes a text box to its list', () => {
    const plain = fitTextElement(createElement('text', { text: 'a' }));
    const list = fitTextElement(createElement('text', richPatch([para('a', 'bullet'), para('b', 'bullet')])));
    expect(list.width).toBeGreaterThan(plain.width);
    expect(list.height).toBeGreaterThan(plain.height);
  });

  it('grows a table shape’s rows that their text no longer fits, leaving the others', () => {
    const el = createElement('table', { width: 300, height: 120 });
    const fitted = fitTableShape({ ...el, table: { ...el.table!, rows: [['a\nb\nc', '', ''], ['', '', ''], ['', '', '']] } });
    const l = tableShapeLayout(fitted);
    expect(l.rowHeights[0]).toBeGreaterThan(30);
    expect(l.rowHeights[1]).toBeCloseTo(40);
    expect(fitted.height).toBeGreaterThan(120);
    // nothing to grow: the same element back
    expect(fitTableShape(el)).toBe(el);
  });

  it('draws a table with broken data as one empty cell rather than failing', () => {
    const el = createElement('table', { width: 100, height: 40 });
    const broken = { ...el, table: { rows: [['a', 'b'], ['c']], cols: [1, 1], heights: [1, 1] } } as XElement;
    expect(tableShapeLayout(broken).cells).toEqual([[['']]]);
  });
});

describe('collaboration', () => {
  it('keeps lists and tables arriving from others, cleaned', () => {
    const note = createElement('sticky', { id: 'n1', ...richPatch([para('a', 'bullet', 2), table(2, 2)]) });
    const back = sanitizeElement('n1', JSON.parse(JSON.stringify(note)))!;
    expect(back.rich).toEqual(note.rich);
    expect(back.text).toBe(note.text);
    const t = createElement('table', { id: 't1', width: 200, height: 80 });
    const tb = sanitizeElement('t1', JSON.parse(JSON.stringify(t)))!;
    expect(tb.type).toBe('table');
    expect(tb.table).toEqual(t.table);
  });

  it('drops malformed blocks and tables but keeps the element', () => {
    const bad = sanitizeElement('n2', { type: 'sticky', text: 'hi', rich: [{ t: 'p', text: 1 }] })!;
    expect(bad.rich).toBeUndefined();
    expect(bad.text).toBe('hi');
    const ragged = sanitizeElement('t2', { type: 'table', table: { rows: [['a', 'b'], ['c']], cols: [1, 1], heights: [1, 1] } })!;
    expect(ragged.table!.rows).toEqual(newTableData().rows);
    // sizes that don't match the cells fall back to even ones
    const sizes = sanitizeElement('t3', { type: 'table', table: { rows: [['a', 'b']], cols: [1], heights: [-1] } })!;
    expect(sizes.table).toEqual({ rows: [['a', 'b']], cols: [1, 1], heights: [1] });
    const huge = sanitizeElement('t4', { type: 'sticky', text: 'x', rich: [{ t: 'table', rows: Array.from({ length: 51 }, () => ['a']) }] })!;
    expect(huge.rich).toBeUndefined();
  });
});

describe('editing across paragraphs', () => {
  const NOTE: RichBlock[] = [para('alpha', 'bullet'), para('beta', 'bullet', 1, [{ from: 0, to: 4, b: true }]), table(2, 2), para('gamma')];

  it('deletes a selection over several paragraphs, joining its ends in the first one’s list', () => {
    const { blocks, at } = deleteRange(NOTE, { block: 0, offset: 2 }, { block: 1, offset: 2 });
    expect(blocks[0]).toEqual(para('alta', 'bullet', 0, [{ from: 2, to: 4, b: true }]));
    expect(blocks).toHaveLength(3);
    expect(at).toEqual({ block: 0, offset: 2 });
  });

  it('takes out the tables a selection covers, and everything when it covers all', () => {
    const { blocks } = deleteRange(NOTE, { block: 1, offset: 4 }, { block: 3, offset: 0 });
    expect(blocks.map((b) => b.t)).toEqual(['p', 'p']);
    expect((blocks[1] as { text: string }).text).toBe('betagamma');
    const all = deleteRange(NOTE, { block: 0, offset: 0 }, { block: 3, offset: 5 });
    expect(all.blocks).toEqual([para('', 'bullet')]);
    // ending after a table at the end of the note: it goes too, and the caret has a paragraph to stand in
    const tail = deleteRange([para('a'), table(1, 1)], { block: 0, offset: 0 }, { block: 1, offset: 1 });
    expect(tail.blocks).toEqual([para('')]);
  });

  it('keeps a table a selection only starts after or ends before', () => {
    const { blocks } = deleteRange(NOTE, { block: 2, offset: 1 }, { block: 3, offset: 2 });
    expect(blocks.map((b) => b.t)).toEqual(['p', 'p', 'table', 'p']);
    expect((blocks[3] as { text: string }).text).toBe('mma');
  });

  it('types text in place, each pasted line a paragraph in the same list, or line breaks kept in one', () => {
    const one = insertText([para('ac', 'bullet')], { block: 0, offset: 1 }, 'b');
    expect(one.blocks).toEqual([para('abc', 'bullet')]);
    expect(one.at).toEqual({ block: 0, offset: 2 });
    const lines = insertText([para('ad', 'ordered', 1)], { block: 0, offset: 1 }, 'b\nc');
    expect(lines.blocks).toEqual([para('ab', 'ordered', 1), para('cd', 'ordered', 1)]);
    expect(lines.at).toEqual({ block: 1, offset: 1 });
    expect(insertText([para('ad')], { block: 0, offset: 1 }, 'b\nc', undefined, false).blocks).toEqual([para('ab\ncd')]);
    // typing beside a table starts a paragraph there
    expect(insertText([table(1, 1)], { block: 0, offset: 1 }, 'x').blocks.map((b) => b.t)).toEqual(['table', 'p']);
  });

  it('carries the formatting of the character before onto typed text', () => {
    const { blocks } = insertText([para('ab', undefined, 0, [{ from: 0, to: 2, b: true }])], { block: 0, offset: 2 }, 'c');
    expect(blocks[0]).toEqual(para('abc', undefined, 0, [{ from: 0, to: 3, b: true }]));
  });

  it('splits a paragraph at the caret, both halves in its list', () => {
    expect(splitAt([para('abcd', 'bullet', 2)], { block: 0, offset: 2 }).blocks).toEqual([para('ab', 'bullet', 2), para('cd', 'bullet', 2)]);
  });

  it('copies a selection as plain text, a line a paragraph', () => {
    expect(rangeText(NOTE, { block: 0, offset: 3 }, { block: 3, offset: 2 })).toBe('ha\nbeta\n | \n | \nga');
  });
});

describe('header rows and vertical alignment', () => {
  it('counts header rows, keeping the first marked for older versions', () => {
    const t = table(4, 2);
    expect(headerCount(t)).toBe(1);
    const three = withHeaderRows(t, 3);
    expect(three).toMatchObject({ header: true, headerRows: 3 });
    expect(headerCount(three)).toBe(3);
    expect(withHeaderRows(three, 1)).not.toHaveProperty('headerRows');
    expect(withHeaderRows(three, 0)).not.toHaveProperty('header');
    // never more than the table has rows
    expect(headerCount(withHeaderRows(table(2, 2), 5))).toBe(2);
  });

  it('grows or shrinks the header with rows added or removed among its rows', () => {
    const t = withHeaderRows(table(4, 2), 2);
    expect(headerCount(tableBlockOp(t, 'rowBelow', 0, 0)!.block)).toBe(3);
    expect(headerCount(tableBlockOp(t, 'rowBelow', 1, 0)!.block)).toBe(2);
    expect(headerCount(tableBlockOp(t, 'deleteRow', 1, 0)!.block)).toBe(1);
    expect(headerCount(tableBlockOp(t, 'deleteRow', 3, 0)!.block)).toBe(2);
  });

  it('aligns one cell or the whole table, a cell keeping its own through row and column changes', () => {
    let t = withVAlign(table(2, 2), 'bottom', { row: 1, col: 1 });
    expect(cellVAlign(t, 1, 1)).toBe('bottom');
    expect(cellVAlign(t, 0, 0)).toBe('top');
    t = tableBlockOp(t, 'colLeft', 0, 0)!.block;
    expect(cellVAlign(t, 1, 2)).toBe('bottom');
    t = withVAlign(t, 'middle');
    expect(t.valign).toBe('middle');
    expect(t.cellValign).toBeUndefined();
    expect(cellVAlign(t, 1, 2)).toBe('middle');
    // the same as the table's isn't a cell's own
    expect(withVAlign(t, 'middle', { row: 0, col: 0 }).cellValign).toBeUndefined();
    expect(vOffset('middle', 10)).toBe(5);
    expect(vOffset('bottom', 10)).toBe(10);
    expect(vOffset('bottom', -3)).toBe(0);
  });

  it('places cell text by its alignment and tints every header row', () => {
    const t = withVAlign(withHeaderRows(table(3, 1), 2), 'middle');
    const laid = layoutRich([t], { fontSize: 20, fontFamily: 'sans', textAlign: 'left' }, 200).blocks[0];
    expect(laid).toMatchObject({ kind: 'table', headers: 2, valigns: [['middle'], ['middle'], ['middle']] });
  });

  it('keeps header rows and alignment arriving from others, and drops values it doesn’t know', () => {
    const t = withVAlign(withVAlign(withHeaderRows(table(3, 2), 2), 'bottom'), 'middle', { row: 0, col: 1 });
    const note = createElement('sticky', { id: 'n5', ...richPatch([t]) });
    expect(sanitizeElement('n5', JSON.parse(JSON.stringify(note)))!.rich).toEqual(note.rich);
    const odd = sanitizeElement('n6', { type: 'sticky', text: 'a', rich: [{ t: 'table', rows: [['a']], header: true, headerRows: 99, valign: 'sideways', cellValign: [['up']] }] })!;
    expect(odd.rich).toEqual([{ t: 'table', rows: [['a']], header: true }]);
    const shape = sanitizeElement('t5', { type: 'table', table: { ...newTableData(), headerRows: 2, valign: 'middle' } })!;
    expect(shape.table).toMatchObject({ header: true, headerRows: 2, valign: 'middle' });
  });
});
