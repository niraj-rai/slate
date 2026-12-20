import { describe, expect, it } from 'vitest';
import { createElement, fitTextElement } from '../lib/element';
import { para, richPatch, table } from '../lib/richText';
import { containerLabelLayout } from './textLayout';
import { labelContent } from './labelSize';

const note = (patch: Parameters<typeof createElement>[1] = {}) => createElement('sticky', { width: 200, height: 200, ...patch });
const long = Array.from({ length: 30 }, (_, i) => `word${i}`).join(' ');

describe('notes grow to fit what they hold', () => {
  it('keeps a note whose text fits as it is', () => {
    const el = note({ text: 'Plan' });
    expect(fitTextElement(el)).toBe(el);
  });

  it('grows a note whose plain text runs past its bottom edge, and not wider', () => {
    const el = fitTextElement(note({ text: long }));
    expect(el.height).toBeGreaterThan(200);
    expect(el.width).toBe(200);
    // the text now ends inside the note, with the note's padding below it
    const l = containerLabelLayout(el);
    expect(l.y + labelContent(el).height).toBeLessThanOrEqual(el.height - 16 + 0.5);
  });

  it('grows a note whose table grew taller than it', () => {
    const rows = [['Task', 'a\nb\nc\nd\ne', ''], ['', '', ''], ['', '', '']];
    const el = fitTextElement(note(richPatch([para('Plan'), { ...table(3, 3), rows }])));
    expect(el.height).toBeGreaterThan(200);
    expect(el.height).toBe(Math.ceil(labelContent(el).height + 32));
  });

  it('never shrinks a note that is taller than its text', () => {
    const el = note({ text: 'Plan', height: 400 });
    expect(fitTextElement(el).height).toBe(400);
  });

  it('grows a narrower note more, as its text wraps onto more lines', () => {
    const wide = fitTextElement(note({ text: long }));
    const narrow = fitTextElement(note({ text: long, width: 120 }));
    expect(narrow.height).toBeGreaterThan(wide.height);
  });

  it('leaves other shapes the size they were drawn', () => {
    const box = createElement('rectangle', { width: 100, height: 40, text: long });
    expect(fitTextElement(box).height).toBe(40);
  });
});
