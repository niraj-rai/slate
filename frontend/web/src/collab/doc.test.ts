import { describe, expect, it } from 'vitest';
import * as Y from 'yjs';
import { LOCAL, REMOTE, elementsOf, readElements, readMeta, writeElements, writeMeta } from './doc';
import { createElement, mutate } from '../lib/element';
import type { XElement } from '../types';
import { para, richPatch, table, tableToPlain } from '../lib/richText';
import { legendItem, legendPatch, moveItem, newLegendData, updateItem } from '../lib/legend';

/** One simulated participant: a Y.Doc plus the store array it shows. */
class Peer {
  doc = new Y.Doc();
  els: XElement[] = [];
  edit(next: XElement[]) {
    const prev = this.els;
    this.doc.transact(() => writeElements(this.doc, prev, next), LOCAL);
    this.els = next;
  }
  refresh() {
    this.els = readElements(this.doc, this.els, 'all');
  }
}

/** Exchanges everything both ways, like a relay delivering all updates. */
function sync(...peers: Peer[]) {
  for (const a of peers)
    for (const b of peers) if (a !== b) Y.applyUpdate(b.doc, Y.encodeStateAsUpdate(a.doc, Y.encodeStateVector(b.doc)), REMOTE);
  peers.forEach((p) => p.refresh());
}

const rect = (id: string, x = 0) => createElement('rectangle', { id, x, y: 0, width: 10, height: 10 });
const shared = (p: Peer) => p.els.map(({ version: _v, ...rest }) => rest);

describe('board document', () => {
  it('syncs lists in notes and table shapes, both ways', () => {
    const a = new Peer();
    const note = createElement('sticky', { id: 'n1', ...richPatch([para('todo'), para('ship', 'bullet'), table(2, 2)]) });
    const grid = createElement('table', { id: 't1', width: 300, height: 120 });
    a.edit([note, grid]);
    const b = new Peer();
    sync(a, b);
    expect(b.els[0].rich).toEqual(note.rich);
    expect(b.els[0].text).toBe(note.text);
    expect(b.els[1].table).toEqual(grid.table);
    // someone else types in a cell
    const rows = [['Name', '', ''], ...grid.table!.rows.slice(1)];
    b.edit([b.els[0], mutate(b.els[1], { table: { ...grid.table!, rows }, text: tableToPlain(rows) })]);
    sync(a, b);
    expect(a.els[1].table!.rows[0][0]).toBe('Name');
  });

  it('syncs legends, their items and layout, both ways', () => {
    const a = new Peer();
    const data = newLegendData([legendItem('rectangle', 'Service', { fill: '#a5d8ff', stroke: '#1971c2' }), legendItem('line', 'Async', { dash: 'dashed', head: true })], { layout: 'horizontal' });
    const key = createElement('legend', { id: 'L1', legend: data });
    a.edit([key]);
    const b = new Peer();
    sync(a, b);
    expect(b.els[0].legend).toEqual(key.legend);
    expect(b.els[0].text).toBe(key.text);
    // someone else renames an item and reorders them
    const next = moveItem(updateItem(data, data.items[1].id, { name: 'Later', desc: 'Happens later' }), data.items[1].id, -1);
    b.edit([mutate(b.els[0], legendPatch(next))]);
    sync(a, b);
    expect(a.els[0].legend!.items.map((i) => i.name)).toEqual(['Later', 'Service']);
    expect(a.els[0].legend!.items[0]).toMatchObject({ desc: 'Happens later', dash: 'dashed', head: true });
  });

  it('round-trips elements and keeps order', () => {
    const a = new Peer();
    const els = [rect('a1'), rect('b2'), createElement('arrow', { id: 'c3', points: [[0, 0], [5, 5]], startBinding: { elementId: 'a1', anchor: [1, 0.5] } })];
    a.edit(els);
    const b = new Peer();
    sync(a, b);
    expect(b.els.map((e) => e.id)).toEqual(['a1', 'b2', 'c3']);
    expect(b.els[2].startBinding).toEqual({ elementId: 'a1', anchor: [1, 0.5] });
    expect(shared(b)).toEqual(shared({ els } as Peer));
  });

  it('writes only the fields that changed', () => {
    const a = new Peer();
    a.edit([rect('a1')]);
    let updates = 0;
    let bytes = 0;
    a.doc.on('update', (u: Uint8Array) => {
      updates++;
      bytes = u.length;
    });
    a.edit([mutate(a.els[0], { x: 42 })]);
    expect(updates).toBe(1);
    expect(bytes).toBeLessThan(60);
  });

  it('merges a concurrent move and recolour of the same shape', () => {
    const a = new Peer();
    a.edit([rect('s1')]);
    const b = new Peer();
    sync(a, b);
    a.edit([mutate(a.els[0], { x: 100 })]);
    b.edit([mutate(b.els[0], { strokeColor: '#e03131' })]);
    sync(a, b);
    for (const p of [a, b]) expect(p.els[0]).toMatchObject({ x: 100, strokeColor: '#e03131' });
  });

  it('picks the same winner on both sides when the same field changes', () => {
    const a = new Peer();
    a.edit([rect('s1')]);
    const b = new Peer();
    sync(a, b);
    a.edit([mutate(a.els[0], { x: 1 })]);
    b.edit([mutate(b.els[0], { x: 2 })]);
    sync(a, b);
    expect(a.els[0].x).toBe(b.els[0].x);
  });

  it('lets a delete win over a concurrent edit', () => {
    const a = new Peer();
    a.edit([rect('s1'), rect('s2')]);
    const b = new Peer();
    sync(a, b);
    a.edit([a.els[1]]);
    b.edit([mutate(b.els[0], { x: 9 }), b.els[1]]);
    sync(a, b);
    expect(a.els.map((e) => e.id)).toEqual(['s2']);
    expect(b.els.map((e) => e.id)).toEqual(['s2']);
  });

  it('merges concurrent reorders and inserts into the same order everywhere', () => {
    const a = new Peer();
    a.edit(['e1', 'e2', 'e3', 'e4'].map((id) => rect(id)));
    const b = new Peer();
    sync(a, b);
    // a brings e1 to front; b sends e4 to back and both insert at the same spot
    a.edit([a.els[1], a.els[2], a.els[3], a.els[0], rect('na')]);
    b.edit([b.els[3], b.els[0], b.els[1], b.els[2], rect('nb')]);
    sync(a, b);
    expect(a.els.map((e) => e.id)).toEqual(b.els.map((e) => e.id));
    expect(new Set(a.els.map((e) => e.id))).toEqual(new Set(['e1', 'e2', 'e3', 'e4', 'na', 'nb']));
  });

  it('gives tied indexes fresh ones on the next local reorder', () => {
    const a = new Peer();
    a.edit([rect('x1'), rect('x2')]);
    // force a tie, as two peers inserting at the same spot would
    a.doc.transact(() => elementsOf(a.doc).get('x2')!.set('index', elementsOf(a.doc).get('x1')!.get('index')), REMOTE);
    a.refresh();
    a.edit([a.els[1], a.els[0], rect('x3')]);
    const keys = a.els.map((e) => elementsOf(a.doc).get(e.id)!.get('index') as string);
    expect(new Set(keys).size).toBe(3);
    const b = new Peer();
    sync(a, b);
    expect(b.els.map((e) => e.id)).toEqual(a.els.map((e) => e.id));
  });

  it('converges after random concurrent edits on three peers', () => {
    let seed = 7;
    const rand = () => ((seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
    const peers = [new Peer(), new Peer(), new Peer()];
    let n = 0;
    for (let round = 0; round < 40; round++) {
      for (const p of peers) {
        const els = [...p.els];
        const op = rand();
        if (op < 0.35 || !els.length) els.push(rect(`r${n++}`, rand() * 100));
        else if (op < 0.6) {
          const i = Math.floor(rand() * els.length);
          els[i] = mutate(els[i], { x: rand() * 100, strokeColor: rand() > 0.5 ? '#000' : '#f00' });
        } else if (op < 0.8) {
          const i = Math.floor(rand() * els.length);
          const [m] = els.splice(i, 1);
          els.splice(Math.floor(rand() * (els.length + 1)), 0, m);
        } else els.splice(Math.floor(rand() * els.length), 1);
        p.edit(els);
      }
      if (round % 3 === 0) sync(peers[0], peers[1]);
      if (round % 5 === 0) sync(peers[1], peers[2]);
    }
    sync(...peers);
    sync(...peers);
    expect(shared(peers[1])).toEqual(shared(peers[0]));
    expect(shared(peers[2])).toEqual(shared(peers[0]));
  });

  it('drops remote elements that fail the checks and keeps the rest', () => {
    const a = new Peer();
    a.doc.transact(() => {
      const m = elementsOf(a.doc);
      const good = new Y.Map<unknown>();
      good.set('type', 'rectangle');
      good.set('x', 5);
      good.set('index', 'a0');
      m.set('ok1', good);
      const bad = new Y.Map<unknown>();
      bad.set('type', 'script');
      bad.set('index', 'a1');
      m.set('bad1', bad);
      const nan = new Y.Map<unknown>();
      nan.set('type', 'ellipse');
      nan.set('x', 'NaN');
      nan.set('width', -5);
      nan.set('link', 'javascript:alert(1)');
      nan.set('index', 'a2');
      m.set('odd1', nan);
    }, REMOTE);
    a.refresh();
    expect(a.els.map((e) => e.id)).toEqual(['ok1', 'odd1']);
    expect(a.els[1].x).toBe(0);
    expect(a.els[1].width).toBe(0);
  });

  it('syncs board settings', () => {
    const a = new Peer();
    a.doc.transact(() => writeMeta(a.doc, null, { boardName: 'Plan', code: 'x', themeId: 't', canvas: { background: '#fff', pattern: 'dots' } }), LOCAL);
    const b = new Peer();
    sync(a, b);
    expect(readMeta(b.doc)).toEqual({ boardName: 'Plan', code: 'x', themeId: 't', canvas: { background: '#fff', pattern: 'dots' } });
  });
});
