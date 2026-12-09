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
