import { beforeAll, describe, expect, it } from 'vitest';
import { generateFromCode } from '../dsl/generate';
import { tagDiagram } from '../dsl/diagrams';
import { sanitizeElement } from '../collab/validate';
import { createElement } from '../lib/element';
import { loadIcons } from '../icons/registry';
import { SAMPLE_CODE } from '../dsl/samples';
import type { XElement } from '../types';
import { boardDiagrams, diagramFor, diagramName, explainDiagram, explainElement, kindOfCode, templateOnly } from './explain';
import { TEMPLATES } from '../templates/templates';
import { GUIDE } from './guide';
import { DEFAULT_STYLE } from '../lib/constants';

beforeAll(() => loadIcons(), 60_000);

/** A diagram drawn from code, as it's on a board, and how its objects are explained. */
async function board(code: string, sketch = false) {
  const { elements } = await generateFromCode(code, sketch);
  const els = tagDiagram(elements, 'd1', code);
  const [diagram] = boardDiagrams(els, '');
  const explain = (el: XElement | undefined) => {
    if (!el) throw new Error('no such element');
    const x = explainElement(el, diagramFor([diagram], el), els);
    return [x.title, ...x.body].join(' | ');
  };
  return { els, diagram, explain };
}

const byText = (els: XElement[], text: string) => els.find((e) => e.text === text);
const arrowLabelled = (els: XElement[], text: string) => els.find((e) => e.type === 'arrow' && e.text === text);

describe('which kind of diagram', () => {
  it('reads the kind from the code’s first line', () => {
    expect(kindOfCode('// a comment\nsequence\nA > B')).toBe('sequence');
    expect(kindOfCode('sequenceDiagram\n A->>B: hi')).toBe('sequence');
    expect(kindOfCode('classDiagram\n A <|-- B')).toBe('class');
    expect(kindOfCode('stateDiagram-v2\n [*] --> A')).toBe('state');
    expect(kindOfCode('erDiagram\n A ||--o{ B : has')).toBe('erd');
    expect(kindOfCode(SAMPLE_CODE.erd)).toBe('erd');
    expect(kindOfCode(SAMPLE_CODE.swimlane)).toBe('swimlane');
    expect(kindOfCode(SAMPLE_CODE.flowchart)).toBe('flowchart');
    expect(kindOfCode('flowchart\nGo [shape: start]\nFork [shape: bar]')).toBe('activity');
    expect(kindOfCode('flowchart LR\n a --> b')).toBe('flowchart');
    expect(kindOfCode(SAMPLE_CODE.architecture)).toBe('architecture');
    expect(kindOfCode('')).toBeNull();
  });

  it('reads shapes drawn by hand by what they look like', () => {
    const box = (id: string, x: number, type: XElement['type'] = 'rectangle') => ({ ...createElement(type, { x, y: 0, width: 100, height: 60, text: id }), id });
    const a = box('a', 0, 'diamond');
    const b = box('b', 300);
    const link = { ...createElement('arrow', { x: 100, y: 30, points: [[0, 0], [200, 0]], width: 200, height: 0 }), startBinding: { elementId: 'a', focus: 0, gap: 0 }, endBinding: { elementId: 'b', focus: 0, gap: 0 } } as XElement;
    const [d] = boardDiagrams([a, b, link], '');
    expect(d.kind).toBe('flowchart');
    expect(d.inferred).toBe(true);
    expect(explainElement(a, d, [a, b, link]).title).toBe('Decision');
    expect(explainElement(link, d, [a, b, link]).body[0]).toBe('After “a”, the process goes on to “b”.');
  });
});

describe('explaining a flowchart', () => {
  it('names the decision’s branches, and the condition on a flow', async () => {
    const { els, diagram, explain } = await board(SAMPLE_CODE.flowchart);
    expect(explainDiagram(diagram).title).toBe('Flowchart');
    expect(explain(byText(els, 'Valid?'))).toBe('Decision | “Valid?” is a question. The path continues along the arrow that matches the answer: “yes” → Process order; “no” → Return error.');
    expect(explain(byText(els, 'Start'))).toMatch(/^Start \/ end/);
    expect(explain(arrowLabelled(els, 'no'))).toBe('Flow | After “Valid?”, the process goes on to “Return error”. | This branch is taken when the answer is “no”.');
  });
});

describe('explaining a sequence diagram', () => {
  it('tells calls, replies, asynchronous messages, lifelines and fragments apart', async () => {
    const code = `sequenceDiagram
  participant W as Web
  participant A as API
  W->>A: POST /orders
  A-)W: queued
  loop every second
    A-->>W: status
  end
  A->>A: tidy up`;
    const { els, explain } = await board(code);
    expect(explain(arrowLabelled(els, 'POST /orders'))).toMatch(/^Synchronous message \| “Web” calls “API” and waits/);
    expect(explain(arrowLabelled(els, 'POST /orders'))).toContain('step 1 of 4');
    expect(explain(arrowLabelled(els, 'queued'))).toMatch(/^Asynchronous message \| “API” sends to “Web” without waiting/);
    expect(explain(arrowLabelled(els, 'status'))).toMatch(/^Reply \| “API” answers “Web”/);
    expect(explain(arrowLabelled(els, 'tidy up'))).toMatch(/^Self message \| “API” does something itself/);
    const lifelines = els.filter((e) => e.type === 'line' && e.points?.length === 2 && e.points[1][0] === 0);
    expect(lifelines).toHaveLength(2);
    expect(explain(lifelines[0])).toMatch(/^Lifeline \| The dashed line below “Web”/);
    expect(explain(byText(els, 'loop'))).toMatch(/^Fragment “loop”/);
    expect(explain(els.find((e) => e.type === 'rectangle' && e.text === 'Web'))).toMatch(/^Participant/);
  });

  it('still reads them once a live session has dropped the generator’s notes', async () => {
    const { els, diagram } = await board(SAMPLE_CODE.sequence);
    const synced = els.map((e) => sanitizeElement(e.id, JSON.parse(JSON.stringify(e)))!).filter(Boolean);
    const d = boardDiagrams(synced, '')[0];
    expect(d.kind).toBe(diagram.kind);
    const reply = synced.find((e) => e.type === 'arrow' && e.text === 'user row')!;
    expect(explainElement(reply, d, synced).title).toBe('Reply');
  });

  it('in the sketch style, where every head is open, a call is still a call', async () => {
    const { els, explain } = await board(SAMPLE_CODE.sequence, true);
    expect(explain(arrowLabelled(els, 'POST /login'))).toMatch(/^Synchronous message/);
  });
});

describe('explaining class, ER and state diagrams', () => {
  it('names inheritance, composition and aggregation by the end the symbol is at', async () => {
    const { els, explain } = await board(SAMPLE_CODE.mermaidClass);
    const arrows = els.filter((e) => e.type === 'arrow' || e.type === 'line');
    const lines = arrows.map((a) => explain(a));
    expect(lines).toContain('Inheritance | “Dog” is a kind of “Animal”: it inherits its attributes and operations (hollow triangle at the parent).');
    expect(lines.some((l) => /^Composition \| “Dog” owns “Collar”/.test(l))).toBe(true);
    expect(lines.some((l) => /^Aggregation \| “Cat” has “Toy”/.test(l))).toBe(true);
  });

  it('reads a crow’s foot as the “many” end', async () => {
    const { els, explain } = await board(SAMPLE_CODE.erd);
    const rel = els.find((e) => (e.type === 'arrow' || e.type === 'line') && (e.startArrowhead === 'crowfoot' || e.endArrowhead === 'crowfoot'))!;
    const text = explain(rel);
    expect(text).toMatch(/^Relationship \| Each “\w+” relates to (many|one) “\w+”, and each “\w+” to (one|many) “\w+”/);
    expect(text).toContain('crow’s foot');
    const header = els.find((e) => e.text === 'users')!;
    expect(explain(header)).toMatch(/^Table \(entity\) \| “users”/);
  });

  it('says what event moves a state machine', async () => {
    const { els, explain } = await board(SAMPLE_CODE.mermaidState);
    expect(explain(arrowLabelled(els, 'approve'))).toBe('Transition | It moves from “Review” to “Published”. | The label “approve” is the event that triggers the move (a [guard] must hold, and / action runs on the way).');
    expect(explain(byText(els, 'Draft'))).toMatch(/^State/);
  });
});

describe('explaining swimlanes and architecture', () => {
  it('calls an arrow into another lane a handoff', async () => {
    const { els, explain } = await board(SAMPLE_CODE.swimlane);
    const handoff = els.find((e) => e.type === 'arrow' && explain(e).startsWith('Handoff'))!;
    expect(explain(handoff)).toMatch(/Work passes from \w+ \(“.+”\) to \w+ \(“.+”\)\./);
    expect(explain(byText(els, 'Check order'))).toMatch(/^Step in Sales/);
  });

  it('tells a call from an event, and names a data store', async () => {
    const { els, explain } = await board(SAMPLE_CODE.architecture);
    expect(explain(arrowLabelled(els, 'order.created'))).toMatch(/^Asynchronous message \| “Orders Service” sends an event or message to “Kafka”/);
    expect(explain(arrowLabelled(els, 'charge'))).toMatch(/^Request \/ data flow \| “Orders Service” calls or sends data to “Payments”/);
    expect(explain(arrowLabelled(els, 'SQL'))).toMatch(/^Two-way/);
    expect(explain(byText(els, 'Postgres'))).toMatch(/^Data store/);
    expect(explain(els.find((e) => e.type === 'frame' && e.name === 'Services'))).toMatch(/^Group \| “Services”/);
  });
});

describe('boards made from templates', () => {
  const fromTemplate = (id: string) => {
    const tpl = TEMPLATES.find((x) => x.id === id)!;
    return tpl.build!(DEFAULT_STYLE).map((e) => ({ ...e, meta: { ...e.meta, template: id } }));
  };

  it('names a template with no guide after the template, not as a flowchart', () => {
    const els = fromTemplate('meeting');
    const [d] = boardDiagrams(els, '');
    expect(d.template).toBe('meeting');
    expect(d.inferred).toBe(false);
    expect(templateOnly(d)).toBe(true);
    expect(diagramName(d)).toBe('Meeting notes');
    const about = explainDiagram(d);
    expect(about.title).toBe('Meeting notes');
    expect(about.body[0]).toContain('Meeting notes');
    expect(about.body.join(' ')).not.toMatch(/Flowchart/);
    // its shapes are described plainly, not as steps of a flow
    const box = els.find((e) => e.type === 'text' && e.text.trim())!;
    expect(explainElement(box, d, els).title).not.toMatch(/step/i);
  });

  it('names a value stream map by its guide, not as a flowchart', () => {
    const [d] = boardDiagrams(fromTemplate('value-stream'), '');
    expect(d.kind).toBe('valuestream');
    expect(templateOnly(d)).toBe(false);
    expect(diagramName(d)).toBe('Value stream map');
    expect(explainDiagram(d).body.join(' ')).not.toMatch(/Flowchart/);
  });

  it('uses the template’s guide when it has one, even where the code alone would not tell', async () => {
    const tpl = TEMPLATES.find((x) => x.id === 'org')!;
    const { elements } = await generateFromCode(tpl.code!, false);
    const els = tagDiagram(elements, 'd1', tpl.code!).map((e) => ({ ...e, meta: { ...e.meta, template: 'org' } }));
    expect(kindOfCode(tpl.code!)).toBe('architecture');
    const [d] = boardDiagrams(els, '');
    expect(d.kind).toBe('org');
    expect(templateOnly(d)).toBe(false);
    expect(diagramName(d)).toBe('Org chart');
  });

  it('keeps a template’s shapes apart from shapes drawn by hand', () => {
    const box = (id: string, x: number) => ({ ...createElement('rectangle', { x, y: 900, width: 100, height: 60, text: id }), id });
    const els = [...fromTemplate('swot'), box('a', 0), box('b', 300)];
    const ds = boardDiagrams(els, '');
    expect(ds.map((d) => d.template)).toEqual(['swot', undefined]);
    expect(ds[1].inferred).toBe(true);
  });

  it('gives every guide a template names a real knowledge-center entry', () => {
    for (const x of TEMPLATES) if (x.guide) expect(GUIDE.some((g) => g.id === x.guide), x.id).toBe(true);
  });
});
