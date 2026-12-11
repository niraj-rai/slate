import { beforeAll, describe, expect, it } from 'vitest';
import type { Point, XElement } from '../types';
import { createElement } from '../lib/element';
import { DEFAULT_STYLE } from '../lib/constants';
import { getCommonBounds, getElementBounds } from '../lib/geometry';
import { loadIcons } from '../icons/registry';
import { t } from '../i18n';
import { ALL_PARTS, PART_SETS, buildPart, findPart, partName } from './sets';
import { plan, type How } from './place';
import { isLifeline } from './detect';

beforeAll(() => loadIcons(), 60_000);

const sketch = { ...DEFAULT_STYLE, roughness: 1 };

/** Plans placing part `id` on a board. */
function place(id: string, elements: XElement[], at: Point, how: How = 'tap', selectedIds: string[] = []) {
  const { item, set } = findPart(id)!;
  return plan({ item, set, built: buildPart(item, DEFAULT_STYLE), elements, selectedIds, at, how });
}
const bounds = (els: XElement[]) => getCommonBounds(els)!;
const box = (type: XElement['type'], x: number, y: number, w = 160, h = 80, extra: Partial<XElement> = {}) => createElement(type, { x, y, width: w, height: h, ...extra }, DEFAULT_STYLE);

describe('part sets', () => {
  it('has a set for every kind of diagram, with a translated name', () => {
    expect(PART_SETS.map((s) => s.id)).toEqual(
      expect.arrayContaining(['flowchart', 'swimlane', 'bpmn', 'sequence', 'class', 'state', 'usecase', 'component', 'erd', 'architecture', 'mindmap', 'org', 'kanban', 'wireframe', 'mobile', 'business', 'planning', 'brainstorm', 'slides']),
    );
    for (const s of PART_SETS) {
      expect(t(s.labelKey), s.id).not.toMatch(/^(parts|kc|templates)\./);
      expect(s.items.length, s.id).toBeGreaterThanOrEqual(5);
    }
  });

  it('names every part, once', () => {
    expect(new Set(ALL_PARTS.map((p) => p.item.id)).size).toBe(ALL_PARTS.length);
    for (const { item } of ALL_PARTS) expect(partName(item), item.id).not.toMatch(/^(parts|kc|library|templates)\./);
  });

  it('offers what each kind is made of', () => {
    const ids = (set: string) => PART_SETS.find((s) => s.id === set)!.items.map((i) => i.id);
    expect(ids('kanban')).toEqual(expect.arrayContaining(['kb-column', 'kb-card', 'kb-card-details']));
    expect(ids('swimlane')).toEqual(expect.arrayContaining(['sl-lane', 'sl-phase']));
    expect(ids('sequence')).toEqual(expect.arrayContaining(['seq-participant', 'seq-sync', 'seq-reply', 'seq-self', 'seq-activation']));
    expect(ids('erd')).toEqual(expect.arrayContaining(['erd-entity', 'erd-one-many', 'erd-many-many']));
    expect(ids('flowchart')).toEqual(expect.arrayContaining(['fc-start', 'fc-process', 'fc-decision', 'fc-io']));
    expect(ids('wireframe')).toEqual(expect.arrayContaining(['browser', 'button-primary', 'input', 'header']));
    expect(ids('mobile')).toEqual(expect.arrayContaining(['iphone-portrait', 'ipad-landscape', 'nav-ios']));
    expect(ids('architecture').filter((i) => /^arch-(aws|azure|gcp)-/.test(i)).length).toBeGreaterThanOrEqual(6);
  });

  it.each(ALL_PARTS.map((p) => [p.item.id, p.item] as const))('%s builds, tagged and grouped', (_, item) => {
    const els = buildPart(item, sketch);
    expect(els.length).toBeGreaterThan(0);
    expect(els.every((e) => [e.x, e.y, e.width, e.height].every(Number.isFinite))).toBe(true);
    expect(els.every((e) => e.meta?.part === item.id)).toBe(true);
    expect(els.filter((e) => e.type === 'icon').every((e) => e.icon)).toBe(true);
    if (els.length > 1) expect(new Set(els.map((e) => e.groupIds.at(-1))).size).toBe(1);
  });

  it('draws crow’s feet on ERD relationships', () => {
    const [one] = buildPart(findPart('erd-one-many')!.item, DEFAULT_STYLE);
    expect([one.startArrowhead, one.endArrowhead]).toEqual(['bar', 'crowfoot']);
  });
});

describe('placing parts', () => {
  it('centres a part where it was dropped', () => {
    const p = place('fc-process', [], [500, 300], 'drop');
    const b = bounds(p.add);
    expect([(b.minX + b.maxX) / 2, (b.minY + b.maxY) / 2]).toEqual([500, 300]);
  });

  describe('kanban', () => {
    const cols = () => [
      { ...box('frame', 0, 0, 220, 640), name: 'To do' },
      { ...box('frame', 240, 0, 220, 640), name: 'Doing' },
    ];
    it('drops a card into the column under it, below its cards', () => {
      const [todo, doing] = cols();
      const card = box('sticky', 260, 30, 180, 110);
      const p = place('kb-card', [todo, doing, card], [350, 500], 'drop');
      const b = bounds(p.add);
      expect(b.minX).toBeCloseTo(240 + (220 - 180) / 2);
      expect(b.minY).toBeCloseTo(30 + 110 + 16);
      expect(p.into).toEqual({ kind: 'column', name: 'Doing' });
    });
    it('puts a tapped card in the nearest column', () => {
      const [todo, doing] = cols();
      const p = place('kb-card-details', [todo, doing], [-100, 200]);
      expect(p.into).toEqual({ kind: 'column', name: 'To do' });
      expect(bounds(p.add).minY).toBe(30);
    });
    it('grows the row of columns when a column is full', () => {
      const [todo, doing] = cols();
      const cards = [0, 1, 2, 3].map((i) => box('sticky', 20, 30 + i * 140, 180, 120));
      const p = place('kb-card', [todo, doing, ...cards], [100, 100], 'drop');
      expect(p.patch.get(todo.id)?.height).toBeGreaterThan(640);
      expect(p.patch.get(doing.id)?.height).toBe(p.patch.get(todo.id)?.height);
    });
    it('drops a card outside every column where it fell', () => {
      const p = place('kb-card', cols(), [900, 900], 'drop');
      expect(p.into).toBeUndefined();
    });
    it('adds a column at the end of the row, as tall as the others', () => {
      const p = place('kb-column', cols(), [100, 100]);
      const [col] = p.add;
      expect([col.x, col.y, col.width, col.height]).toEqual([480, 0, 220, 640]);
    });
  });

  describe('swimlanes', () => {
    it('stacks a new lane under the last one, as wide', () => {
      const lanes = buildPart(findPart('lanes-h')!.item, DEFAULT_STYLE);
      const lb = bounds(lanes);
      const p = place('sl-lane', lanes, [0, 0]);
      const b = bounds(p.add);
      expect(b.minX).toBeCloseTo(lb.minX);
      expect(b.minY).toBeCloseTo(lb.maxY);
      expect(b.maxX - b.minX).toBeCloseTo(lb.maxX - lb.minX);
    });
    it('puts a phase after the last phase', () => {
      const first = buildPart(findPart('sl-phase')!.item, DEFAULT_STYLE);
      const p = place('sl-phase', first, [900, 900]);
      expect(bounds(p.add).minX).toBeCloseTo(bounds(first).maxX);
      expect(bounds(p.add).minY).toBeCloseTo(bounds(first).minY);
    });
    it('centres a step dropped in a lane on the lane', () => {
      const lane = buildPart(findPart('sl-lane')!.item, DEFAULT_STYLE);
      const body = lane[1];
      const p = place('sl-step', lane, [body.x + 200, body.y + 20], 'drop');
      const b = bounds(p.add);
      expect((b.minY + b.maxY) / 2).toBeCloseTo(body.y + body.height / 2);
    });
  });

  describe('sequence diagrams', () => {
    const lifelines = () => {
      const a = buildPart(findPart('seq-participant')!.item, DEFAULT_STYLE);
      const b = buildPart(findPart('seq-participant')!.item, DEFAULT_STYLE).map((e) => ({ ...e, x: e.x + 260 }));
      return [...a, ...b];
    };
    const xs = (els: XElement[]) => els.filter(isLifeline).map((e) => getElementBounds(e).minX);

    it('lines a new participant up after the last', () => {
      const els = lifelines();
      const p = place('seq-participant', els, [0, 0]);
      const [x] = xs(p.add);
      expect(x).toBe(Math.max(...xs(els)) + 200);
      expect(getElementBounds(p.add.find(isLifeline)!).minY).toBeCloseTo(getElementBounds(els.find(isLifeline)!).minY);
    });
    it('draws a message from one lifeline to the next', () => {
      const els = lifelines();
      const [l1, l2] = xs(els);
      const p = place('seq-sync', els, [l1 + 100, 200], 'drop');
      const msg = p.add[0];
      const pts = msg.points!.map(([x, y]) => [msg.x + x, msg.y + y]);
      expect(pts[0]).toEqual([l1, 200]);
      expect(pts.at(-1)).toEqual([l2, 200]);
      expect(p.into).toEqual({ kind: 'between' });
    });
    it('draws a reply back the other way, below the last message', () => {
      const els = lifelines();
      const [l1, l2] = xs(els);
      const first = place('seq-sync', els, [l1 + 100, 150], 'drop').add[0];
      const p = place('seq-reply', [...els, first], [l1 + 100, 0]);
      const msg = p.add[0];
      const pts = msg.points!.map(([x, y]) => [msg.x + x, msg.y + y]);
      expect(pts[0][0]).toBe(l2);
      expect(pts.at(-1)![0]).toBe(l1);
      expect(pts[0][1]).toBe(190);
    });
    it('goes between the two participants picked, in that order', () => {
      const a = lifelines();
      const c = buildPart(findPart('seq-participant')!.item, DEFAULT_STYLE).map((e) => ({ ...e, x: e.x + 520 }));
      const els = [...a, ...c];
      const [l1, , l3] = xs(els);
      const p = place('seq-async', els, [0, 0], 'tap', [c[0].id, a[0].id]);
      const msg = p.add[0];
      const pts = msg.points!.map(([x]) => msg.x + x);
      expect([pts[0], pts.at(-1)]).toEqual([l3, l1]);
    });
    it('makes the lifelines longer for a message below their ends', () => {
      const els = lifelines();
      const p = place('seq-sync', els, [100, 2000], 'drop');
      expect(p.patch.size).toBe(2);
    });
    it('puts a self-message and an activation bar on the nearest lifeline', () => {
      const els = lifelines();
      const [, l2] = xs(els);
      const self = place('seq-self', els, [l2 + 30, 200], 'drop').add[0];
      expect(getElementBounds(self).minX).toBeCloseTo(l2);
      const bar = place('seq-activation', els, [l2 - 20, 200], 'drop').add[0];
      expect(bar.x + bar.width / 2).toBeCloseTo(l2);
    });
  });

  describe('joining parts', () => {
    it('puts a node next to the selected shape and joins them', () => {
      const a = box('rectangle', 0, 0);
      const p = place('fc-decision', [a], [900, 900], 'tap', [a.id]);
      const arrow = p.add.find((e) => e.type === 'arrow')!;
      expect(arrow.startBinding?.elementId).toBe(a.id);
      expect(arrow.endBinding?.elementId).toBe(p.add[0].id);
      // flowcharts run down the page
      expect(bounds(p.add.filter((e) => e !== arrow)).minY).toBeGreaterThan(80);
      expect(p.into).toEqual({ kind: 'connected' });
    });
    it('joins two selected entities with a crow’s-foot relationship', () => {
      const a = buildPart(findPart('erd-entity')!.item, DEFAULT_STYLE);
      const b = buildPart(findPart('erd-entity')!.item, DEFAULT_STYLE).map((e) => ({ ...e, x: e.x + 400 }));
      const p = place('erd-one-many', [...a, ...b], [0, 0], 'tap', [a[1].id, b[1].id]);
      expect(p.add).toHaveLength(1);
      const [rel] = p.add;
      expect([rel.startArrowhead, rel.endArrowhead]).toEqual(['bar', 'crowfoot']);
      // to each entity's outline, not a row inside it
      expect(rel.startBinding?.elementId).toBe(a[0].id);
      expect(rel.endBinding?.elementId).toBe(b[0].id);
    });
    it('joins an org chart’s new person below the selected one with a plain line', () => {
      const boss = buildPart(findPart('org-person')!.item, DEFAULT_STYLE);
      const p = place('org-person', boss, [0, 0], 'tap', [boss[0].id]);
      const line = p.add.find((e) => e.type === 'arrow')!;
      expect(line.endArrowhead).toBe('none');
      expect(line.routing).toBe('elbow');
      expect(bounds(p.add.filter((e) => e !== line)).minY).toBeGreaterThan(bounds(boss).maxY);
    });
    it('places a connector on its own with nothing selected', () => {
      const p = place('cls-inherit', [], [100, 100], 'drop');
      expect(p.add[0].startBinding ?? null).toBeNull();
    });
  });

  it('lines slides up after the last one', () => {
    const slide = { ...box('frame', 0, 0, 960, 540), name: 'Intro' };
    const p = place('sl-slide', [slide], [0, 0]);
    expect([p.add[0].x, p.add[0].y]).toEqual([1060, 0]);
  });
});
