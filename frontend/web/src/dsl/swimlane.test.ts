import { beforeAll, describe, expect, it } from 'vitest';
import { parseDiagram } from './parser';
import { generateFromCode } from './generate';
import { lintCode } from './lint';
import { formatCode } from './format';
import { SAMPLE_CODE } from './samples';
import { loadIcons } from '../icons/registry';
import type { XElement } from '../types';

beforeAll(() => loadIcons(), 60_000);

const node = (els: XElement[], name: string) => els.find((e) => e.meta?.node === name)!;
const lane = (els: XElement[], name: string) => els.filter((e) => e.meta?.lane === name);
const cx = (e: XElement) => e.x + e.width / 2;
const cy = (e: XElement) => e.y + e.height / 2;
const inside = (e: XElement, box: XElement) => e.x >= box.x && e.y >= box.y && e.x + e.width <= box.x + box.width && e.y + e.height <= box.y + box.height;

describe('swimlane parsing', () => {
  it('reads lanes, phases and the phase of each step', () => {
    const d = parseDiagram(SAMPLE_CODE.crossFunctional);
    expect(d.kind).toBe('swimlane');
    expect(d.errors).toEqual([]);
    expect(d.phases).toEqual(['Discover', 'Build', 'Release']);
    expect([...d.groups.keys()]).toEqual(['Product', 'Design', 'Engineering', 'QA']);
    expect(d.nodes.get('Implement')).toMatchObject({ parent: 'Engineering', attrs: { phase: 'Build' } });
  });

  it('accepts the other names for the diagram type and for lanes', () => {
    for (const kind of ['swimlanes', 'lanes', 'cross-functional']) expect(parseDiagram(`${kind}\npool Team {\n  A\n}`).kind).toBe('swimlane');
    const d = parseDiagram('swimlane\npool Team {\n  A\n}\ngroup Other {\n  B\n}');
    expect([...d.groups.keys()]).toEqual(['Team', 'Other']);
  });

  it('only reads "phases" in swimlanes, so flowcharts can still have a box called "Phase 1"', () => {
    expect(parseDiagram('Phase 1 > Phase 2').nodes.has('Phase 1')).toBe(true);
    expect(parseDiagram('phases A, B').phases).toBeUndefined();
  });
});

describe('swimlane layout', () => {
  it('draws a header and a body per lane, with each step inside its lane', async () => {
    const { elements, errors } = await generateFromCode(SAMPLE_CODE.swimlane);
    expect(errors).toEqual([]);
    for (const [name, steps] of [
      ['Customer', ['Place order', 'Receive parcel']],
      ['Sales', ['Check order', 'In stock?', 'Back-order']],
      ['Warehouse', ['Pick and pack', 'Ship']],
      ['Finance', ['Send invoice']],
    ] as const) {
      const [body, header] = lane(elements, name);
      expect(header.text).toBe(name);
      for (const s of steps) expect(inside(node(elements, s), body), `${s} in ${name}`).toBe(true);
    }
  });

  it('runs the steps left to right along the arrows, and stacks the lanes top to bottom', async () => {
    const { elements } = await generateFromCode(SAMPLE_CODE.swimlane);
    const order = ['Place order', 'Check order', 'In stock?', 'Pick and pack', 'Ship', 'Receive parcel'];
    order.slice(1).forEach((s, i) => expect(cx(node(elements, s))).toBeGreaterThan(cx(node(elements, order[i]))));
    // the loop back (Back-order --> Check order) doesn't push Check order to the right
    expect(cx(node(elements, 'Back-order'))).toBeGreaterThan(cx(node(elements, 'Check order')));
    expect(lane(elements, 'Sales')[0].y).toBeGreaterThan(lane(elements, 'Customer')[0].y);
    // arrows connect the steps and are elbow-routed; the loop back curves below the row
    const arrows = elements.filter((e) => e.type === 'arrow');
    expect(arrows).toHaveLength(8);
    expect(arrows.every((a) => a.startBinding && a.endBinding)).toBe(true);
    const loop = arrows.find((a) => a.text === 'restocked')!;
    expect(arrows.filter((a) => a !== loop).every((a) => a.routing === 'elbow')).toBe(true);
    expect(loop.routing).toBe('curved');
    const diamond = node(elements, 'In stock?');
    expect(loop.y + Math.max(...loop.points!.map((p) => p[1]))).toBeGreaterThan(diamond.y + diamond.height);
  });

  it('keeps every step inside its phase column', async () => {
    const { elements } = await generateFromCode(SAMPLE_CODE.crossFunctional);
    const phase = (p: string) => elements.find((e) => e.type === 'rectangle' && e.meta?.phase === p)!;
    const d = parseDiagram(SAMPLE_CODE.crossFunctional);
    d.nodes.forEach((n) => {
      const col = phase(n.attrs.phase);
      const el = node(elements, n.name);
      expect(cx(el), n.name).toBeGreaterThan(col.x);
      expect(cx(el), n.name).toBeLessThan(col.x + col.width);
    });
    // phases follow each other, and dashed separators sit between them
    expect(phase('Build').x).toBeGreaterThan(phase('Discover').x);
    expect(phase('Release').x).toBeGreaterThan(phase('Build').x);
    expect(elements.filter((e) => e.type === 'line' && e.meta?.phase)).toHaveLength(2);
  });

  it('gives an empty phase a column of its own', async () => {
    const { elements } = await generateFromCode('swimlane\nphases A, B, C\nlane L {\n  One [phase: A]\n  Three [phase: C]\n}\nOne > Three');
    const phase = (p: string) => elements.find((e) => e.meta?.phase === p && e.type === 'rectangle')!;
    expect(phase('B').width).toBeGreaterThan(0);
    expect(cx(node(elements, 'Three'))).toBeGreaterThan(phase('B').x + phase('B').width);
  });

  it('turns the lanes into columns with direction down', async () => {
    const { elements } = await generateFromCode(SAMPLE_CODE.swimlane.replace('direction right', 'direction down'));
    expect(lane(elements, 'Sales')[0].x).toBeGreaterThan(lane(elements, 'Customer')[0].x);
    expect(cy(node(elements, 'Ship'))).toBeGreaterThan(cy(node(elements, 'Place order')));
    expect(inside(node(elements, 'Ship'), lane(elements, 'Warehouse')[0])).toBe(true);
  });

  it('runs the other way with direction left', async () => {
    const { elements } = await generateFromCode('swimlane\ndirection left\nlane L {\n  A\n  B\n}\nA > B');
    expect(cx(node(elements, 'B'))).toBeLessThan(cx(node(elements, 'A')));
  });

  it('puts steps outside any lane into a lane of their own', async () => {
    const { elements } = await generateFromCode('swimlane\nlane L {\n  A\n}\nA > Loose');
    expect(inside(node(elements, 'Loose'), lane(elements, '')[0])).toBe(true);
  });
});

describe('swimlane code tools', () => {
  it('lints the samples clean and flags unknown phases with a fix', () => {
    expect(lintCode(SAMPLE_CODE.swimlane).filter((p) => p.severity !== 'info')).toEqual([]);
    expect(lintCode(SAMPLE_CODE.crossFunctional).filter((p) => p.severity !== 'info')).toEqual([]);
    const problems = lintCode('swimlane\nphases Plan, Build\nlane L {\n  A [phase: Biuld]\n}');
    expect(problems).toHaveLength(1);
    expect(problems[0].message).toContain('Biuld');
    expect(problems[0].fixes[0].changes[0].insert).toBe('Build');
  });

  it('formats lanes and phases without changing them', () => {
    const out = formatCode('swimlane\nPHASES  A ,B\nLANE Team [color:blue] {\nA [phase:A]\n}');
    expect(out).toBe('swimlane\nphases A, B\nlane Team [color: blue] {\n  A [phase: A]\n}\n');
    expect(formatCode(out)).toBe(out);
  });
});
