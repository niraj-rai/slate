import { beforeAll, describe, expect, it } from 'vitest';
import type { XElement } from '../types';
import { createElement, normalizeLinear } from './element';
import { autoAnimateOn, autoEffect, autoScope, autoState, isDataStore, planAutoAnimate } from './autoAnimate';
import { cleanAnimation, loopStyle } from './animation';
import { generateFromCode } from '../dsl/generate';
import { lintCode } from '../dsl/lint';
import { loadIcons } from '../icons/registry';

const box = (props: Partial<XElement> = {}) => createElement('rectangle', { width: 100, height: 60, ...props });
function arrow(props: Partial<XElement> = {}, pts: [number, number][] = [[0, 0], [300, 0]]) {
  const el = createElement('arrow', { startArrowhead: 'none', endArrowhead: 'arrow', ...props });
  return { ...el, ...normalizeLinear(el, pts) };
}
const apply = (els: XElement[], selected: string[] = []) => {
  const plan = planAutoAnimate(els, selected);
  return { plan, els: els.map((e) => (plan.patches.has(e.id) ? { ...e, animation: plan.patches.get(e.id) } : e)) };
};

describe('Animate board', () => {
  it('sets arrows and lines flowing and leaves shapes still', () => {
    const a = box();
    const b = box({ x: 400 });
    const ab = arrow({ startBinding: { elementId: a.id }, endBinding: { elementId: b.id } });
    const line = { ...createElement('line', {}), ...normalizeLinear(createElement('line', {}), [[0, 0], [0, 200]]) };
    const { plan, els } = apply([a, b, ab, line]);
    expect(plan.mode).toBe('on');
    expect(els.find((e) => e.id === ab.id)!.animation).toEqual({ effect: 'flow', auto: true });
    expect(els.find((e) => e.id === line.id)!.animation).toEqual({ effect: 'flow', auto: true });
    expect(els.find((e) => e.id === a.id)!.animation).toBeUndefined();
    expect(loopStyle(els.find((e) => e.id === ab.id)!)).not.toBeNull();
  });

  it('sends dots into databases, queues and storage', () => {
    const api = box({ text: 'API' });
    const db = createElement('cylinder', { width: 80, height: 80, x: 400 });
    const queue = box({ text: 'Orders queue', x: 400, y: 200 });
    const toDb = arrow({ startBinding: { elementId: api.id }, endBinding: { elementId: db.id } });
    const toQueue = arrow({ startBinding: { elementId: api.id }, endBinding: { elementId: queue.id } });
    const byId = new Map([api, db, queue].map((e) => [e.id, e]));
    expect(autoEffect(toDb, byId)?.effect).toBe('dots');
    expect(autoEffect(toQueue, byId)?.effect).toBe('dots');
    expect(isDataStore(box({ text: 'Checkout' }))).toBe(false);
    expect(isDataStore(createElement('icon', { icon: { id: 'lucide:database', viewBox: '0 0 24 24', mode: 'stroke', nodes: [] } }))).toBe(true);
  });

  it('flows towards the head of an arrow drawn backwards', () => {
    const back = arrow({ startArrowhead: 'arrow', endArrowhead: 'none' });
    expect(autoEffect(back, new Map())).toEqual({ effect: 'flow', reverse: true, auto: true });
  });

  it('keeps hand-set effects and locked elements as they are', () => {
    const own = arrow({ animation: { effect: 'dots', speed: 'fast' } });
    const locked = arrow({ locked: true });
    const { plan } = apply([own, locked]);
    expect(plan.mode).toBe('none');
  });

  it('turns off only what it added, in one go, keeping entrances', () => {
    const own = arrow({ animation: { effect: 'dots' } });
    const plain = arrow({ animation: { entrance: 'fade' } });
    const bare = arrow();
    const on = apply([own, plain, bare]).els;
    expect(autoAnimateOn(on)).toBe(true);
    const off = apply(on);
    expect(off.plan.mode).toBe('off');
    expect(off.els.map((e) => e.animation)).toEqual([{ effect: 'dots' }, { entrance: 'fade' }, undefined]);
    expect(autoAnimateOn(off.els)).toBe(false);
  });

  it('acts on the selection only when something is selected', () => {
    const a1 = arrow();
    const a2 = arrow();
    const { els } = apply([a1, a2], [a2.id]);
    expect(els[0].animation).toBeUndefined();
    expect(els[1].animation?.auto).toBe(true);
    // with nothing selected the board is "mixed": a press adds the rest, the next one turns it all off
    expect(autoState(els)).toBe('mixed');
    const all = apply(els);
    expect(all.plan.mode).toBe('on');
    expect([...all.plan.patches.keys()]).toEqual([a1.id]);
    expect(autoState(all.els)).toBe(true);
    expect(apply(all.els).plan.mode).toBe('off');
  });

  it('counts what sits inside a selected frame', () => {
    const frame = createElement('frame', { x: -50, y: -50, width: 500, height: 200 });
    const inside = arrow();
    const outside = arrow({}, [[0, 600], [300, 600]]);
    expect(autoScope([frame, inside, outside], [frame.id]).map((e) => e.id)).toEqual([frame.id, inside.id]);
    const { els } = apply([frame, inside, outside], [frame.id]);
    expect(els[1].animation?.auto).toBe(true);
    expect(els[2].animation).toBeUndefined();
  });

  it('keeps its mark through clean-up, so an entrance added later does not make the effect hand-set', () => {
    expect(cleanAnimation({ effect: 'flow', auto: true, entrance: 'fade' })).toEqual({ effect: 'flow', auto: true, entrance: 'fade' });
    expect(cleanAnimation({ effect: 'none', auto: true })).toBeUndefined();
  });
});

describe('animate auto in diagram code', () => {
  beforeAll(() => loadIcons(), 60_000);

  it('animates every edge without its own effect', async () => {
    const { elements, errors } = await generateFromCode('animate auto\nAPI > Orders DB [shape: cylinder]\nAPI > Worker: [animate: dots]\nWorker > Report');
    expect(errors).toEqual([]);
    const arrows = elements.filter((e) => e.type === 'arrow');
    expect(arrows).toHaveLength(3);
    expect(arrows.map((a) => a.animation?.effect).sort()).toEqual(['dots', 'dots', 'flow']);
    expect(arrows.filter((a) => a.animation?.auto)).toHaveLength(2);
  });

  it('respects an edge that says animate: none, and keeps speed and direction written for an edge', async () => {
    const { elements } = await generateFromCode('animate:auto\nA > B: [animate: none]\nA > C: [speed: fast, reverse: true]\nA > D');
    const byTo = (name: string) => elements.find((e) => e.type === 'arrow' && elements.find((n) => n.id === e.endBinding?.elementId)?.text === name)!;
    expect(loopStyle(byTo('B'))).toBeNull();
    expect(byTo('C').animation).toEqual({ effect: 'flow', speed: 'fast', reverse: true, auto: true });
    expect(byTo('D').animation).toEqual({ effect: 'flow', auto: true });
  });

  it('is a known setting for the code checker', () => {
    expect(lintCode('animate auto\nA > B').filter((p) => p.severity !== 'info')).toEqual([]);
    expect(lintCode('animate sometimes\nA > B').some((p) => p.severity === 'warning')).toBe(true);
  });
});
