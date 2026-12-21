import { beforeEach, describe, expect, it } from 'vitest';
import { createElement } from '../lib/element';
import { getAction } from '../actions/registry';
import { useStore } from '../store/store';
import { clipboard } from '../lib/boardActions';
import { pasteFromClipboard } from '../lib/paste';
import { buildContextMenu, type MenuEntry } from './contextMenuModel';

const ids = (entries: MenuEntry[]): string[] =>
  entries.flatMap((e) => (e.kind === 'action' ? [e.id] : e.kind === 'submenu' ? ids(e.items) : []));

const base = { grid: true, snap: false, viewOnly: false };
const a = createElement('rectangle', { id: 'a' });
const b = createElement('rectangle', { id: 'b', groupIds: ['g'] });
const c = createElement('rectangle', { id: 'c', groupIds: ['g'], locked: true });

describe('context menu entries', () => {
  it('on empty canvas: paste, select all, auto-layout, convert to code, grid and zoom', () => {
    const entries = buildContextMenu('canvas', { ...base, elements: [a], selectedIds: [] });
    expect(ids(entries)).toEqual(['paste', 'selectAll', 'layout.auto', 'layout.vertical', 'layout.horizontal', 'convertToCode', 'insertTableShape', 'insertLegend', 'insertImage', 'grid', 'snap', 'zoomIn', 'zoomOut', 'zoomReset', 'zoomFit']);
    expect(entries.find((e) => e.kind === 'action' && e.id === 'grid')).toMatchObject({ checked: true });
    expect(entries.find((e) => e.kind === 'action' && e.id === 'snap')).toMatchObject({ checked: false });
  });

  it('on one shape: clipboard, order, lock, without group or align', () => {
    const list = ids(buildContextMenu('selection', { ...base, elements: [a, b], selectedIds: ['a'] }));
    for (const id of ['cut', 'copy', 'paste', 'duplicate', 'delete', 'editText', 'bringForward', 'bringToFront', 'sendBackward', 'sendToBack', 'lock', 'zoomSelection']) expect(list).toContain(id);
    expect(list).not.toContain('group');
    expect(list).not.toContain('ungroup');
    expect(list).not.toContain('align.left');
    expect(list).not.toContain('layout.vertical');
  });

  it('auto-layout on several shapes, on a diagram from code, and not on an empty board', () => {
    expect(ids(buildContextMenu('selection', { ...base, elements: [a, b], selectedIds: ['a', 'b'] }))).toEqual(expect.arrayContaining(['layout.vertical', 'layout.horizontal']));
    const coded = createElement('rectangle', { id: 'd', meta: { source: 'code', diagram: 'x' } });
    expect(ids(buildContextMenu('selection', { ...base, elements: [coded], selectedIds: ['d'] }))).toContain('layout.horizontal');
    expect(ids(buildContextMenu('canvas', { ...base, elements: [], selectedIds: [] }))).not.toContain('layout.vertical');
  });

  it('converts the selection, or the whole board, to code, but not an empty board', () => {
    expect(ids(buildContextMenu('selection', { ...base, elements: [a, b], selectedIds: ['a'] }))).toContain('convertToCode');
    expect(ids(buildContextMenu('canvas', { ...base, elements: [a], selectedIds: [] }))).toContain('convertToCode');
    expect(ids(buildContextMenu('canvas', { ...base, elements: [], selectedIds: [] }))).not.toContain('convertToCode');
  });

  it('on several shapes: group, ungroup when grouped, align, and distribute from three', () => {
    const two = buildContextMenu('selection', { ...base, elements: [a, b, c], selectedIds: ['a', 'b'] });
    expect(ids(two)).toEqual(expect.arrayContaining(['group', 'ungroup', 'align.left', 'align.bottom']));
    expect(ids(two)).not.toContain('distribute.h');
    expect(two.some((e) => e.kind === 'submenu' && e.label === 'canvas.menuAlign')).toBe(true);
    expect(ids(buildContextMenu('selection', { ...base, elements: [a, b, c], selectedIds: ['a', 'b', 'c'] }))).toContain('distribute.v');
  });

  it('shows lock as checked when everything selected is locked', () => {
    const entries = buildContextMenu('selection', { ...base, elements: [a, b, c], selectedIds: ['c'] });
    expect(entries.find((e) => e.kind === 'action' && e.id === 'lock')).toMatchObject({ checked: true });
  });

  it('offers only copying and looking around on a view-only board', () => {
    expect(ids(buildContextMenu('selection', { ...base, viewOnly: true, elements: [a], selectedIds: ['a'] }))).toEqual(['copy', 'zoomSelection']);
    expect(ids(buildContextMenu('canvas', { ...base, viewOnly: true, elements: [a], selectedIds: [] }))).not.toContain('paste');
  });

  it('only uses commands from the actions registry', () => {
    const all = [
      ...ids(buildContextMenu('canvas', { ...base, elements: [a], selectedIds: [] })),
      ...ids(buildContextMenu('selection', { ...base, elements: [a, b, c], selectedIds: ['a', 'b', 'c'] })),
    ];
    all.forEach((id) => expect(getAction(id), id).toBeDefined());
  });
});

describe('Paste from the menu', () => {
  beforeEach(() => {
    useStore.setState({ elements: [], selectedIds: [], past: [], future: [], viewOnly: false, presenting: null });
    clipboard.elements = [];
  });

  it('pastes what was copied here at the given point when the clipboard can’t be read', async () => {
    clipboard.elements = [createElement('rectangle', { id: 'src', x: 0, y: 0, width: 40, height: 20 })];
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { readText: () => Promise.reject(new Error('denied')) } });
    await pasteFromClipboard([500, 300]);
    const { elements } = useStore.getState();
    expect(elements).toHaveLength(1);
    expect(elements[0].id).not.toBe('src');
    expect(elements[0].x + elements[0].width / 2).toBeCloseTo(500);
    expect(elements[0].y + elements[0].height / 2).toBeCloseTo(300);
  });

  it('pastes clipboard text as a text element', async () => {
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { readText: () => Promise.resolve('hello') } });
    await pasteFromClipboard([0, 0]);
    expect(useStore.getState().elements[0]).toMatchObject({ type: 'text', text: 'hello' });
  });
});
