import { describe, expect, it } from 'vitest';
import { createElement } from '../lib/element';
import { fingerPans, handleSlop, isMacSecondaryClick, longPressTool, movedBeyond, placeMenu, toggleInSelection, togglesSelection } from './gestures';

const mods = (m: Partial<{ shiftKey: boolean; metaKey: boolean; ctrlKey: boolean }> = {}) => ({ shiftKey: false, metaKey: false, ctrlKey: false, ...m });

describe('adding to the selection', () => {
  it('uses Shift everywhere, ⌘ on a Mac and Ctrl elsewhere', () => {
    expect(togglesSelection(mods({ shiftKey: true }), true)).toBe(true);
    expect(togglesSelection(mods({ shiftKey: true }), false)).toBe(true);
    expect(togglesSelection(mods({ metaKey: true }), true)).toBe(true);
    expect(togglesSelection(mods({ ctrlKey: true }), false)).toBe(true);
    // Ctrl on a Mac is the secondary click, ⌘ off a Mac is the Windows key
    expect(togglesSelection(mods({ ctrlKey: true }), true)).toBe(false);
    expect(togglesSelection(mods({ metaKey: true }), false)).toBe(false);
    expect(togglesSelection(mods(), false)).toBe(false);
  });

  it('treats Ctrl-click with a mouse on a Mac as a right-click', () => {
    expect(isMacSecondaryClick({ ...mods({ ctrlKey: true }), button: 0, pointerType: 'mouse' }, true)).toBe(true);
    expect(isMacSecondaryClick({ ...mods({ ctrlKey: true }), button: 0, pointerType: 'mouse' }, false)).toBe(false);
    expect(isMacSecondaryClick({ ...mods({ ctrlKey: true }), button: 0, pointerType: 'touch' }, true)).toBe(false);
  });

  it('adds a shape, or takes it out, with the rest of its group', () => {
    const a = createElement('rectangle', { id: 'a' });
    const b = createElement('rectangle', { id: 'b', groupIds: ['g'] });
    const c = createElement('rectangle', { id: 'c', groupIds: ['g'] });
    const els = [a, b, c];
    expect(toggleInSelection(['a'], 'b', els)).toEqual(['a', 'b', 'c']);
    expect(toggleInSelection(['a', 'b', 'c'], 'c', els)).toEqual(['a']);
    expect(toggleInSelection(['a', 'b', 'c'], 'a', els)).toEqual(['b', 'c']);
    // no duplicates when part of the group is already in
    expect(toggleInSelection(['b'], 'c', els)).toEqual(['b', 'c']);
  });
});

describe('touch and pen', () => {
  it('gives fingers and pens more reach on handles than a mouse', () => {
    expect(handleSlop('touch')).toBeGreaterThan(handleSlop('pen'));
    expect(handleSlop('pen')).toBeGreaterThan(handleSlop('mouse'));
  });

  it('pans with one finger in pen mode, except with the Select tool', () => {
    expect(fingerPans('freedraw', true)).toBe(true);
    expect(fingerPans('rectangle', true)).toBe(true);
    expect(fingerPans('selection', true)).toBe(false);
    expect(fingerPans('freedraw', false)).toBe(false);
  });

  it('opens the menu on a long press only with the Select and Hand tools', () => {
    expect(longPressTool('selection')).toBe(true);
    expect(longPressTool('hand')).toBe(true);
    expect(longPressTool('freedraw')).toBe(false);
    expect(movedBeyond([0, 0], [6, 8], 10)).toBe(false);
    expect(movedBeyond([0, 0], [9, 8], 10)).toBe(true);
  });
});

describe('placing the context menu', () => {
  const view = { width: 400, height: 300 };
  const size = { width: 200, height: 150 };
  it('opens at the point when there is room', () => {
    expect(placeMenu([10, 10], size, view)).toEqual([10, 10]);
  });
  it('flips left and moves up near the edges', () => {
    expect(placeMenu([390, 290], size, view)).toEqual([190, 142]);
  });
  it('never leaves the screen', () => {
    expect(placeMenu([0, 0], { width: 500, height: 500 }, view)).toEqual([8, 8]);
  });
});
