import { beforeAll, describe, expect, it } from 'vitest';
import { convertMermaid } from './mermaid';
import { generateFromDiagram } from './generate';
import type { Diagram } from './parser';
import { loadIcons } from '../icons/registry';

beforeAll(() => loadIcons(), 60_000);

async function diagramOf(code: string): Promise<Diagram> {
  const res = await convertMermaid(code);
  if (res.kind !== 'diagram') throw new Error(`expected a diagram, got ${res.kind}`);
  return res.diagram;
}

const CODE = `sequenceDiagram
  participant A as Alice
  participant B as Bob
  Note right of A: Thinks first
  loop Every minute
    A->>B: Ping
    alt is well
      B-->>A: Fine
    else is sick
      B-->>A: Not so good
    end
  end
  opt Extra
    Note over A,B: Shared note
  end
  rect rgb(200, 220, 255)
    A->>B: Shaded
  end`;

describe('Mermaid sequence notes and blocks', () => {
  it('keeps notes, blocks and dividers in order', async () => {
    const d = await diagramOf(CODE);
    expect(d.edges.map((e) => e.label)).toEqual(['Ping', 'Fine', 'Not so good', 'Shaded']);
    expect(d.steps?.map((s) => (s.type === 'message' ? `msg:${d.edges[s.edge].label}` : s.type === 'start' ? `${s.block}:${s.label}` : s.type === 'divider' ? `else:${s.label}` : s.type === 'note' ? `note:${s.placement}:${s.from}-${s.to}:${s.text}` : 'end'))).toEqual([
      'note:right:A-A:Thinks first',
      'loop:Every minute',
      'msg:Ping',
      'alt:is well',
      'msg:Fine',
      'else:is sick',
      'msg:Not so good',
      'end',
      'end',
      'opt:Extra',
      'note:over:A-B:Shared note',
      'end',
      'rect:rgb(200, 220, 255)',
      'msg:Shaded',
      'end',
    ]);
  });

  it('draws notes, block frames with their labels and dividers', async () => {
    const { elements } = await generateFromDiagram(await diagramOf(CODE));
    const texts = elements.map((e) => e.text).filter(Boolean);
    expect(texts).toEqual(expect.arrayContaining(['Thinks first', 'Shared note', 'loop', 'alt', 'opt', '[Every minute]', '[is well]', '[is sick]', '[Extra]']));
    const frames = elements.filter((e) => e.meta?.block);
    expect(frames.map((f) => f.meta?.block)).toEqual(['alt', 'loop', 'opt', 'rect']);
    const [alt, loop] = frames;
    // the inner block sits inside the outer one
    expect(alt.x).toBeGreaterThan(loop.x);
    expect(alt.y).toBeGreaterThan(loop.y);
    expect(alt.x + alt.width).toBeLessThan(loop.x + loop.width);
    expect(alt.y + alt.height).toBeLessThan(loop.y + loop.height);
    expect(frames[3].backgroundColor).toBe('rgb(200, 220, 255)');
    // every message arrow lies inside the blocks it belongs to
    const ping = elements.find((e) => e.type === 'arrow' && e.text === 'Ping')!;
    expect(ping.y).toBeGreaterThan(loop.y);
    expect(ping.y).toBeLessThan(alt.y);
    // the shared note spans both lifelines
    const shared = elements.find((e) => e.text === 'Shared note')!;
    const lifelines = elements.filter((e) => e.type === 'line' && e.strokeStyle === 'dashed' && (e.points?.[1]?.[1] ?? 0) > 100);
    const cxs = lifelines.map((l) => l.x);
    expect(shared.x).toBeLessThan(Math.min(...cxs));
    expect(shared.x + shared.width).toBeGreaterThan(Math.max(...cxs));
  });

  it('leaves diagrams without notes or blocks as before', async () => {
    const d = await diagramOf('sequenceDiagram\n  A->>B: Hi\n  B-->>A: Hello');
    expect(d.steps).toBeUndefined();
    expect(d.edges).toHaveLength(2);
  });

  it('keeps asynchronous messages, with an open arrowhead', async () => {
    const d = await diagramOf('sequenceDiagram\n  A->>B: call\n  B-)A: event\n  B--)A: later');
    expect(d.edges.map((e) => [e.label, e.endHead, e.dashed])).toEqual([
      ['call', 'triangle', false],
      ['event', 'arrow', false],
      ['later', 'arrow', true],
    ]);
  });
});
