import { beforeEach, describe, expect, it } from 'vitest';
import { useStore } from '../store/store';
import { createElement } from '../lib/element';
import { runPlan, undoPlan } from './ops';
import { checkOps } from '../copilot/tools/ops';
import type { XElement } from '../types';

/** A plan Copilot proposed, run on the board as the person applies it, and taken back. */

const box = (id: string, text: string, x = 0, y = 0) => ({ ...createElement('rectangle', { x, y, width: 100, height: 60, text }), id });

function board(elements: XElement[]) {
  useStore.setState({ boardId: 'b1', boardName: 'Board', elements, selectedIds: [], past: [], future: [], viewOnly: false, liveHistory: null });
}

const els = () => useStore.getState().elements;
const plan = (raw: unknown[]) => checkOps(raw).ops;

describe('running a plan on the board', () => {
  beforeEach(() => board([box('api', 'API'), box('db', 'Database', 300, 0)]));

  it('makes every change as one undo step, a ref naming what an earlier operation made', async () => {
    const outcome = await runPlan(
      plan([
        { op: 'add', ref: 'cache', shape: 'cylinder', text: 'Cache', near: 'api', side: 'below', fill: 'blue' },
        { op: 'connect', from: 'api', to: 'cache', label: 'reads' },
        { op: 'style', ids: ['db'], stroke: 'red', strokeStyle: 'dashed' },
        { op: 'update', ids: ['api'], text: 'Gateway' },
      ]),
    );
    expect(outcome.outcomes.every((o) => o.ok)).toBe(true);
    const cache = els().find((e) => e.text === 'Cache')!;
    expect(cache.type).toBe('cylinder');
    expect(cache.backgroundColor).toBe('#d0ebff');
    // below the shape it was placed near
    expect(cache.y).toBeGreaterThan(60);
    const arrow = els().find((e) => e.type === 'arrow')!;
    expect([arrow.startBinding?.elementId, arrow.endBinding?.elementId, arrow.text]).toEqual(['api', cache.id, 'reads']);
    expect(outcome.made).toEqual({ cache: cache.id });
    expect(els().find((e) => e.id === 'db')).toMatchObject({ strokeColor: '#e03131', strokeStyle: 'dashed' });
    expect(els().find((e) => e.id === 'api')!.text).toBe('Gateway');

    // one step: one undo takes the whole plan back
    expect(useStore.getState().past).toHaveLength(1);
    useStore.getState().undo();
    expect(els().map((e) => e.text)).toEqual(['API', 'Database']);
  });

  it('runs what it can, and says why the rest didn’t', async () => {
    const outcome = await runPlan(plan([{ op: 'delete', ids: ['ghost'] }, { op: 'add', shape: 'text', text: 'Note' }, { op: 'template', id: 'no-such-template' }]));
    expect(outcome.outcomes.map((o) => o.ok)).toEqual([false, true, false]);
    expect(outcome.outcomes[0].problem).toBe('The elements it names aren’t on the board.');
    expect(outcome.outcomes[2].problem).toBe('There’s nothing called “no-such-template” in the library.');
    expect(els().some((e) => e.text === 'Note')).toBe(true);
  });

  it('groups, aligns and deletes the elements it names', async () => {
    await runPlan(plan([{ op: 'align', ids: ['api', 'db'], to: 'top' }, { op: 'group', ids: ['api', 'db'] }]));
    const [a, b] = els();
    expect(a.groupIds).toHaveLength(1);
    expect(a.groupIds).toEqual(b.groupIds);
    await runPlan(plan([{ op: 'delete', ids: ['db'] }]));
    expect(els().map((e) => e.id)).toEqual(['api']);
  });

  it('changes nothing on a view-only board', async () => {
    useStore.setState({ viewOnly: true });
    const outcome = await runPlan(plan([{ op: 'add', shape: 'rectangle', text: 'X' }]));
    expect(outcome.outcomes[0].ok).toBe(false);
    expect(outcome.undo).toBeNull();
    expect(els()).toHaveLength(2);
  });
});

describe('taking a plan back from its card', () => {
  beforeEach(() => board([box('api', 'API'), box('db', 'Database', 300, 0)]));

  it('removes what it added, restores what it removed or changed, and keeps what the person did since', async () => {
    const outcome = await runPlan(plan([{ op: 'add', shape: 'sticky', text: 'Idea' }, { op: 'delete', ids: ['db'] }, { op: 'update', ids: ['api'], text: 'Gateway' }]));
    // the person adds something of their own afterwards
    useStore.getState().addElements([box('mine', 'Mine', 0, 300)]);
    expect(undoPlan(outcome.undo!)).toBe(true);
    expect(els().map((e) => e.text).sort()).toEqual(['API', 'Database', 'Mine']);
    // and the undo is a step of its own: undone, the plan's changes are back
    useStore.getState().undo();
    expect(els().map((e) => e.text).sort()).toEqual(['Gateway', 'Idea', 'Mine']);
  });

  it('is refused on another board', async () => {
    const outcome = await runPlan(plan([{ op: 'add', shape: 'text', text: 'Note' }]));
    useStore.setState({ boardId: 'other' });
    expect(undoPlan(outcome.undo!)).toBe(false);
  });
});

describe('auto-layout', () => {
  it('lays out connected shapes with the board’s own auto-layout, as one step, keeping the selection', async () => {
    const a = box('a', 'A', 500, 500);
    const b = box('b', 'B', 500, 500);
    const c = box('c', 'C', 900, 100);
    const arrow = { ...createElement('arrow', { startBinding: { elementId: 'a' }, endBinding: { elementId: 'b' }, points: [[0, 0], [1, 1]] }), id: 'ab' };
    useStore.getState().set({ elements: [a, b, c, arrow], selectedIds: ['c'] });
    const { outcomes, undo } = await runPlan(checkOps([{ op: 'layout', ids: ['a', 'b'] }]).ops);
    expect(outcomes.every((o) => o.ok)).toBe(true);
    const at = (id: string) => useStore.getState().elements.find((e) => e.id === id)!;
    expect(at('b').y).toBeGreaterThan(at('a').y + 60);
    expect(at('c')).toEqual(c);
    expect(useStore.getState().selectedIds).toEqual(['c']);
    expect(undo).not.toBeNull();
    useStore.getState().undo();
    expect(at('b').y).toBe(500);
  });

  it('keeps the way shapes already flow when the plan names no direction', async () => {
    const a = box('a', 'A', 0, 0);
    const b = box('b', 'B', 400, 30);
    const arrow = { ...createElement('arrow', { startBinding: { elementId: 'a' }, endBinding: { elementId: 'b' }, points: [[0, 0], [1, 1]] }), id: 'ab' };
    useStore.getState().set({ elements: [a, b, arrow], selectedIds: [] });
    const { outcomes } = await runPlan(checkOps([{ op: 'layout' }]).ops);
    expect(outcomes.every((o) => o.ok)).toBe(true);
    const at = (id: string) => useStore.getState().elements.find((e) => e.id === id)!;
    expect(at('b').x).toBeGreaterThan(at('a').x + 100); // still left to right
    expect(at('b').y).toBe(at('a').y);
  });

  it('says so when there is nothing to lay out', async () => {
    useStore.getState().set({ elements: [box('a', 'A')], selectedIds: [] });
    const { outcomes } = await runPlan(checkOps([{ op: 'layout' }]).ops);
    expect(outcomes[0].ok).toBe(false);
  });
});
