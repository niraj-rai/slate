import type { Point, StyleDefaults, XElement } from '../types';
import { normalizeLinear } from '../lib/element';
import { STICKY, TINT, mk, moved, type Kit } from './kit';
import { INK, MUTED, block, flow, title } from './ml';

/*
 * Business, planning and process diagrams: a PERT chart, an OKR tree, impact / effort
 * and BCG matrices, PESTLE, five forces, a decision matrix, a business model canvas, a flywheel, a service
 * blueprint, a fault tree, a causal loop diagram, an empathy map, an affinity diagram, a story map, a
 * sitemap and a concept map. All are ordinary editable elements.
 */

type Tint = readonly [string, string];

const centre = (e: XElement): Point => [e.x + e.width / 2, e.y + e.height / 2];

/** An arrow bound to both elements that bends through `mid`. */
function curveVia(h: Kit, a: XElement, b: XElement, mid: Point, text = '', stroke = '#495057'): XElement {
  const el = h.link(a, b, 'arrow', stroke, text, 'curved');
  return { ...el, ...normalizeLinear(el, [centre(a), mid, centre(b)]), fontSize: 20 };
}

/** The middle of a and b, pushed away from `from` by `k` of its distance. */
function bulge(a: XElement, b: XElement, from: Point, k: number): Point {
  const [ax, ay] = centre(a);
  const [bx, by] = centre(b);
  const m: Point = [(ax + bx) / 2, (ay + by) / 2];
  return [m[0] + (m[0] - from[0]) * k, m[1] + (m[1] - from[1]) * k];
}


/* ---------- PERT chart ---------- */

export const PERT = `// PERT chart: tasks with their length, earliest start and finish, and slack
title PERT chart: launching an app
subtitle Each box is a task with its length, earliest start (ES) and finish (EF) in days, and its slack. Red is the critical path.
direction right

Start [shape: ellipse, color: gray]
A [color: red, label: "A · Requirements\\n3 days\\nES 0 · EF 3\\nslack 0"]
B [color: red, label: "B · Design\\n4 days\\nES 3 · EF 7\\nslack 0"]
C [color: red, label: "C · Build API\\n6 days\\nES 7 · EF 13\\nslack 0"]
D [label: "D · Build UI\\n5 days\\nES 7 · EF 12\\nslack 1"]
E [label: "E · Content\\n3 days\\nES 3 · EF 6\\nslack 10"]
F [color: red, label: "F · Testing\\n3 days\\nES 13 · EF 16\\nslack 0"]
G [color: red, label: "G · Launch\\n1 day\\nES 16 · EF 17\\nslack 0"]
End [shape: ellipse, color: gray]
Critical path [shape: sticky, label: "Critical path A → B → C → F → G: 17 days. A delay on any red task delays the launch; D can slip 1 day and E 10."]

Start > A: [color: red]
A > B: [color: red]
B > C: [color: red]
C > F: [color: red]
F > G: [color: red]
G > End: [color: red]
A > E
B > D
D > F
E > G
`;

/* ---------- OKR tree ---------- */

export const OKR_TREE = `// OKR tree: objective, key results, initiatives
title OKR tree
subtitle One objective, the key results that show it is met, and the initiatives that move each result.
direction down
edges elbow

Objective [color: purple, label: "Objective\\nMake getting started effortless"]
KR1 [color: blue, label: "KR1 · Time to first result\\nfrom 3 days to 1 day\\n45% done"]
KR2 [color: blue, label: "KR2 · Activation rate\\nfrom 40% to 60%\\n30% done"]
KR3 [color: blue, label: "KR3 · Week-one support tickets\\nfrom 120 to 50\\n70% done"]
Guided setup [color: green]
Sample data [color: green]
Welcome checklist [color: green]
In-app tips [color: green]
Better help articles [color: green]
Live chat in week one [color: green]

Objective > KR1, KR2, KR3
KR1 > Guided setup, Sample data
KR2 > Welcome checklist, In-app tips
KR3 > Better help articles, Live chat in week one
`;

/* ---------- 2×2 matrices: impact / effort and BCG ---------- */

function quadrants(h: Kit, cells: [string, string, Tint][], w: number, ht: number): XElement[] {
  return cells.flatMap(([name, hint, tint], i) => {
    const x = (i % 2) * w;
    const y = Math.floor(i / 2) * ht;
    return [
      h.shape('rectangle', x, y, w - 10, ht - 10, '', { bg: tint[1], stroke: tint[0], roundness: false }),
      h.text(x + 16, y + 14, name, 20, tint[0]),
      h.text(x + 16, y + 44, hint, 14, MUTED),
    ];
  });
}

/** Arrows along the left and bottom edges, labelled at their ends. */
function axes(h: Kit, w: number, ht: number, yLabel: string, xLabel: string, yLow: string, yHigh: string, xLow: string, xHigh: string): XElement[] {
  return [
    h.line([[-30, ht], [-30, 0]], INK, 'arrow', 2),
    h.line([[0, ht + 30], [w, ht + 30]], INK, 'arrow', 2),
    h.text(-170, ht / 2 - 12, yLabel, 18),
    h.textAt(w / 2, ht + 58, xLabel, 18),
    h.text(-120, -6, yHigh, 14, MUTED),
    h.text(-120, ht - 20, yLow, 14, MUTED),
    h.text(0, ht + 42, xLow, 14, MUTED),
    h.text(w - 60, ht + 42, xHigh, 14, MUTED),
  ];
}

export function impactEffort(style: StyleDefaults): XElement[] {
  const h = mk(style);
  const out: XElement[] = [...title(h, 'Impact / effort matrix', 'Place each idea by how much it helps and how much work it takes. Start with the quick wins.')];
  out.push(
    ...quadrants(h, [
      ['Quick wins', 'High impact, low effort: do these first', TINT.green],
      ['Big bets', 'High impact, high effort: plan them', TINT.blue],
      ['Fill-ins', 'Low impact, low effort: when there is time', TINT.yellow],
      ['Money pits', 'Low impact, high effort: drop them', TINT.red],
    ], 400, 300),
  );
  out.push(...axes(h, 790, 590, 'Impact', 'Effort', 'Low', 'High', 'Low', 'High'));
  const notes: [number, number, string, string][] = [
    [20, 90, 'Fix the signup typo', STICKY.green],
    [190, 170, 'Save filters', STICKY.green],
    [420, 90, 'Mobile app', STICKY.blue],
    [590, 170, 'New pricing', STICKY.blue],
    [20, 390, 'New icons', STICKY.yellow],
    [420, 390, 'Rebuild the editor', STICKY.red],
  ];
  for (const [x, y, text, color] of notes) out.push(h.sticky(x, y, text, color, 160, 90));
  return out;
}

export function bcgMatrix(style: StyleDefaults): XElement[] {
  const h = mk(style);
  const out: XElement[] = [...title(h, 'BCG growth-share matrix', 'Products placed by market growth and their share of it. Circle size is revenue.')];
  out.push(
    ...quadrants(h, [
      ['Stars', 'Invest to keep growing', TINT.yellow],
      ['Question marks', 'Invest or drop', TINT.purple],
      ['Cash cows', 'Keep, and use the cash', TINT.green],
      ['Dogs', 'Sell, fix or close', TINT.gray],
    ], 400, 300),
  );
  out.push(...axes(h, 790, 590, 'Market growth', 'Relative market share', 'Low', 'High', 'High', 'Low'));
  const dot = (cx: number, cy: number, r: number, text: string, tint: Tint) =>
    h.shape('ellipse', cx - r, cy - r, r * 2, r * 2, text, { bg: tint[0], stroke: tint[0], fontSize: 13, opacity: 70 });
  out.push(dot(200, 190, 60, 'Product A', TINT.yellow), dot(560, 180, 36, 'Product B', TINT.purple), dot(700, 120, 26, 'C', TINT.purple));
  out.push(dot(190, 470, 78, 'Product D', TINT.green), dot(600, 470, 34, 'Product E', TINT.gray));
  return out;
}

/* ---------- PESTLE ---------- */

export function pestle(style: StyleDefaults): XElement[] {
  const h = mk(style);
  const out: XElement[] = [...title(h, 'PESTLE analysis', 'Six kinds of outside change that could affect the plan. Add a sticky for each factor, then mark the ones that matter most.')];
  const cols: [string, string, Tint, string, string][] = [
    ['P', 'Political', TINT.red, 'New trade rules', 'Election next year'],
    ['E', 'Economic', TINT.orange, 'Interest rates rising', 'Spending is flat'],
    ['S', 'Social', TINT.yellow, 'Remote work is normal', 'Older customers online'],
    ['T', 'Technological', TINT.green, 'AI tools at work', 'Most buying is on phones'],
    ['L', 'Legal', TINT.blue, 'Data protection law', 'Accessibility rules'],
    ['E', 'Environmental', TINT.teal, 'Carbon reporting', 'Less packaging'],
  ];
  const sticky = [STICKY.red, STICKY.orange, STICKY.yellow, STICKY.green, STICKY.blue, STICKY.blue];
  cols.forEach(([letter, name, tint, a, b], i) => {
    const x = i * 210;
    out.push(h.shape('rectangle', x, 0, 200, 110, `${letter}\n${name}`, { bg: tint[1], stroke: tint[0], fontSize: 20, roundness: true }));
    out.push(h.sticky(x + 10, 130, a, sticky[i], 180, 100), h.sticky(x + 10, 245, b, sticky[i], 180, 100));
  });
  return out;
}

/* ---------- Porter's five forces ---------- */

export function fiveForces(style: StyleDefaults): XElement[] {
  const h = mk(style);
  const out: XElement[] = [...title(h, 'Five forces: a food delivery market', 'Four outside pressures push on the rivalry in the middle. The stronger they are, the harder it is to make a profit.')];
  const force = (x: number, y: number, name: string, level: string, why: string, tint: Tint) =>
    h.shape('rectangle', x, y, 300, 130, `${name}\n${level}\n${why}`, { bg: tint[1], stroke: tint[0], fontSize: 15, roundness: true });
  const rivalry = force(400, 230, 'Competitive rivalry', 'High', 'Three big apps fight on price', TINT.red);
  const entrants = force(400, 0, 'Threat of new entrants', 'Medium', 'Easy to launch, hard to scale', TINT.orange);
  const substitutes = force(400, 460, 'Threat of substitutes', 'Medium', 'Cooking, takeaway, meal kits', TINT.orange);
  const suppliers = force(0, 230, 'Bargaining power of suppliers', 'Low', 'Many restaurants to choose from', TINT.green);
  const buyers = force(800, 230, 'Bargaining power of buyers', 'High', 'Switching apps costs nothing', TINT.red);
  out.push(rivalry, entrants, substitutes, suppliers, buyers);
  out.push(flow(h, entrants, rivalry), flow(h, substitutes, rivalry), flow(h, suppliers, rivalry), flow(h, buyers, rivalry));
  return out;
}

/* ---------- decision matrix ---------- */

export function decisionMatrix(style: StyleDefaults): XElement[] {
  const h = mk(style);
  const out: XElement[] = [...title(h, 'Decision matrix: how to get a new booking system', 'Score each option from 1 to 5 against each criterion. The weighted total picks the winner.')];
  const options = ['Build in-house', 'Buy a tool', 'Outsource'];
  const criteria: [string, number, number[]][] = [
    ['Cost', 0.3, [4, 2, 5]],
    ['Speed', 0.25, [3, 5, 2]],
    ['Quality', 0.25, [4, 4, 3]],
    ['Risk', 0.2, [3, 4, 4]],
  ];
  const totals = options.map((_, o) => criteria.reduce((s, [, w, sc]) => s + w * sc[o], 0));
  const best = totals.indexOf(Math.max(...totals));
  const widths = [200, 110, 180, 180, 180];
  const xs = widths.map((_, i) => widths.slice(0, i).reduce((a, b) => a + b, 0));
  const RH = 56;
  const cell = (col: number, row: number, text: string, bg = '#ffffff', stroke = '#adb5bd', fontSize = 16) =>
    h.shape('rectangle', xs[col], row * RH, widths[col], RH, text, { bg, stroke, fontSize, roundness: false, strokeWidth: 1 });
  const head = TINT.blue[1];
  const win = TINT.green[1];
  out.push(cell(0, 0, 'Criterion', head), cell(1, 0, 'Weight', head));
  options.forEach((o, i) => out.push(cell(i + 2, 0, o, i === best ? win : head)));
  criteria.forEach(([name, w, scores], r) => {
    out.push(cell(0, r + 1, name), cell(1, r + 1, `${Math.round(w * 100)}%`));
    scores.forEach((s, i) => out.push(cell(i + 2, r + 1, String(s), i === best ? '#f4fcf5' : '#ffffff')));
  });
  const last = criteria.length + 1;
  out.push(cell(0, last, 'Weighted total', TINT.gray[1]), cell(1, last, '100%', TINT.gray[1]));
  totals.forEach((t, i) => out.push(cell(i + 2, last, t.toFixed(2), i === best ? win : TINT.gray[1], i === best ? TINT.green[0] : '#adb5bd', 18)));
  out.push(h.text(0, (last + 1) * RH + 20, `Winner: ${options[best]}. Weighted total = sum of weight × score.`, 16, TINT.green[0]));
  return out;
}

/* ---------- business model canvas ---------- */

export function businessModelCanvas(style: StyleDefaults): XElement[] {
  const h = mk(style);
  const cells: [string, string, number, number, number, number][] = [
    ['Key partners', 'Who helps us deliver?', 0, 0, 250, 480],
    ['Key activities', 'What must we do well?', 250, 0, 250, 240],
    ['Key resources', 'What do we need?', 250, 240, 250, 240],
    ['Value propositions', 'What do we offer?\nWhy does it matter?', 500, 0, 250, 480],
    ['Customer relationships', 'How do we win and\nkeep customers?', 750, 0, 250, 240],
    ['Channels', 'How do we reach them?', 750, 240, 250, 240],
    ['Customer segments', 'Who do we create\nvalue for?', 1000, 0, 250, 480],
    ['Cost structure', 'What are the biggest costs?', 0, 480, 625, 200],
    ['Revenue streams', 'How, and how much, do customers pay?', 625, 480, 625, 200],
  ];
  const out: XElement[] = [...title(h, 'Business model canvas', 'How a business creates, delivers and earns from value, on one page. Fill it with stickies.')];
  const grid: XElement[] = [];
  for (const [name, hint, x, y, w, ht] of cells) grid.push(h.frame(x, y, w - 10, ht - 10, name), h.text(x + 12, y + 12, hint, 14, MUTED));
  grid.push(h.sticky(510, 110, 'Fresh meals in 20 minutes, no planning', STICKY.yellow, 220, 110), h.sticky(1010, 110, 'Busy parents', STICKY.blue, 220, 90));
  return [...out, ...moved(grid, 0, 30)];
}

/* ---------- flywheel ---------- */

export function flywheel(style: StyleDefaults): XElement[] {
  const h = mk(style);
  const out: XElement[] = [...title(h, 'Flywheel', 'Each stage feeds the next, so the wheel spins faster the longer it turns.')];
  const C: Point = [500, 330];
  const R = 250;
  const hub = h.shape('ellipse', C[0] - 100, C[1] - 100, 200, 200, 'Customers\nat the centre', { bg: TINT.purple[1], stroke: TINT.purple[0], fontSize: 18 });
  out.push(hub);
  const stages: [string, Tint][] = [
    ['Attract\nvisitors find us', TINT.blue],
    ['Engage\nthey try it', TINT.teal],
    ['Delight\nthey succeed', TINT.green],
    ['Retain\nthey stay', TINT.yellow],
    ['Refer\nthey tell friends', TINT.orange],
  ];
  const nodes = stages.map(([text, tint], i) => {
    const a = -Math.PI / 2 + (i * 2 * Math.PI) / stages.length;
    return h.shape('ellipse', C[0] + R * Math.cos(a) - 95, C[1] + R * Math.sin(a) - 50, 190, 100, text, { bg: tint[1], stroke: tint[0], fontSize: 16 });
  });
  out.push(...nodes);
  nodes.forEach((n, i) => out.push(curveVia(h, n, nodes[(i + 1) % nodes.length], bulge(n, nodes[(i + 1) % nodes.length], C, 0.35), '', TINT.purple[0])));
  return out;
}

/* ---------- service blueprint ---------- */

export const SERVICE_BLUEPRINT = `swimlane
// Service blueprint: what the customer sees and does, and the work behind it
title Service blueprint: booking a plumber
subtitle What the customer sees and does, and the work behind it. Frontstage is what they see; everything below the line of visibility is out of their sight.
direction right
phases Find a plumber, Book a visit, The visit, Pay and review

lane Physical evidence [color: gray] {
  Search results [phase: Find a plumber]
  Booking page [phase: Book a visit]
  Van and uniform [phase: The visit]
  Invoice email [phase: Pay and review]
}
lane Customer actions [color: yellow] {
  Searches for help [phase: Find a plumber]
  Picks a time [phase: Book a visit]
  Lets the plumber in [phase: The visit]
  Pays and rates [phase: Pay and review]
}
lane Frontstage [color: blue] {
  Website and reviews [phase: Find a plumber]
  Booking form [phase: Book a visit]
  Plumber fixes the leak [phase: The visit]
  Payment page [phase: Pay and review]
}
lane Backstage, behind the line of visibility [color: purple] {
  Keep listings fresh [phase: Find a plumber]
  Dispatcher assigns job [phase: Book a visit]
  Plumber logs parts [phase: The visit]
  Send the invoice [phase: Pay and review]
}
lane Support processes [color: green] {
  Marketing tools [phase: Find a plumber]
  Scheduling system [phase: Book a visit]
  Parts stock [phase: The visit]
  Payments provider [phase: Pay and review]
}

Searches for help > Picks a time > Lets the plumber in > Pays and rates
Searches for help > Website and reviews > Keep listings fresh
Picks a time > Booking form > Dispatcher assigns job
Lets the plumber in > Plumber fixes the leak > Plumber logs parts
Pays and rates > Payment page > Send the invoice
Keep listings fresh --> Marketing tools
Dispatcher assigns job --> Scheduling system
Plumber logs parts --> Parts stock
Send the invoice --> Payments provider
`;

/* ---------- fault tree ---------- */


export const FAULT_TREE = `// Fault tree: from the top failure down to its basic causes
title Fault tree: why the website goes down
subtitle Start from the failure at the top. An OR gate fails if any input fails; an AND gate only if all of them do.
direction down
edges elbow

Website is down [color: red]
Top OR [shape: diamond, label: "OR"]
Server fails
Server AND [shape: diamond, label: "AND"]
Software fault
Software OR [shape: diamond, label: "OR"]
Network outage [shape: ellipse, label: "Network outage\\np = 0.002"]
Main power fails [shape: ellipse, label: "Main power fails\\np = 0.01"]
Backup power fails [shape: ellipse, label: "Backup power fails\\np = 0.05"]
Bad release [shape: ellipse, label: "Bad release\\np = 0.02"]
Database overloaded [shape: diamond, label: "Database overloaded\\n(not analysed further)"]

Website is down - Top OR
Top OR - Server fails, Software fault, Network outage
Server fails - Server AND
Server AND - Main power fails, Backup power fails
Software fault - Software OR
Software OR - Bad release, Database overloaded
`;

/* ---------- causal loop diagram ---------- */

export function causalLoop(style: StyleDefaults): XElement[] {
  const h = mk(style);
  const out: XElement[] = [
    ...title(h, 'Causal loop diagram: growth and its limit', '+ means both move the same way, − the opposite way. R loops amplify change; B loops push back. ‖ is a delay.'),
  ];
  const v = (cx: number, cy: number, text: string) => h.shape('rectangle', cx - 85, cy - 30, 170, 60, text, { bg: '#ffffff', stroke: '#495057', fontSize: 16, roundness: true, strokeWidth: 1 });
  const customers = v(470, 290, 'Customers');
  const word = v(210, 90, 'Word of mouth');
  const fresh = v(210, 490, 'New customers');
  const support = v(760, 110, 'Support requests');
  const wait = v(930, 330, 'Wait time');
  const churn = v(740, 520, 'Customers leaving');
  out.push(customers, word, fresh, support, wait, churn);
  const r: Point = [300, 290];
  const b: Point = [740, 320];
  const link = (a: XElement, z: XElement, sign: string, loop: Point) => curveVia(h, a, z, bulge(a, z, loop, 0.45), sign);
  out.push(link(customers, word, '+', r), link(word, fresh, '+', r), link(fresh, customers, '+', r));
  const late = link(wait, churn, '+', b);
  out.push(link(customers, support, '+', b), link(support, wait, '+', b), late, link(churn, customers, '−', b));
  // the delay mark: two short strokes across the middle of the wait → leaving link
  const [mx, my] = bulge(wait, churn, b, 0.45).map((n) => Math.round(n)) as Point;
  out.push(h.line([[mx - 4, my - 14], [mx + 8, my + 10]], INK, 'none', 2), h.line([[mx + 4, my - 18], [mx + 16, my + 6]], INK, 'none', 2));
  const loop = (p: Point, letter: string, name: string, tint: Tint) => [
    h.shape('ellipse', p[0] - 28, p[1] - 28, 56, 56, letter, { bg: tint[1], stroke: tint[0], fontSize: 22 }),
    h.textAt(p[0], p[1] + 46, name, 13, tint[0]),
  ];
  out.push(...loop(r, 'R', 'Reinforcing', TINT.green), ...loop(b, 'B', 'Balancing', TINT.orange));
  return out;
}

/* ---------- empathy map ---------- */

export function empathyMap(style: StyleDefaults): XElement[] {
  const h = mk(style);
  const out: XElement[] = [...title(h, 'Empathy map', 'What one person says, thinks, does and feels, from research. Then their pains and gains.')];
  const q: [string, number, number, string, string, string][] = [
    ['Says', 0, 0, '“I just want it to work.”', '“Is there a cheaper plan?”', STICKY.blue],
    ['Thinks', 410, 0, 'Worries about doing it wrong', 'Wonders if it is worth it', STICKY.purple],
    ['Does', 0, 290, 'Reads reviews first', 'Asks a friend for help', STICKY.green],
    ['Feels', 410, 290, 'Unsure at the start', 'Proud when it works', STICKY.orange],
  ];
  for (const [name, x, y, a, b, color] of q) {
    const label = h.text(0, y + 12, name, 20);
    out.push(h.shape('rectangle', x, y, 400, 280, '', { bg: '#ffffff', stroke: '#ced4da', roundness: false }), { ...label, x: x === 0 ? x + 16 : x + 384 - label.width });
    const left = x === 0 ? x + 16 : x + 224;
    const top = y === 0 ? y + 50 : y + 120;
    out.push(h.sticky(left, top, a, color, 160, 75), h.sticky(left, top + 85, b, color, 160, 75));
  }
  out.push(h.shape('ellipse', 325, 200, 170, 170, 'Sam\nfirst-time buyer', { bg: TINT.yellow[1], stroke: TINT.yellow[0], fontSize: 16 }));
  out.push(block(h, 0, 590, 400, 150, 'Pains\nToo many choices · hidden costs', TINT.red, 16), block(h, 410, 590, 400, 150, 'Gains\nSaves an hour a week · feels in control', TINT.green, 16));
  return out;
}

/* ---------- affinity diagram ---------- */

export function affinity(style: StyleDefaults): XElement[] {
  const h = mk(style);
  const out: XElement[] = [...title(h, 'Affinity diagram: what users told us', 'Put each finding on a sticky, move similar ones together, then name each group.')];
  const groups: [string, Tint, string, string[]][] = [
    ['Getting started is confusing', TINT.red, STICKY.red, ['“Where do I begin?”', 'Skipped the tour', 'Gave up at step 3']],
    ['Prices are unclear', TINT.orange, STICKY.orange, ['“What does Pro add?”', 'Expected a free plan', 'Surprised by tax']],
    ['Speed is loved', TINT.green, STICKY.green, ['“So fast!”', 'Uses it every day', 'Recommended it']],
    ['Wants it on the phone', TINT.blue, STICKY.blue, ['Works on the train', '“Is there an app?”', 'Shares from phone']],
  ];
  groups.forEach(([name, tint, color, notes], i) => {
    const x = i * 260;
    out.push(block(h, x, 0, 240, 70, name, tint, 16));
    notes.forEach((n, j) => out.push(h.sticky(x + 10, 90 + j * 110, n, color, 220, 95)));
  });
  out.push(h.frame(1050, 0, 240, 420, 'Not sorted yet'), h.sticky(1060, 40, 'Dark mode?', STICKY.yellow, 200, 90), h.sticky(1060, 150, 'Export to PDF', STICKY.yellow, 200, 90));
  return out;
}

/* ---------- user story map ---------- */

export const STORY_MAP = `swimlane
// User story map: the backbone of tasks left to right, stories sliced into releases below
title User story map: a meal planning app
subtitle The backbone runs left to right in the order people use it. Stories below are sliced into releases.
direction right
phases Search, Browse by diet, Add to the plan, Change servings, Make a list, Order online

lane Activities [color: orange] {
  Find recipes [phase: Search]
  Plan the week [phase: Add to the plan]
  Shop [phase: Make a list]
}
lane Release 1 (MVP) [color: green] {
  Search by name [phase: Search, shape: sticky]
  Vegetarian filter [phase: Browse by diet, shape: sticky]
  Drag a recipe to a day [phase: Add to the plan, shape: sticky]
  List from the plan [phase: Make a list, shape: sticky]
}
lane Release 2 [color: gray] {
  Search by ingredient [phase: Search, shape: sticky]
  More diets [phase: Browse by diet, shape: sticky]
  Servings per meal [phase: Change servings, shape: sticky]
  Group by aisle [phase: Make a list, shape: sticky]
  Send to a shop [phase: Order online, shape: sticky]
}

Find recipes > Plan the week > Shop
`;

/* ---------- sitemap ---------- */

export const SITEMAP = `// Sitemap: every page and where it sits
title Sitemap
subtitle Every page of the site and where it sits. Each level down is one more click from the home page.
direction down
edges elbow

Home [color: purple]
Products [color: blue]
Pricing [color: blue]
Blog [color: blue]
About [color: blue]
Account [color: blue]
Product A
Product B
Compare
Articles
Topics
Team
Careers
Contact
Sign in
Settings

Home - Products, Pricing, Blog, About, Account
Products - Product A, Product B, Compare
Blog - Articles, Topics
About - Team, Careers, Contact
Account - Sign in, Settings
`;

/* ---------- concept map ---------- */

export const CONCEPT_MAP = `// Concept map: concepts joined by linking words
title Concept map: how plants make food
subtitle Concepts in boxes, joined by linking words, so each arrow reads as a sentence: “plants carry out photosynthesis”.
direction down

Plants [color: green]
Leaves [color: green]
Photosynthesis [color: purple]
Sunlight [color: yellow]
Water [color: blue]
Carbon dioxide [color: gray]
Glucose [color: orange]
Oxygen [color: blue]
Animals [color: red]

Plants > Photosynthesis: carry out
Plants > Leaves: have
Photosynthesis > Leaves: happens in
Photosynthesis > Sunlight, Water, Carbon dioxide: uses
Photosynthesis > Glucose: makes
Photosynthesis > Oxygen: releases
Oxygen < Animals: breathe in
Carbon dioxide <-- Animals: breathe out
`;
