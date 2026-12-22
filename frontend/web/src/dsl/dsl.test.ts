import { beforeAll, describe, expect, it } from 'vitest';
import { parseAttrs, parseDiagram } from './parser';
import { generateFromCode } from './generate';
import { isMermaid } from './mermaid-detect';
import { SAMPLE_CODE } from './samples';
import { absolutePoints } from '../lib/element';
import { arrowLabelSize, polylineLength } from '../lib/geometry';
import { loadIcons } from '../icons/registry';

const NATIVE_SAMPLES = Object.entries(SAMPLE_CODE).filter(([, code]) => !isMermaid(code));

describe('parser', () => {
  it.each(NATIVE_SAMPLES)('parses the built-in %s sample without errors', (_, code) => {
    expect(parseDiagram(code).errors).toEqual([]);
  });

  it('reads nodes, groups, edges and attributes', () => {
    const d = parseDiagram(`title Shop
direction right
User [icon: user, color: blue]
group Services [color: green] {
  Orders [icon: server]
}
User > Orders: HTTPS
Orders --> Queue`);
    expect(d.kind).toBe('flowchart');
    expect(d.title).toBe('Shop');
    expect(d.direction).toBe('right');
    expect(d.nodes.get('User')?.attrs).toMatchObject({ icon: 'user', color: 'blue' });
    expect([...d.groups.values()].map((g) => g.name)).toContain('Services');
    expect(d.edges).toHaveLength(2);
    expect(d.edges[0]).toMatchObject({ from: 'User', to: 'Orders', label: 'HTTPS' });
    expect(d.edges[1].dashed).toBe(true);
  });

  it('parses attribute lists', () => {
    expect(parseAttrs('icon: aws-lambda, label: "Hello, world"')).toMatchObject({ icon: 'aws-lambda', label: 'Hello, world' });
  });

  it('recognises sequence and ERD diagrams', () => {
    expect(parseDiagram(SAMPLE_CODE.sequence).kind).toBe('sequence');
    expect(parseDiagram(SAMPLE_CODE.erd).kind).toBe('erd');
  });

  it('tells Mermaid apart from our language', () => {
    expect(isMermaid(SAMPLE_CODE.mermaidFlow)).toBe(true);
    expect(isMermaid(SAMPLE_CODE.architecture)).toBe(false);
  });
});

describe('layout', () => {
  // the icon library (~27k icons) loads once, cold; give it time on a busy machine
  beforeAll(() => loadIcons(), 60_000);

  it.each(NATIVE_SAMPLES)('lays out the %s sample', async (_, code) => {
    const res = await generateFromCode(code);
    expect(res.errors).toEqual([]);
    expect(res.elements.length).toBeGreaterThan(0);
    // every bound arrow points at an element that exists
    const ids = new Set(res.elements.map((e) => e.id));
    for (const e of res.elements) {
      if (e.startBinding) expect(ids.has(e.startBinding.elementId)).toBe(true);
      if (e.endBinding) expect(ids.has(e.endBinding.elementId)).toBe(true);
    }
  });

  it('spaces sequence lifelines so no message label hides its arrow', async () => {
    const res = await generateFromCode(`sequence
User [icon: user]
Agent [icon: agent]
LLM [icon: llm]
User > Agent: task
Agent > LLM: prompt + tool definitions and a very long description
LLM --> Agent: tool_use(search, query)`);
    const messages = res.elements.filter((e) => e.type === 'arrow' && e.text);
    expect(messages).toHaveLength(3);
    for (const m of messages) {
      // the label backdrop covers its arrow's middle; the line and head must stay visible around it
      expect(polylineLength(absolutePoints(m))).toBeGreaterThan(arrowLabelSize(m.text, m.fontSize).width + 28);
    }
  });
});

describe('subtitles, line breaks, circles and routes around shapes', () => {
  beforeAll(() => loadIcons(), 60_000);

  it('reads a subtitle, and \\n as a line break in titles, labels and edge labels', () => {
    const d = parseDiagram(`title Two\\nlines
subtitle What it shows
Think [label: "Think\\npicks a step"]
Think > Act: no\\nretry`);
    expect(d.title).toBe('Two\nlines');
    expect(d.subtitle).toBe('What it shows');
    expect(d.nodes.get('Think')?.attrs.label).toBe('Think\npicks a step');
    expect(d.edges[0].label).toBe('no\nretry');
    // other properties keep their backslashes
    expect(parseAttrs('icon: a\\nb').icon).toBe('a\\nb');
  });

  it('draws the subtitle under the title, both above the diagram', async () => {
    const res = await generateFromCode(`title Agent loop
subtitle Think, act, observe
A > B`);
    const [title, sub] = res.elements.filter((e) => e.type === 'text');
    expect([title.text, sub.text]).toEqual(['Agent loop', 'Think, act, observe']);
    expect(sub.fontSize).toBeLessThan(title.fontSize);
    const top = Math.min(...res.elements.filter((e) => e.type === 'rectangle').map((e) => e.y));
    expect(title.y + title.height).toBeLessThanOrEqual(sub.y);
    expect(sub.y + sub.height).toBeLessThanOrEqual(top);
  });

  it('makes boxes tall enough for labels of several lines, and notes wide enough to read', async () => {
    const res = await generateFromCode(`One
Three [label: "a\\nb\\nc"]
Note [shape: sticky, label: "A note long enough to wrap onto several lines in the box"]`);
    const one = res.elements.find((e) => e.text === 'One')!;
    const three = res.elements.find((e) => e.text === 'a\nb\nc')!;
    const note = res.elements.find((e) => e.type === 'sticky')!;
    expect(three.height).toBeGreaterThan(one.height);
    expect(note.width).toBeGreaterThanOrEqual(220);
    expect(note.fontSize).toBe(16);
  });

  it('draws a circle as wide as it is tall', async () => {
    const res = await generateFromCode(`x1 [shape: circle]
Long name here [shape: circle]`);
    for (const e of res.elements.filter((x) => x.type === 'ellipse')) expect(e.width).toBe(e.height);
  });

  it('routes an arrow that would cross another shape around it, and leaves the rest straight', async () => {
    const res = await generateFromCode(`Agent > Proposal > Risky?
Risky? > Execute: no
Risky? > Review: yes
Review > Approved?
Approved? > Execute: yes
Agent <-- Approved?: no`);
    const shapes = res.elements.filter((e) => e.type !== 'arrow' && e.type !== 'text');
    const arrows = res.elements.filter((e) => e.type === 'arrow');
    const through = (p: [number, number], q: [number, number], s: (typeof shapes)[number]) =>
      Array.from({ length: 49 }, (_, k) => (k + 1) / 50).some((t) => {
        const [x, y] = [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
        return x > s.x + 6 && x < s.x + s.width - 6 && y > s.y + 6 && y < s.y + s.height - 6;
      });
    // some arrows had to go around, and no straight arrow runs through a shape it doesn't join
    expect(arrows.some((a) => a.routing === 'curved' && a.points!.length > 2)).toBe(true);
    for (const a of arrows.filter((e) => e.points!.length === 2)) {
      const [p, q] = absolutePoints(a);
      const others = shapes.filter((s) => s.id !== a.startBinding?.elementId && s.id !== a.endBinding?.elementId);
      expect(others.some((s) => through(p, q, s)), a.text).toBe(false);
    }
  });
});

describe('siblings keep the order they are written in', () => {
  // the shape whose text is `name`, and its centre across (down) or along (right) the flow
  const across = async (code: string, names: string[], axis: 'x' | 'y') => {
    const res = await generateFromCode(code);
    expect(res.errors).toEqual([]);
    return names.map((n) => {
      const el = res.elements.find((e) => e.type !== 'arrow' && e.text === n)!;
      return axis === 'x' ? el.x + el.width / 2 : el.y + el.height / 2;
    });
  };
  const increasing = (xs: number[]) => xs.every((x, i) => i === 0 || x > xs[i - 1]);

  it('in a tree drawn down: children and grandchildren left to right', async () => {
    const code = `direction down
Goal > One, Two, Three
One > a, b
Three > e, f`;
    expect(increasing(await across(code, ['One', 'Two', 'Three'], 'x'))).toBe(true);
    expect(increasing(await across(code, ['a', 'b', 'e', 'f'], 'x'))).toBe(true);
  });

  it('in a flow drawn right: branches top to bottom', async () => {
    const code = `direction right
Start > Check
Check > Yes path: yes
Check > No path: no
Yes path, No path > Done`;
    expect(increasing(await across(code, ['Yes path', 'No path'], 'y'))).toBe(true);
  });
});
