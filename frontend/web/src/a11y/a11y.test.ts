import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { XElement } from '../types';
import { createElement } from '../lib/element';
import { APP_THEMES, customAppTheme } from '../themes/appThemes';
import { accessiblePalette, contrast, ensureContrast, luminance, mix } from './contrast';
import { describe as describeEl, describeSelection, kindName, labelOf, nearestInDirection, readingOrder, step } from './canvasA11y';
import { setupDialogs, openDialogs } from './dialogs';

describe('contrast', () => {
  it('matches the WCAG formula', () => {
    expect(contrast('#000000', '#ffffff')).toBeCloseTo(21, 5);
    expect(contrast('#ffffff', '#ffffff')).toBe(1);
    expect(contrast('#767676', '#ffffff')).toBeCloseTo(4.54, 2);
    expect(luminance('#fff')).toBe(1);
  });

  it('leaves passing colours alone and fixes failing ones', () => {
    expect(ensureContrast('#1b1b1f', ['#ffffff'], 4.5)).toBe('#1b1b1f');
    const fixed = ensureContrast('#9fa7ab', ['#ffffff'], 4.5);
    expect(fixed).not.toBe('#9fa7ab');
    expect(contrast(fixed, '#ffffff')).toBeGreaterThanOrEqual(4.5);
    // on a dark background it lightens
    const light = ensureContrast('#555555', ['#121212'], 4.5);
    expect(luminance(light)).toBeGreaterThan(luminance('#555555'));
  });

  it('mixes colours', () => {
    expect(mix('#000000', '#ffffff', 0.5)).toBe('#808080');
  });

  // every application theme, light and dark, plus custom accents at the extremes
  const themes = [...APP_THEMES, customAppTheme('#ffe066'), customAppTheme('#0b1a5c'), customAppTheme('#ff00ff')];
  for (const t of themes) {
    for (const mode of ['light', 'dark'] as const) {
      it(`${t.name} (${mode}) meets AA once made accessible`, () => {
        const raw = t[mode];
        const p = accessiblePalette(raw, mode === 'dark');
        for (const bg of [p.island, p.bg, p.hover]) {
          expect(contrast(p.text, bg), 'text').toBeGreaterThanOrEqual(4.5);
          expect(contrast(p.muted, bg), 'muted text').toBeGreaterThanOrEqual(4.5);
          expect(contrast(p.accentInk, bg), 'accent text').toBeGreaterThanOrEqual(4.5);
          expect(contrast(p.focusRing, bg), 'focus ring').toBeGreaterThanOrEqual(3);
          expect(contrast(p.danger, bg), 'danger text').toBeGreaterThanOrEqual(4.5);
        }
        expect(contrast(p.accentInk, p.accentSoft), 'selected item text').toBeGreaterThanOrEqual(4.5);
        expect(contrast(p.accentText, p.accent), 'text on accent buttons').toBeGreaterThanOrEqual(4.5);
        expect(contrast(p.controlBorder, p.island), 'field outlines').toBeGreaterThanOrEqual(3);
        expect(contrast(p.selection, p.bg), 'selection on canvas').toBeGreaterThanOrEqual(3);
        // colours that already passed are unchanged, so the themes keep their look
        if ([raw.island, raw.bg, raw.hover, raw.accentSoft, raw.codeBg].every((bg) => contrast(raw.text, bg) >= 4.5)) expect(p.text).toBe(raw.text);
      });
    }
  }
});

const rect = (id: string, x: number, y: number, text = ''): XElement => createElement('rectangle', { id, x, y, width: 100, height: 60, text });

describe('canvas for keyboard and screen readers', () => {
  const a = rect('a', 300, 10, 'API');
  const b = rect('b', 10, 12, 'Web');
  const c = rect('c', 10, 200, 'DB');
  const arrow = createElement('arrow', { id: 'ab', x: 110, y: 40, points: [[0, 0], [190, 0]], startBinding: { elementId: 'b' }, endBinding: { elementId: 'a' } });
  const all = [a, arrow, c, b];

  it('reads top to bottom, left to right, with connectors last', () => {
    expect(readingOrder(all).map((e) => e.id)).toEqual(['b', 'a', 'c', 'ab']);
  });

  it('Tab steps through elements and then lets focus leave', () => {
    expect(step(all, [], 1)?.id).toBe('b');
    expect(step(all, ['b'], 1)?.id).toBe('a');
    expect(step(all, ['ab'], 1)).toBeNull();
    expect(step(all, ['a'], -1)?.id).toBe('b');
    expect(step(all, ['b'], -1)).toBeNull();
    expect(step(all, [], -1)).toBeNull();
    expect(step([], [], 1)).toBeNull();
  });

  it('describes kind, label, position, size and connections', () => {
    expect(kindName(a)).toBe('Rectangle');
    expect(labelOf(a)).toBe('API');
    expect(describeEl(a, all)).toBe('Rectangle “API”, at 300, 10, 100 wide by 60 high, connections: 1');
    expect(describeEl(arrow, all)).toBe('Arrow, from Rectangle “Web” to Rectangle “API”');
    expect(describeSelection(all, ['c'])).toBe('Rectangle “DB”, at 10, 200, 100 wide by 60 high. 3 of 4.');
    expect(describeSelection(all, ['a', 'b'])).toBe('Elements selected: 2');
    expect(describeSelection(all, [])).toBe('Nothing selected');
  });

  it('finds the nearest shape in a direction for keyboard connecting', () => {
    expect(nearestInDirection(b, all, 'right')?.id).toBe('a');
    expect(nearestInDirection(b, all, 'down')?.id).toBe('c');
    expect(nearestInDirection(b, all, 'left')).toBeNull();
    expect(nearestInDirection(c, all, 'up')?.id).toBe('b');
  });
});

describe('dialogs', () => {
  let opener: HTMLButtonElement;
  beforeEach(() => {
    setupDialogs();
    opener = document.createElement('button');
    opener.textContent = 'Open';
    document.body.appendChild(opener);
    opener.focus();
  });
  afterEach(() => {
    document.body.innerHTML = '';
  });

  const flush = () => new Promise((r) => setTimeout(r, 0));

  it('names the dialog, moves focus in and gives it back on close', async () => {
    const backdrop = document.createElement('div');
    backdrop.className = 'modal-backdrop';
    backdrop.innerHTML = '<div class="modal"><header><h3>Share</h3><span class="dialog-close"><button>Close</button></span></header><input aria-label="Link"></div>';
    document.body.appendChild(backdrop);
    await flush();
    const modal = backdrop.querySelector<HTMLElement>('.modal')!;
    expect(modal.getAttribute('role')).toBe('dialog');
    expect(modal.getAttribute('aria-modal')).toBe('true');
    expect(document.getElementById(modal.getAttribute('aria-labelledby')!)?.textContent).toBe('Share');
    expect(openDialogs()).toContain(modal);
    backdrop.remove();
    await flush();
    expect(document.activeElement).toBe(opener);
  });
});
