import { beforeAll, describe, expect, it } from 'vitest';
import type { Arrowhead, XElement } from '../types';
import { createElement } from '../lib/element';
import { loadIcons, getIcon } from '../icons/registry';
import { colorName, handDrawnCode, toCode } from './toCode';
import { describeForCopilot } from '../platform/copilotBridge';
import { parseDiagram } from './parser';
import { generateFromCode } from './generate';
import { redrawFromCode } from './redraw';
import { convertMermaid } from './mermaid';

beforeAll(async () => {
  await loadIcons();
});

const shape = (type: XElement['type'], text: string, x: number, y: number, extra: Partial<XElement> = {}) => createElement(type, { x, y, width: 120, height: 60, text, ...extra });

/** A connector from one shape's middle to another's, joined to both unless `bound` is false. */
function connect(a: XElement, b: XElement, opts: { type?: 'arrow' | 'line'; start?: Arrowhead; end?: Arrowhead; text?: string; dashed?: boolean; bound?: boolean; stroke?: string } = {}) {
  const ax = a.x + a.width / 2;
  const ay = a.y + a.height / 2;
  const bx = b.x + b.width / 2;
  const by = b.y + b.height / 2;
  const type = opts.type ?? 'arrow';
  return createElement(type, {
    x: ax,
    y: ay,
    width: Math.abs(bx - ax),
    height: Math.abs(by - ay),
    points: [
      [0, 0],
      [bx - ax, by - ay],
    ],
    startArrowhead: opts.start ?? 'none',
    endArrowhead: opts.end ?? (type === 'arrow' ? 'arrow' : 'none'),
    text: opts.text ?? '',
    strokeStyle: opts.dashed ? 'dashed' : 'solid',
    ...(opts.stroke ? { strokeColor: opts.stroke } : {}),
    startBinding: opts.bound === false ? null : { elementId: a.id },
    endBinding: opts.bound === false ? null : { elementId: b.id },
  });
}

const lines = (code: string) => code.split('\n').map((l) => l.trim());

describe('toCode: nodes and names', () => {
  it('names nodes from their text and makes repeated and empty names unique', () => {
    const a = shape('rectangle', 'Server', 0, 0);
    const b = shape('rectangle', 'Server', 200, 0);
    const c = shape('rectangle', '', 400, 0);
    const d = shape('rectangle', '', 600, 0);
    const conv = toCode([a, b, c, d]);
    const d2 = parseDiagram(conv.code);
    expect(d2.errors).toEqual([]);
    expect([...d2.nodes.keys()]).toEqual(['Server', 'Server 2', 'Box 1', 'Box 2']);
    // the repeated one still shows its own text; the empty ones stay empty
    expect(d2.nodes.get('Server 2')!.attrs.label).toBe('Server');
    expect(d2.nodes.get('Box 1')!.attrs.label).toBe('');
    expect(conv.sources.get('Server 2')).toBe(b.id);
  });

  it('keeps text the language reads as syntax as a label, and quotes names that look like keywords', () => {
    const a = shape('rectangle', 'Users: read > write [beta]', 0, 0);
    const b = shape('rectangle', 'Title page', 200, 0);
    const c = shape('rectangle', 'Two\nlines', 400, 0);
    const conv = toCode([a, b, c, connect(a, b), connect(b, c)]);
    const d = parseDiagram(conv.code);
    expect(d.errors).toEqual([]);
    expect(d.title).toBeUndefined();
    const labels = [...d.nodes.values()].map((n) => (n.attrs.label ?? n.name).replace(/\u200b/g, ''));
    expect(labels).toEqual(['Users: read > write [beta]', 'Title page', 'Two lines']);
    expect(d.edges).toHaveLength(2);
  });

  it('writes shape kinds, colours and icons as properties', () => {
    const a = shape('ellipse', 'Start', 0, 0, { strokeColor: '#2f9e44', backgroundColor: '#ebfbee' });
    const b = shape('diamond', 'Ok?', 200, 0, { strokeColor: '#1e1e1e', backgroundColor: '#ffc9c9' });
    const c = shape('cylinder', 'DB', 400, 0);
    const d = shape('sticky', 'Remember', 600, 0);
    const e = shape('rectangle', 'API', 800, 0, { icon: getIcon('server') });
    const conv = toCode([a, b, c, d, e]);
    const parsed = parseDiagram(conv.code);
    expect(parsed.nodes.get('Start')!.attrs).toMatchObject({ shape: 'ellipse', color: 'green' });
    expect(parsed.nodes.get('Ok?')!.attrs).toMatchObject({ shape: 'diamond', color: 'red' });
    expect(parsed.nodes.get('DB')!.attrs).toMatchObject({ shape: 'cylinder' });
    expect(parsed.nodes.get('Remember')!.attrs).toEqual({ shape: 'sticky' });
    expect(parsed.nodes.get('API')!.attrs).toEqual({ icon: 'server' });
  });

  it('reads named colours by hue and leaves greys out', () => {
    expect(colorName('#1971c2')).toBe('blue');
    expect(colorName('#e8590c')).toBe('orange');
    expect(colorName('#9c36b5')).toBe('purple');
    expect(colorName('#1e1e1e')).toBeUndefined();
    expect(colorName('#ffffff')).toBeUndefined();
    expect(colorName('transparent')).toBeUndefined();
  });

  it('takes an icon or a text laid on a shape as part of it', () => {
    const box = shape('rectangle', '', 0, 0, { width: 200, height: 100 });
    const label = createElement('text', { x: 40, y: 40, width: 80, height: 20, text: 'Cache' });
    const icon = createElement('icon', { x: 10, y: 10, width: 24, height: 24, icon: getIcon('database') });
    const conv = toCode([box, label, icon]);
    expect(conv.nodes).toBe(1);
    expect(lines(conv.code)).toContain('Cache [icon: database]');
    expect(conv.used.sort()).toEqual([box.id, label.id, icon.id].sort());
    expect(conv.skipped).toEqual({});
  });
});

describe('toCode: edges', () => {
  it('writes arrowheads as operators, dashes and labels', () => {
    const a = shape('rectangle', 'A', 0, 0);
    const b = shape('rectangle', 'B', 200, 0);
    const c = shape('rectangle', 'C', 400, 0);
    const d = shape('rectangle', 'D', 600, 0);
    const conv = toCode([
      a,
      b,
      c,
      d,
      connect(a, b, { text: 'calls' }),
      connect(b, c, { start: 'arrow', end: 'none' }),
      connect(c, d, { start: 'triangle', end: 'triangle', dashed: true }),
      connect(a, d, { type: 'line', stroke: '#e03131', text: 'syncs' }),
    ]);
    expect(lines(conv.code)).toEqual(expect.arrayContaining(['A > B: calls', 'B < C', 'C <--> D', 'A - D: syncs [color: red]']));
    const parsed = parseDiagram(conv.code);
    expect(parsed.edges.map((e) => [e.from, e.to, e.startArrow, e.endArrow, e.dashed, e.label ?? '', e.color ?? ''])).toEqual([
      ['A', 'B', false, true, false, 'calls', ''],
      ['B', 'C', true, false, false, '', ''],
      ['C', 'D', true, true, true, '', ''],
      ['A', 'D', false, false, false, 'syncs', 'red'],
    ]);
  });

  it('joins an unbound connector to the shapes its ends lie on, and leaves loose ones out', () => {
    const a = shape('rectangle', 'A', 0, 0);
    const b = shape('rectangle', 'B', 300, 0);
    const near = connect(a, b, { bound: false });
    const loose = createElement('arrow', { x: 0, y: 400, points: [[0, 0], [100, 0]], endArrowhead: 'arrow' });
    const conv = toCode([a, b, near, loose]);
    expect(lines(conv.code)).toContain('A > B');
    expect(conv.edges).toBe(1);
    expect(conv.skipped).toEqual({ loose: 1 });
    expect(conv.used).not.toContain(loose.id);
  });

  it('infers the direction from the way the arrows run', () => {
    const top = shape('rectangle', 'Top', 0, 0);
    const mid = shape('rectangle', 'Mid', 0, 200);
    const low = shape('rectangle', 'Low', 0, 400);
    expect(toCode([top, mid, low, connect(top, mid), connect(mid, low)]).code).toContain('direction down');
    expect(toCode([top, mid, low, connect(mid, top), connect(low, mid)]).code).toContain('direction up');
    const r = shape('rectangle', 'R', 400, 0);
    expect(toCode([top, r, connect(r, top)]).code).toContain('direction left');
    // no arrows: the drawing's longer side
    expect(toCode([top, mid, low]).code).toContain('direction down');
  });
});

describe('toCode: groups and what is left out', () => {
  it('makes frames and shapes that hold others groups, nested', () => {
    const frame = createElement('frame', { x: -40, y: -40, width: 700, height: 300, name: 'Cloud' });
    const vpc = shape('rectangle', 'VPC', 0, 0, { width: 400, height: 200, strokeColor: '#1971c2' });
    const api = shape('rectangle', 'API', 40, 60);
    const db = shape('cylinder', 'DB', 220, 60);
    const user = shape('ellipse', 'User', 900, 60);
    const conv = toCode([frame, vpc, api, db, user, connect(user, api), connect(api, db)]);
    const d = parseDiagram(conv.code);
    expect(d.errors).toEqual([]);
    expect(d.groups.get('Cloud')).toMatchObject({ parent: undefined });
    expect(d.groups.get('VPC')).toMatchObject({ parent: 'Cloud', attrs: { color: 'blue' } });
    expect(d.nodes.get('API')!.parent).toBe('VPC');
    expect(d.nodes.get('DB')!.parent).toBe('VPC');
    expect(d.nodes.get('User')!.parent).toBeUndefined();
    expect(conv.groups).toBe(2);
  });

  it('counts text, freehand, pictures and mockups as left out, and leaves them on the board', () => {
    const a = shape('rectangle', 'A', 0, 0);
    const b = shape('rectangle', 'B', 200, 0);
    const note = createElement('text', { x: 0, y: 300, width: 100, height: 20, text: 'just a note' });
    const ink = createElement('freedraw', { x: 0, y: 400, points: [[0, 0], [10, 10]] });
    const pic = createElement('image', { x: 300, y: 400, width: 50, height: 50 });
    const phone = shape('rectangle', '', 600, 400, { meta: { part: 'iphone-portrait' } });
    const conv = toCode([a, b, connect(a, b), note, ink, pic, phone], { isMockup: (e) => e.meta?.part === 'iphone-portrait' });
    expect(conv.skipped).toEqual({ text: 1, freehand: 1, image: 1, mockup: 1 });
    expect(conv.nodes).toBe(2);
    for (const e of [note, ink, pic, phone]) expect(conv.used).not.toContain(e.id);
  });
});

describe('toCode: ERD', () => {
  it('makes a set of entity tables an ERD with one-to-many relations', () => {
    const users = createElement('table', { x: 0, y: 0, width: 200, height: 120, table: { rows: [['users', ''], ['id', 'uuid PK'], ['email', 'text']], cols: [1, 1], heights: [1, 1, 1] } });
    const orders = createElement('table', { x: 400, y: 0, width: 200, height: 120, table: { rows: [['orders', ''], ['id', 'uuid', 'pk'], ['user_id', 'uuid', 'fk']], cols: [1, 1, 1], heights: [1, 1, 1] } });
    const rel = connect(users, orders, { start: 'bar', end: 'crowfoot' });
    const conv = toCode([users, orders, rel]);
    expect(conv.kind).toBe('erd');
    const d = parseDiagram(conv.code);
    expect(d.errors).toEqual([]);
    expect(d.kind).toBe('erd');
    expect(d.tables.get('users')!.fields.map((f) => f.name)).toEqual(['id', 'email']);
    expect(d.tables.get('orders')!.fields[0]).toEqual({ name: 'id', type: 'uuid', tags: ['pk'] });
    expect(d.edges[0]).toMatchObject({ from: 'users', to: 'orders', startArrow: true, endArrow: false });
    expect(conv.mermaid).toContain('users ||--o{ orders');
  });

  it('reads the ERD parts and ERDs drawn from code back as entities', async () => {
    const code = 'erd\nusers {\n  id uuid pk\n  name text\n}\norders {\n  id uuid pk\n  user_id uuid fk\n}\nusers.id < orders.user_id\n';
    const drawn = (await generateFromCode(code)).elements;
    const conv = toCode(drawn);
    expect(conv.kind).toBe('erd');
    const d = parseDiagram(conv.code);
    expect([...d.tables.keys()].sort()).toEqual(['orders', 'users']);
    expect(d.tables.get('orders')!.fields.map((f) => `${f.name} ${f.type} ${f.tags.join(' ')}`.trim())).toEqual(['id uuid pk', 'user_id uuid fk']);
    expect(d.edges).toHaveLength(1);
  });

  it('stays a flowchart when the tables are mixed with other shapes', () => {
    const t = createElement('table', { x: 0, y: 0, width: 200, height: 120, table: { rows: [['users', ''], ['id', 'uuid']], cols: [1, 1], heights: [1, 1] } });
    const conv = toCode([t, shape('rectangle', 'App', 400, 0)]);
    expect(conv.kind).toBe('flowchart');
    expect(parseDiagram(conv.code).nodes.has('users')).toBe(true);
  });
});

describe('toCode: Mermaid', () => {
  it('writes a flowchart Mermaid reads back', async () => {
    const a = shape('ellipse', 'Start', 0, 0);
    const b = shape('diamond', 'Ok "really"?', 200, 0);
    const c = shape('cylinder', 'Store', 400, 0, { strokeColor: '#1971c2' });
    const frame = createElement('frame', { x: 380, y: -40, width: 200, height: 160, name: 'Data' });
    const conv = toCode([a, b, c, frame, connect(a, b, { text: 'go' }), connect(b, c, { start: 'arrow', end: 'none', dashed: true })]);
    expect(conv.mermaid.split('\n')[0]).toBe('flowchart LR');
    expect(conv.mermaid).toContain('n1(("Start"))');
    expect(conv.mermaid).toContain('n2{"Ok #quot;really#quot;?"}');
    expect(conv.mermaid).toContain('subgraph g1["Data"]');
    expect(conv.mermaid).toContain('n1 -->|"go"| n2');
    // an arrowhead only at the start is written the other way round
    expect(conv.mermaid).toContain('n3 -.-> n2');
    const res = await convertMermaid(conv.mermaid);
    expect(res.kind).toBe('diagram');
    if (res.kind !== 'diagram') return;
    expect(res.diagram.nodes.size).toBe(3);
    expect(res.diagram.edges).toHaveLength(2);
    expect([...res.diagram.groups.values()].map((g) => g.attrs.label)).toEqual(['Data']);
  });
});

describe('toCode: round trip', () => {
  it('redraws a hand-drawn diagram with the same nodes, labels and connections, where it was', async () => {
    const frame = createElement('frame', { x: 360, y: 60, width: 420, height: 200, name: 'Backend' });
    const user = shape('ellipse', 'User', 100, 100);
    const api = shape('rectangle', 'API', 400, 100, { link: 'https://example.com/api' });
    const db = shape('cylinder', 'Database', 600, 100);
    const api2 = shape('rectangle', 'API', 400, 400);
    const words = createElement('text', { x: 100, y: 600, width: 100, height: 20, text: 'draft' });
    const drawn = [frame, user, api, db, api2, words, connect(user, api, { text: 'HTTPS' }), connect(api, db, { dashed: true }), connect(api, api2, { type: 'line' })];
    const conv = toCode(drawn);

    const res = await redrawFromCode(drawn, conv.code, conv, false);
    if (!('placed' in res)) throw new Error(JSON.stringify(res.errors));
    expect(res.errors).toEqual([]);
    // the text box that was left out stays; everything else is redrawn
    expect(res.elements.find((e) => e.id === words.id)).toBeTruthy();
    for (const id of conv.used) expect(res.elements.find((e) => e.id === id)).toBeUndefined();

    const shapes = res.placed.filter((e) => e.type !== 'arrow' && e.type !== 'line' && e.type !== 'frame');
    expect(shapes.map((e) => e.text).sort()).toEqual(['API', 'API', 'Database', 'User']);
    expect(res.placed.filter((e) => e.type === 'frame').map((e) => e.name)).toEqual(['Backend']);
    const byId = new Map(res.placed.map((e) => [e.id, e]));
    const conns = res.placed
      .filter((e) => e.type === 'arrow' || e.type === 'line')
      .map((e) => `${byId.get(e.startBinding!.elementId)!.text}|${e.startArrowhead !== 'none'}|${e.endArrowhead !== 'none'}|${e.strokeStyle}|${e.text}|${byId.get(e.endBinding!.elementId)!.text}`)
      .sort();
    expect(conns).toEqual(['API|false|false|solid||API', 'API|false|true|dashed||Database', 'User|false|true|solid|HTTPS|API'].sort());
    // links stay with their shapes, and the drawing stays where it was
    expect(shapes.find((e) => e.text === 'API' && e.link)?.link).toBe('https://example.com/api');
    const minX = Math.min(...res.placed.map((e) => e.x));
    const minY = Math.min(...res.placed.map((e) => e.y));
    expect([minX, minY]).toEqual([100, 60]);
    // it is a diagram with its code now
    expect(res.placed[0].meta?.code).toBe(conv.code);

    // converting the redrawn diagram gives the same diagram again
    const structure = (code: string) => {
      const d = parseDiagram(code);
      return {
        nodes: [...d.nodes.values()].map((n) => `${n.name}|${n.attrs.label ?? n.name}|${n.attrs.shape ?? ''}|${n.parent ?? ''}`).sort(),
        groups: [...d.groups.keys()].sort(),
        edges: d.edges.map((e) => `${e.from}|${e.to}|${e.startArrow}|${e.endArrow}|${e.dashed}|${e.label ?? ''}`).sort(),
      };
    };
    expect(structure(toCode(res.placed).code)).toEqual(structure(conv.code));
  });
});

describe('handDrawnCode: Copilot reads a hand-drawn diagram as code', () => {
  it('writes the shapes not drawn from code, and only when they are connected', async () => {
    const a = shape('rectangle', 'Checkout', 0, 0);
    const b = shape('cylinder', 'Payments', 300, 0);
    const fromCode = (await generateFromCode('Web > Api')).elements;
    const board = [...fromCode, a, b, connect(a, b, { text: 'charges' })];
    const code = handDrawnCode(board)!;
    expect(code).toContain('Checkout > Payments: charges');
    expect(code).not.toContain('Web');
    expect(describeForCopilot(board, 'Web > Api', [], code)).toContain('The shapes drawn by hand (not from code), read as diagram code:\n```xdraw\nflowchart');
    // shapes without connections are described one by one, as before
    expect(handDrawnCode([...fromCode, a, b])).toBeNull();
  });
});
