import { beforeEach, describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { createElement as h } from 'react';
import type { XElement } from '../types';
import { createElement, normalizeLinear } from './element';
import { flagOn, formatKey, hasFormattableText, textColorOf, textColorPatch, textDecorationOf } from './textFormat';
import { setFontSize, setTextColor, textTargets, toggleTextFlag } from './textActions';
import { measureText, wrapText } from './text';
import { useStore } from '../store/store';
import { ElementView } from '../render/ElementView';
import { exportSvg } from './export';
import { sanitizeElement } from '../collab/validate';
import { generateFromCode } from '../dsl/generate';
import { convertExcalidraw } from './excalidraw';
import { getAction, isEnabled, runAction } from '../actions/registry';

const text = (props: Partial<XElement> = {}) => createElement('text', { text: 'Title', width: 80, height: 30, ...props });
const box = (props: Partial<XElement> = {}) => createElement('rectangle', { width: 160, height: 80, text: 'User', ...props });
const markup = (el: XElement) => renderToStaticMarkup(h('svg', null, h(ElementView, { el })));

beforeEach(() => {
  useStore.setState({ elements: [], past: [], future: [], selectedIds: [], editingId: null, viewOnly: false });
});

describe('which elements have formattable text', () => {
  it('is text boxes always, and shapes, notes, icons and connectors when they have a label', () => {
    expect(hasFormattableText(text({ text: '' }))).toBe(true);
    expect(hasFormattableText(box())).toBe(true);
    expect(hasFormattableText(box({ text: '' }))).toBe(false);
    expect(hasFormattableText(createElement('sticky', { text: 'note' }))).toBe(true);
    expect(hasFormattableText(createElement('arrow', { text: 'calls' }))).toBe(true);
    expect(hasFormattableText(createElement('freedraw', { text: 'x' }))).toBe(false);
    expect(hasFormattableText(createElement('frame', { name: 'Slide' }))).toBe(false);
  });
});

describe('text colour', () => {
  it('is the stroke for a text box, and a separate label colour for a shape', () => {
    expect(textColorOf(text({ strokeColor: '#e03131' }))).toBe('#e03131');
    expect(textColorOf(box({ strokeColor: '#1e1e1e' }))).toBe('#1e1e1e');
    expect(textColorOf(box({ strokeColor: '#1e1e1e', textColor: '#2f9e44' }))).toBe('#2f9e44');
    expect(textColorPatch(text(), '#123456')).toEqual({ strokeColor: '#123456' });
    expect(textColorPatch(box(), '#123456')).toEqual({ textColor: '#123456' });
  });
});

describe('shortcuts', () => {
  const key = (k: string, mods: Partial<KeyboardEvent> = {}) => ({ key: k, metaKey: false, ctrlKey: false, shiftKey: false, altKey: false, ...mods });
  it('maps ⌘/Ctrl B, I, U and ⌘⇧X to the formats', () => {
    expect(formatKey(key('b', { metaKey: true }))).toBe('bold');
    expect(formatKey(key('I', { ctrlKey: true }))).toBe('italic');
    expect(formatKey(key('u', { metaKey: true }))).toBe('underline');
    expect(formatKey(key('x', { metaKey: true, shiftKey: true }))).toBe('strikethrough');
    // plain cut, letters without a modifier and Alt combinations stay with the app and the browser
    expect(formatKey(key('x', { metaKey: true }))).toBeNull();
    expect(formatKey(key('b'))).toBeNull();
    expect(formatKey(key('b', { metaKey: true, altKey: true }))).toBeNull();
  });
});

describe('formatting actions', () => {
  it('toggle a flag on every selected label, then off, as one undo step each', () => {
    const a = text();
    const b = box();
    useStore.setState({ elements: [a, b], selectedIds: [a.id, b.id] });
    expect(toggleTextFlag('bold')).toBe(true);
    let els = useStore.getState().elements;
    expect(flagOn(els, 'bold')).toBe(true);
    expect(useStore.getState().past.length).toBe(1);
    toggleTextFlag('bold');
    els = useStore.getState().elements;
    expect(els.every((e) => e.bold === undefined)).toBe(true);
    // off is stored as absent, so the saved board is the same as one from before formatting existed
    expect(JSON.parse(JSON.stringify(els[0]))).not.toHaveProperty('bold');
  });

  it('turn a flag on for all when only some have it', () => {
    const a = text({ italic: true });
    const b = text();
    useStore.setState({ elements: [a, b], selectedIds: [a.id, b.id] });
    toggleTextFlag('italic');
    expect(useStore.getState().elements.every((e) => e.italic)).toBe(true);
  });

  it('apply to the text being edited, and skip locked or label-less shapes in a selection', () => {
    const a = text();
    const locked = box({ locked: true });
    const empty = box({ text: '' });
    useStore.setState({ elements: [a, locked, empty], selectedIds: [a.id, locked.id, empty.id] });
    expect(textTargets().map((e) => e.id)).toEqual([a.id]);
    useStore.setState({ selectedIds: [], editingId: empty.id });
    expect(textTargets().map((e) => e.id)).toEqual([empty.id]);
  });

  it('set the colour and size of the text', () => {
    const a = text();
    const b = box({ strokeColor: '#1e1e1e' });
    useStore.setState({ elements: [a, b], selectedIds: [a.id, b.id] });
    setTextColor('#e03131');
    setFontSize(40);
    const [ta, tb] = useStore.getState().elements;
    expect(ta.strokeColor).toBe('#e03131');
    expect(tb.textColor).toBe('#e03131');
    // the shape's border keeps its colour
    expect(tb.strokeColor).toBe('#1e1e1e');
    expect(ta.fontSize).toBe(40);
    expect(tb.fontSize).toBe(40);
  });

  it('are in the command palette, enabled only when there is text to format', () => {
    for (const id of ['text.bold', 'text.italic', 'text.underline', 'text.strikethrough']) expect(getAction(id)?.keys).toBeTruthy();
    expect(isEnabled(getAction('text.bold')!)).toBe(false);
    expect(runAction('text.bold')).toBe(false);
    const a = text();
    useStore.setState({ elements: [a], selectedIds: [a.id] });
    expect(runAction('text.underline')).toBe(true);
    expect(useStore.getState().elements[0].underline).toBe(true);
  });
});

describe('drawing formatted text', () => {
  it('draws weight, slant and the label colour', () => {
    const svg = markup(box({ bold: true, italic: true, textColor: '#2f9e44', strokeColor: '#1e1e1e' }));
    expect(svg).toContain('font-weight="700"');
    expect(svg).toContain('font-style="italic"');
    expect(svg).toMatch(/<text[^>]*fill="#2f9e44"/);
  });

  it('draws underline and strikethrough as lines under and through each line of text', () => {
    const svg = markup(text({ text: 'one\ntwo', underline: true, strikethrough: true }));
    const lines = svg.match(/<line /g) ?? [];
    expect(lines.length).toBe(4);
    expect(svg).toContain('data-text-decoration');
  });

  it('draws boards saved before formatting existed exactly as before', () => {
    const svg = markup(text());
    expect(svg).not.toContain('font-weight');
    expect(svg).not.toContain('font-style');
    expect(svg).not.toContain('data-text-decoration');
  });

  it('formats connector labels too', () => {
    const el = createElement('arrow', { text: 'calls', bold: true, underline: true });
    const svg = markup({ ...el, ...normalizeLinear(el, [[0, 0], [300, 0]]) });
    expect(svg).toContain('font-weight="700"');
    expect(svg).toContain('data-text-decoration');
  });

  it('keeps the formatting in SVG exports', async () => {
    const { svg } = await exportSvg([text({ bold: true, underline: true })], { background: false, dark: false });
    expect(svg).toContain('font-weight="700"');
    expect(svg).toContain('data-text-decoration');
  });

  it('measures and wraps bold and italic text in its own font', () => {
    // jsdom measures every font alike; this checks the variant reaches the measuring
    expect(measureText('Hello', 20, 'sans', { bold: true })).toEqual(measureText('Hello', 20, 'sans'));
    expect(wrapText('one two three', 20, 'sans', 60, { italic: true }).length).toBeGreaterThan(1);
  });
});

describe('other ways elements arrive', () => {
  it('keeps formatting from a live session, and drops wrong types', () => {
    const el = sanitizeElement('abc', { type: 'text', text: 'Hi', bold: true, italic: 'yes', underline: false, strikethrough: true, textColor: '#e03131' })!;
    expect(el.bold).toBe(true);
    expect(el.italic).toBeUndefined();
    expect(el.underline).toBe(false);
    expect(el.strikethrough).toBe(true);
    expect(el.textColor).toBe('#e03131');
    const plain = sanitizeElement('abd', { type: 'text', text: 'Hi' })!;
    expect(plain.bold).toBeUndefined();
  });

  it('leaves diagrams from code and imports unformatted', async () => {
    const { elements } = await generateFromCode('A > B: calls');
    expect(elements.length).toBeGreaterThan(0);
    for (const e of elements) expect([e.bold, e.italic, e.underline, e.strikethrough, e.textColor]).toEqual([undefined, undefined, undefined, undefined, undefined]);
    const imported = convertExcalidraw({ elements: [{ id: 't', type: 'text', x: 0, y: 0, width: 50, height: 20, text: 'Hello', fontSize: 20, strokeColor: '#000' }] } as never);
    expect(imported.length).toBe(1);
    expect(imported[0].bold).toBeUndefined();
  });

  it('has the CSS text-decoration the editor uses', () => {
    expect(textDecorationOf({})).toBeUndefined();
    expect(textDecorationOf({ underline: true, strikethrough: true })).toBe('underline line-through');
  });
});
