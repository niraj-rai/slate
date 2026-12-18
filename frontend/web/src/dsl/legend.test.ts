import { beforeAll, describe, expect, it } from 'vitest';
import { parseDiagram } from './parser';
import { generateFromCode } from './generate';
import { lintCode } from './lint';
import { formatCode } from './format';
import { loadIcons } from '../icons/registry';

const CODE = `flowchart
Web [color: blue]
Queue [shape: cylinder, color: orange]
Web --> Queue
legend [title: Key, layout: horizontal] {
  Service [shape: rectangle, color: blue]: Runs our code
  Store [shape: cylinder, color: orange]
  Async [line: dashed, arrow: yes]: Happens later
  Alert [icon: bell, color: red]
  Critical [color: red]
}`;

beforeAll(() => loadIcons(), 60_000);

describe('legends in diagram code', () => {
  it('reads a legend block, its properties and its items', () => {
    const d = parseDiagram(CODE);
    expect(d.errors).toEqual([]);
    expect(d.legend).toMatchObject({ attrs: { title: 'Key', layout: 'horizontal' }, auto: false });
    expect(d.legend!.items.map((i) => [i.name, i.desc])).toEqual([
      ['Service', 'Runs our code'],
      ['Store', undefined],
      ['Async', 'Happens later'],
      ['Alert', undefined],
      ['Critical', undefined],
    ]);
    // the legend's items are not boxes of the diagram
    expect([...d.nodes.keys()]).toEqual(['Web', 'Queue']);
  });

  it('reads `legend` and `legend auto` alone as a legend made from the diagram', () => {
    expect(parseDiagram('A > B\nlegend').legend).toMatchObject({ auto: true, items: [] });
    expect(parseDiagram('A > B\nlegend auto [position: bottom]').legend).toMatchObject({ auto: true, attrs: { position: 'bottom' } });
    expect(parseDiagram('A > B\nlegend auto {\n  Extra [color: red]\n}').legend).toMatchObject({ auto: true, items: [{ name: 'Extra' }] });
    // a name that only starts with "legend" is still a box
    expect(parseDiagram('Legendary > B').legend).toBeUndefined();
  });

  it('draws the legend beside the diagram, its items from the code', async () => {
    const { elements, errors } = await generateFromCode(CODE);
    expect(errors).toEqual([]);
    const legend = elements.find((e) => e.type === 'legend')!;
    expect(legend.meta?.source).toBe('code');
    expect(legend.legend).toMatchObject({ title: 'Key', layout: 'horizontal', detail: 'detailed', boxed: true });
    expect(legend.legend!.items.map((i) => [i.marker, i.name, i.dash, i.head])).toEqual([
      ['rectangle', 'Service', undefined, undefined],
      ['cylinder', 'Store', undefined, undefined],
      ['line', 'Async', 'dashed', true],
      ['icon', 'Alert', undefined, undefined],
      ['swatch', 'Critical', undefined, undefined],
    ]);
    expect(legend.legend!.items[3].icon?.id).toContain('bell');
    // side by side, it goes below the diagram
    const rest = elements.filter((e) => e.type !== 'legend');
    expect(legend.y).toBeGreaterThan(Math.max(...rest.map((e) => e.y + e.height)));
    // the same colours as the boxes they stand for
    const web = elements.find((e) => e.text === 'Web')!;
    expect(legend.legend!.items[0]).toMatchObject({ fill: web.backgroundColor, stroke: web.strokeColor });
  });

  it('makes a legend from the diagram for `legend auto`, to its right', async () => {
    const { elements } = await generateFromCode('A [color: blue]\nB [shape: diamond, color: orange]\nA --> B\nlegend auto [detail: compact, box: off, title: none]');
    const legend = elements.find((e) => e.type === 'legend')!;
    expect(legend.legend!.items.map((i) => i.marker)).toEqual(['rectangle', 'diamond', 'line']);
    expect(legend.legend).toMatchObject({ detail: 'compact', boxed: false });
    expect(legend.legend!.title).toBeUndefined();
    const rest = elements.filter((e) => e.type !== 'legend');
    expect(legend.x).toBeGreaterThan(Math.max(...rest.map((e) => e.x + e.width)));
  });

  it('finds nothing wrong in a legend, and points at a property it does not take', () => {
    expect(lintCode(CODE, { iconExists: () => true })).toEqual([]);
    const ps = lintCode('A > B\nlegend [layot: horizontal] {\n  X [colr: red]\n}');
    expect(ps.map((p) => p.message)).toEqual([expect.stringContaining('layot'), expect.stringContaining('colr')]);
    expect(ps[0].fixes[0].label).toContain('layout');
  });

  it('formats a legend block, keeping item descriptions', () => {
    const out = formatCode('A > B\nlegend [title:Key]{\nX [color:red]:  what it is\n}');
    expect(out).toBe('A > B\nlegend [title: Key] {\n  X [color: red]: what it is\n}\n');
  });
});
