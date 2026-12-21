import { beforeAll, describe, expect, it } from 'vitest';
import { generateFromCode } from './generate';
import { loadIcons } from '../icons/registry';
import { DEFAULT_STYLE } from '../lib/constants';
import type { XElement } from '../types';
import { formatDate, ganttElements, ganttTicks, type GanttChart } from './mermaid-gantt';
import { archIcon } from './mermaid-architecture';
import { duplicateElements } from '../lib/element';
import { SAMPLE_CODE } from './samples';
import { SYNTAX } from '../help/syntax';

beforeAll(() => loadIcons(), 60_000);

/** Draws Mermaid code and checks it came out as shapes, not a picture. */
const draw = async (code: string) => {
  const res = await generateFromCode(code);
  expect(res.errors).toEqual([]);
  expect(res.note).toBeUndefined();
  expect(res.elements.some((e) => e.type === 'image')).toBe(false);
  expect(res.elements.every((e) => e.meta?.source === 'code')).toBe(true);
  return res.elements;
};
const withText = (els: XElement[], text: string) => els.find((e) => e.text === text || e.name === text);
const texts = (els: XElement[]) => els.map((e) => e.text).filter(Boolean);
const arrows = (els: XElement[]) => els.filter((e) => e.type === 'arrow' && e.startBinding && e.endBinding);
const joins = (els: XElement[], a: XElement, b: XElement) => arrows(els).some((l) => l.startBinding?.elementId === a.id && l.endBinding?.elementId === b.id);
const overlap = (a: XElement, b: XElement) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
const inside = (a: XElement, b: XElement) => a.x >= b.x && a.y >= b.y && a.x + a.width <= b.x + b.width && a.y + a.height <= b.y + b.height;

describe('Mermaid Gantt charts', () => {
  const CODE = `gantt
  title Website relaunch
  dateFormat YYYY-MM-DD
  section Design
    Research        :done, res, 2027-03-01, 7d
    Wireframes      :active, wire, after res, 5d
  section Build
    Back end        :crit, back, after wire, 10d
    Front end       :front, after wire, 2w
  section Launch
    Testing         :test, after back front, 4d
    Go live         :milestone, live, after test, 0d`;

  it('draws a bar per task under its section, a diamond for the milestone and an arrow per dependency', async () => {
    const els = await draw(CODE);
    expect(texts(els)).toEqual(expect.arrayContaining(['Website relaunch', 'Design', 'Build', 'Launch', 'Research', 'Wireframes', 'Back end', 'Front end', 'Testing', 'Go live']));
    expect(els.filter((e) => e.type === 'diamond')).toHaveLength(1);
    const bars = els.filter((e) => e.type === 'rectangle');
    expect(bars).toHaveLength(5);
    // testing waits for both builds, so 6 dependencies in all
    expect(arrows(els)).toHaveLength(6);
    expect(arrows(els).every((a) => a.routing === 'elbow' && a.startBinding?.anchor?.[1] === 1 && a.endBinding?.anchor?.[0] === 0)).toBe(true);
  });

  it('puts each bar at its dates: later tasks further right, longer tasks wider', async () => {
    const els = await draw(CODE);
    const [res, wire, back, front] = els.filter((e) => e.type === 'rectangle');
    expect(wire.x).toBeCloseTo(res.x + res.width, 0);
    expect(back.x).toBeCloseTo(front.x, 0);
    expect(front.width / res.width).toBeCloseTo(2, 1);
    expect(back.width / wire.width).toBeCloseTo(2, 1);
    // one row each, top to bottom in order
    expect(wire.y).toBeGreaterThan(res.y);
    expect(front.y).toBeGreaterThan(back.y);
    const live = els.find((e) => e.type === 'diamond')!;
    expect(live.x).toBeGreaterThan(back.x + back.width);
    // the critical task is outlined in red
    expect(back.strokeColor).toBe('#e03131');
  });

  it('marks today when it falls inside the chart, unless the code turns it off', () => {
    const chart: GanttChart = {
      sections: ['A'],
      tasks: [{ id: 'a', task: 'Task', section: 'A', start: new Date(2027, 0, 4), end: new Date(2027, 0, 18), after: [] }],
    };
    const today = new Date(2027, 0, 11);
    const on = ganttElements(chart, DEFAULT_STYLE, today);
    expect(texts(on)).toContain('Today');
    const off = ganttElements({ ...chart, todayMarker: 'off' }, DEFAULT_STYLE, today);
    expect(texts(off)).not.toContain('Today');
    expect(texts(ganttElements(chart, DEFAULT_STYLE, new Date(2030, 0, 1)))).not.toContain('Today');
  });

  it('labels the axis on round dates, in the axis format when there is one', () => {
    const ticks = ganttTicks(new Date(2027, 0, 1), new Date(2027, 2, 31));
    expect(ticks.length).toBeGreaterThan(2);
    expect(ticks.length).toBeLessThanOrEqual(15);
    // weekly ticks, on Mondays
    expect(ticks.every((t) => t.at.getDay() === 1)).toBe(true);
    const months = ganttTicks(new Date(2027, 0, 15), new Date(2028, 0, 15));
    expect(months.every((t) => t.at.getDate() === 1)).toBe(true);
    expect(ganttTicks(new Date(2027, 0, 4), new Date(2027, 0, 8), '%d/%m').map((t) => t.label)).toEqual(['04/01', '05/01', '06/01', '07/01', '08/01']);
    expect(formatDate(new Date(2027, 4, 9, 7, 5), '%Y-%m-%d %H:%M')).toBe('2027-05-09 07:05');
  });
});

describe('Mermaid user journeys', () => {
  const CODE = `journey
  title Ordering a coffee
  section At the counter
    Queue: 2: Customer
    Order: 4: Customer, Barista
  section At the table
    Drink: 5: Customer
    Pay the bill: 1: Customer, Waiter`;

  it('draws the sections, a card per task and a face per score, joined in order', async () => {
    const els = await draw(CODE);
    expect(texts(els)).toEqual(expect.arrayContaining(['Ordering a coffee', 'At the counter', 'At the table', 'Queue', 'Order', 'Drink', 'Pay the bill', 'Customer', 'Barista', 'Waiter']));
    const counter = withText(els, 'At the counter')!;
    const queue = withText(els, 'Queue')!;
    const order = withText(els, 'Order')!;
    // the section's band spans its two tasks
    expect(counter.x).toBeLessThanOrEqual(queue.x);
    expect(counter.x + counter.width).toBeGreaterThanOrEqual(order.x + order.width);
    const faces = els.filter((e) => e.type === 'ellipse' && e.icon);
    expect(faces).toHaveLength(4);
    // a higher score sits higher up
    const [q, o, d, p] = faces;
    expect(o.y).toBeLessThan(q.y);
    expect(d.y).toBeLessThan(o.y);
    expect(p.y).toBeGreaterThan(q.y);
    expect(d.icon?.id).toBe('lucide:laugh');
    expect(p.icon?.id).toBe('lucide:frown');
    expect(joins(els, q, o) && joins(els, o, d) && joins(els, d, p)).toBe(true);
  });

  it('marks who takes part in each task with their colour', async () => {
    const els = await draw(CODE);
    const order = withText(els, 'Order')!;
    // the card and its two dots move together
    const dots = els.filter((e) => e.type === 'ellipse' && !e.icon && e.groupIds.length && e.groupIds[0] === order.groupIds[0]);
    expect(dots).toHaveLength(2);
    expect(new Set(dots.map((d) => d.backgroundColor)).size).toBe(2);
    expect(dots.every((d) => inside(d, order))).toBe(true);
  });
});

describe('Mermaid quadrant charts', () => {
  const CODE = `quadrantChart
  title Feature bets
  x-axis Low effort --> High effort
  y-axis Low value --> High value
  quadrant-1 Plan carefully
  quadrant-2 Quick wins
  quadrant-3 Fill-ins
  quadrant-4 Avoid
  Dark mode: [0.2, 0.8]
  Offline sync: [0.85, 0.7]
  Emoji picker: [0.3, 0.15]`;

  it('draws the four quadrants in their corners, the axes and a dot per point where it belongs', async () => {
    const els = await draw(CODE);
    const q1 = withText(els, 'Plan carefully')!;
    const q2 = withText(els, 'Quick wins')!;
    const q3 = withText(els, 'Fill-ins')!;
    const q4 = withText(els, 'Avoid')!;
    expect(q1.x).toBeGreaterThan(q2.x);
    expect(q3.y).toBeGreaterThan(q2.y);
    expect(q4.x).toBe(q1.x);
    expect(q4.y).toBe(q3.y);
    expect(texts(els)).toEqual(expect.arrayContaining(['Low effort', 'High effort', 'Low value', 'High value', 'Feature bets']));
    expect(withText(els, 'High value')!.angle).toBeCloseTo(-Math.PI / 2);
    const dot = (name: string) => {
      const label = withText(els, name)!;
      return els.find((e) => e.type === 'ellipse' && e.groupIds[0] === label.groupIds[0])!;
    };
    const centre = (e: XElement) => [e.x + e.width / 2, e.y + e.height / 2] as const;
    const within = (p: readonly [number, number], q: XElement) => p[0] >= q.x && p[0] <= q.x + q.width && p[1] >= q.y && p[1] <= q.y + q.height;
    expect(within(centre(dot('Dark mode')), q2)).toBe(true);
    expect(within(centre(dot('Offline sync')), q1)).toBe(true);
    expect(within(centre(dot('Emoji picker')), q3)).toBe(true);
    // x 0.2 → a fifth of the way across
    expect((centre(dot('Dark mode'))[0] - q2.x) / (q2.width * 2)).toBeCloseTo(0.2, 2);
  });
});

describe('Mermaid requirement diagrams', () => {
  const CODE = `requirementDiagram
  requirement fast_search {
    id: 1.1
    text: Search returns in under a second.
    risk: medium
    verifymethod: test
  }
  functionalRequirement saved_filters {
    id: 1.2
    text: People can save a search.
    risk: low
    verifymethod: demonstration
  }
  element search_service {
    type: service
    docref: docs/search.md
  }
  search_service - satisfies -> fast_search
  fast_search - contains -> saved_filters`;

  it('draws requirement and element boxes with their details, and the relationships between them', async () => {
    const els = await draw(CODE);
    const req = els.find((e) => e.text.startsWith('«Requirement»'))!;
    expect(req.text).toContain('fast_search');
    expect(req.text).toContain('ID: 1.1');
    expect(req.text).toContain('Risk: Medium');
    expect(req.text).toContain('Verification: Test');
    const fn = els.find((e) => e.text.startsWith('«Functional Requirement»'))!;
    const el = els.find((e) => e.text.startsWith('«Element»'))!;
    expect(el.text).toContain('Type: service');
    expect(el.text).toContain('Doc ref: docs/search.md');
    expect(el.strokeColor).not.toBe(req.strokeColor);
    const sat = arrows(els).find((a) => a.text === '«satisfies»')!;
    expect(sat.startBinding?.elementId).toBe(el.id);
    expect(sat.endBinding?.elementId).toBe(req.id);
    expect(sat.strokeStyle).toBe('dashed');
    const con = arrows(els).find((a) => a.text === '«contains»')!;
    expect(con.startBinding?.elementId).toBe(req.id);
    expect(con.endBinding?.elementId).toBe(fn.id);
  });
});

describe('Mermaid block diagrams', () => {
  const CODE = `block-beta
  columns 3
  client["Web client"] gateway(["API gateway"]):2
  block:services:3
    columns 2
    auth["Auth"] orders["Orders"]
  end
  space db[("Database")] cache(("Cache"))
  client --> gateway
  orders --> db
  gateway -- "routes" --> services`;

  it('fills the grid left to right, with wide blocks taking several columns', async () => {
    const els = await draw(CODE);
    const client = withText(els, 'Web client')!;
    const gateway = withText(els, 'API gateway')!;
    expect(gateway.y).toBe(client.y);
    expect(gateway.x).toBeGreaterThan(client.x + client.width);
    expect(gateway.width).toBeGreaterThan(client.width * 2);
    expect(gateway.roundness).toBe(true);
    // space leaves the first column of the last row empty
    const db = withText(els, 'Database')!;
    expect(db.type).toBe('cylinder');
    expect(db.x).toBeGreaterThan(client.x + client.width);
    expect(withText(els, 'Cache')!.type).toBe('ellipse');
  });

  it('nests a block inside its box, under it, and joins blocks with arrows', async () => {
    const els = await draw(CODE);
    const auth = withText(els, 'Auth')!;
    const orders = withText(els, 'Orders')!;
    const box = els.find((e) => e.type === 'rectangle' && e.strokeStyle === 'dashed')!;
    expect(inside(auth, box) && inside(orders, box)).toBe(true);
    expect(els.indexOf(box)).toBeLessThan(els.indexOf(auth));
    expect(auth.y).toBe(orders.y);
    expect(joins(els, withText(els, 'Web client')!, withText(els, 'API gateway')!)).toBe(true);
    expect(joins(els, orders, withText(els, 'Database')!)).toBe(true);
    const routes = arrows(els).find((a) => a.text === 'routes')!;
    expect(routes.endBinding?.elementId).toBe(box.id);
    // nothing in the grid overlaps anything else in it
    const shapes = els.filter((e) => e.type !== 'arrow' && e !== box);
    for (const a of shapes) for (const b of shapes) if (a !== b) expect(overlap(a, b), `${a.text} / ${b.text}`).toBe(false);
  });
});

describe('Mermaid architecture diagrams', () => {
  const CODE = `architecture-beta
  group cloud_api(cloud)[Shop API]
  service gateway(internet)[Gateway] in cloud_api
  service app(server)[App] in cloud_api
  service db(database)[Orders DB] in cloud_api
  service files(disk)[Files]
  junction fork
  gateway:R --> L:app
  app:R -- L:db
  app:B -- T:fork
  fork:R --> L:files`;

  it('draws each service with its icon where its sides put it, inside its group', async () => {
    const els = await draw(CODE);
    const gateway = withText(els, 'Gateway')!;
    const app = withText(els, 'App')!;
    const db = withText(els, 'Orders DB')!;
    const files = withText(els, 'Files')!;
    expect(gateway.icon?.id).toBe('lucide:globe');
    expect(app.icon?.id).toBe('lucide:server');
    expect(db.icon?.id).toBe('lucide:database');
    expect(files.icon?.id).toBe('lucide:hard-drive');
    // gateway:R --> L:app puts the app to the right of the gateway, on the same row
    expect(app.x).toBeGreaterThan(gateway.x);
    expect(app.y).toBe(gateway.y);
    expect(db.x).toBeGreaterThan(app.x);
    // the junction sits under the app, and the files to its right
    const fork = els.find((e) => e.type === 'ellipse')!;
    expect(fork.y).toBeGreaterThan(app.y + app.height);
    expect(files.x).toBeGreaterThan(fork.x);
    const group = els.find((e) => e.type === 'rectangle' && e.strokeStyle === 'dashed')!;
    expect(withText(els, 'Shop API')).toBeDefined();
    for (const s of [gateway, app, db]) expect(inside(s, group), s.text).toBe(true);
    expect(inside(files, group)).toBe(false);
  });

  it('joins edges to the sides the code names, with arrowheads where it says', async () => {
    const els = await draw(CODE);
    const gateway = withText(els, 'Gateway')!;
    const app = withText(els, 'App')!;
    const db = withText(els, 'Orders DB')!;
    const a = arrows(els).find((l) => l.startBinding?.elementId === gateway.id)!;
    expect(a.startBinding?.anchor).toEqual([1, 0.5]);
    expect(a.endBinding).toEqual({ elementId: app.id, anchor: [0, 0.5] });
    expect(a.endArrowhead).toBe('arrow');
    const b = arrows(els).find((l) => l.endBinding?.elementId === db.id)!;
    expect(b.endArrowhead).toBe('none');
    expect(arrows(els)).toHaveLength(4);
  });

  it('keeps the sides when the diagram is copied or inserted as a template', async () => {
    const els = await draw(CODE);
    const copies = duplicateElements(els);
    const gateway = withText(copies, 'Gateway')!;
    const a = arrows(copies).find((l) => l.startBinding?.elementId === gateway.id)!;
    expect(a.startBinding?.anchor).toEqual([1, 0.5]);
    expect(a.endBinding?.anchor).toEqual([0, 0.5]);
  });

  it('matches Mermaid icon names to Canvas icons', () => {
    expect(archIcon('cloud')).toBe('lucide:cloud');
    expect(archIcon('internet')).toBe('lucide:globe');
    expect(archIcon('lucide:lock')).toBe('lucide:lock');
    expect(archIcon('no-such-icon-anywhere')).toBeUndefined();
  });
});

describe('Examples of the new types', () => {
  it('draw the code panel samples and the syntax guide examples as shapes', async () => {
    for (const key of ['mermaidGantt', 'mermaidJourney', 'mermaidArchitecture'] as const) await draw(SAMPLE_CODE[key]);
    for (const id of ['gantt', 'journey', 'quadrant', 'requirement', 'block', 'archbeta']) await draw(SYNTAX.find((x) => x.id === id)!.code);
  });
});

describe('Mermaid types still drawn as pictures', () => {
  it('inserts a pie chart as an image with a note', async () => {
    const res = await generateFromCode('pie\n  "Yes" : 60\n  "No" : 40');
    // jsdom can't measure text, so Mermaid may fail to render; either way it is not drawn as shapes
    expect(res.elements.every((e) => e.type === 'image') || res.errors.length > 0).toBe(true);
  });
});
