import type { Point, StyleDefaults, XElement } from '../types';
import { normalizeLinear } from '../lib/element';
import { STICKY, TINT, mk, moved, type Kit } from './kit';
import { INK, MUTED, block, dashed, flow, title } from './ml';

/*
 * Business, planning and process diagrams: a Gantt chart and a PERT chart, an OKR tree, impact / effort
 * and BCG matrices, PESTLE, five forces, a decision matrix, a business model canvas, a flywheel, a service
 * blueprint, a fault tree, a causal loop diagram, an empathy map, an affinity diagram, a story map, a
 * sitemap and a concept map. All are ordinary editable elements.
 */

type Tint = readonly [string, string];

const GRID = '#dee2e6';
const CRITICAL = '#e03131';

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

const thick = (el: XElement, stroke = CRITICAL): XElement => ({ ...el, strokeColor: stroke, strokeWidth: 3 });

/* ---------- Gantt chart ---------- */

export function gantt(style: StyleDefaults): XElement[] {
  const h = mk(style);
  const out: XElement[] = [...title(h, 'Gantt chart: website relaunch', 'Each bar is a task: when it starts, how long it takes and what it waits for. The diamond is a milestone.')];
  const L = 220;
  const W = 90;
  const R = 54;
  const WEEKS = 9;
  type Row = { phase: string; tint: Tint } | { task: string; start: number; len: number; tint: Tint };
  const rows: Row[] = [
    { phase: 'Design', tint: TINT.blue },
    { task: 'Research', start: 0, len: 2, tint: TINT.blue },
    { task: 'Wireframes', start: 2, len: 2, tint: TINT.blue },
    { phase: 'Build', tint: TINT.green },
    { task: 'Back end', start: 4, len: 2.5, tint: TINT.green },
    { task: 'Front end', start: 4, len: 3, tint: TINT.green },
    { phase: 'Launch', tint: TINT.orange },
    { task: 'Testing', start: 7, len: 1, tint: TINT.orange },
    { task: 'Go live', start: 8, len: 0, tint: TINT.orange },
  ];
  const top = 40;
  const bottom = top + rows.length * R;
  for (let i = 0; i <= WEEKS; i++) {
    out.push(h.line([[L + i * W, top - 6], [L + i * W, bottom]], GRID, 'none', 1));
    if (i < WEEKS) out.push(h.textAt(L + i * W + W / 2, 18, `Week ${i + 1}`, 14, MUTED));
  }
  out.push(h.line([[0, top - 6], [L + WEEKS * W, top - 6]], GRID, 'none', 1), h.line([[0, bottom], [L + WEEKS * W, bottom]], GRID, 'none', 1));
  const bars: Record<string, XElement> = {};
  rows.forEach((r, i) => {
    const y = top + i * R;
    if ('phase' in r) {
      out.push(h.text(0, y + R / 2 - 12, r.phase, 18, r.tint[0]));
      return;
    }
    out.push(h.text(18, y + R / 2 - 11, r.task, 16));
    if (r.len === 0) {
      const d = h.shape('diamond', L + r.start * W - 17, y + R / 2 - 17, 34, 34, '', { bg: r.tint[0], stroke: r.tint[0] });
      bars[r.task] = d;
      out.push(d, h.text(L + r.start * W + 24, y + R / 2 - 11, 'Launch', 16, r.tint[0]));
      return;
    }
    const bar = h.shape('rectangle', L + r.start * W, y + 12, r.len * W, R - 24, '', { bg: r.tint[1], stroke: r.tint[0], roundness: true });
    bars[r.task] = bar;
    out.push(bar);
  });
  const dep = (a: string, b: string) => h.link(bars[a], bars[b], 'arrow', '#495057', '', 'elbow');
  out.push(dep('Research', 'Wireframes'), dep('Wireframes', 'Back end'), dep('Wireframes', 'Front end'), dep('Front end', 'Testing'), dep('Testing', 'Go live'));
  const today = L + 5 * W;
  out.push(h.line([[today, top - 20], [today, bottom + 10]], CRITICAL, 'none', 2, 'dashed'), h.textAt(today, bottom + 30, 'Today', 14, CRITICAL));
  return out;
}

/* ---------- PERT chart ---------- */

export function pert(style: StyleDefaults): XElement[] {
  const h = mk(style);
  const out: XElement[] = [
    ...title(h, 'PERT chart: launching an app', 'Each box is a task with its length, earliest start (ES) and finish (EF) in days, and its slack. Red is the critical path.'),
  ];
  const W = 190;
  const H = 100;
  const node = (x: number, y: number, id: string, name: string, days: number, es: number, slack: number) =>
    h.shape('rectangle', x, y, W, H, `${id} · ${name}\n${days} days\nES ${es} · EF ${es + days}\nslack ${slack}`, {
      bg: slack === 0 ? TINT.red[1] : '#ffffff',
      stroke: slack === 0 ? CRITICAL : INK,
      fontSize: 14,
      roundness: true,
      strokeWidth: slack === 0 ? 3 : 2,
    });
  const ends = (x: number, y: number, text: string) => h.shape('ellipse', x, y, 110, 70, text, { bg: TINT.gray[1], stroke: INK, fontSize: 15 });
  const start = ends(0, 155, 'Start');
  const a = node(160, 140, 'A', 'Requirements', 3, 0, 0);
  const b = node(420, 0, 'B', 'Design', 4, 3, 0);
  const e = node(420, 290, 'E', 'Content', 3, 3, 10);
  const c = node(680, 0, 'C', 'Build API', 6, 7, 0);
  const d = node(680, 145, 'D', 'Build UI', 5, 7, 1);
  const f = node(940, 0, 'F', 'Testing', 3, 13, 0);
  const g = node(1060, 210, 'G', 'Launch', 1, 16, 0);
  const end = ends(1310, 225, 'End');
  out.push(start, a, b, e, c, d, f, g, end);
  out.push(thick(flow(h, start, a)), thick(flow(h, a, b)), flow(h, a, e), thick(flow(h, b, c)), flow(h, b, d));
  out.push(thick(flow(h, c, f)), flow(h, d, f), thick(flow(h, f, g)), flow(h, e, g), thick(flow(h, g, end)));
  out.push(h.text(0, 440, 'Critical path A → B → C → F → G: 17 days. A delay on any red task delays the launch; D can slip 1 day and E 10.', 16, MUTED));
  return out;
}

/* ---------- OKR tree ---------- */

export function okrTree(style: StyleDefaults): XElement[] {
  const h = mk(style);
  const out: XElement[] = [...title(h, 'OKR tree', 'One objective, the key results that show it is met, and the initiatives that move each result.')];
  const objective = block(h, 380, 0, 380, 80, 'Objective\nMake getting started effortless', TINT.purple, 17);
  out.push(objective, h.text(-170, 28, 'Objective', 16, MUTED), h.text(-170, 198, 'Key results', 16, MUTED), h.text(-170, 378, 'Initiatives', 16, MUTED));
  const krs: [string, number, string[]][] = [
    ['KR1 · Time to first result\nfrom 3 days to 1 day', 0.45, ['Guided setup', 'Sample data']],
    ['KR2 · Activation rate\nfrom 40% to 60%', 0.3, ['Welcome checklist', 'In-app tips']],
    ['KR3 · Week-one support tickets\nfrom 120 to 50', 0.7, ['Better help articles', 'Live chat in week one']],
  ];
  krs.forEach(([text, done, inits], i) => {
    const x = i * 390;
    const kr = block(h, x, 160, 360, 100, `${text}\n${Math.round(done * 100)}% done`, TINT.blue);
    out.push(kr, h.link(objective, kr, 'arrow', '#495057', '', 'elbow'));
    inits.forEach((name, j) => {
      const ini = block(h, x + j * 190, 340, 170, 76, name, TINT.green, 14);
      out.push(ini, h.link(kr, ini, 'arrow', '#495057', '', 'elbow'));
    });
  });
  return out;
}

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

export function serviceBlueprint(style: StyleDefaults): XElement[] {
  const h = mk(style);
  const out: XElement[] = [
    ...title(h, 'Service blueprint: booking a plumber', 'What the customer sees and does, and the work behind it. Lines mark where the customer’s view stops.'),
  ];
  const L = 200;
  const CW = 250;
  const RH = 110;
  const stages = ['Find a plumber', 'Book a visit', 'The visit', 'Pay and review'];
  const rows: [string, Tint, string[]][] = [
    ['Physical evidence', TINT.gray, ['Search results', 'Booking page', 'Van and uniform', 'Invoice email']],
    ['Customer actions', TINT.yellow, ['Searches for help', 'Picks a time', 'Lets the plumber in', 'Pays and rates']],
    ['Frontstage', TINT.blue, ['Website and reviews', 'Booking form', 'Plumber fixes the leak', 'Payment page']],
    ['Backstage', TINT.purple, ['Keep listings fresh', 'Dispatcher assigns job', 'Plumber logs parts', 'Send the invoice']],
    ['Support processes', TINT.green, ['Marketing tools', 'Scheduling system', 'Parts stock', 'Payments provider']],
  ];
  stages.forEach((s, i) => out.push(block(h, L + i * CW, 0, CW - 20, 50, s, TINT.orange, 16)));
  const cards = rows.map(([name, tint, cells], r) => {
    const y = 80 + r * RH;
    out.push(h.text(0, y + 22, name, 16, tint[0]));
    return cells.map((c, i) => block(h, L + i * CW, y, CW - 20, 70, c, tint, 14));
  });
  out.push(...cards.flat());
  const sep = (r: number, label: string) => {
    const y = 80 + r * RH - 20;
    out.push(dashed(h.line([[0, y], [L + stages.length * CW - 20, y]], MUTED, 'none', 1.5)), h.text(L + stages.length * CW, y - 10, label, 13, MUTED));
  };
  sep(2, 'line of interaction');
  sep(3, 'line of visibility');
  sep(4, 'line of internal interaction');
  for (let i = 0; i < stages.length - 1; i++) out.push(flow(h, cards[1][i], cards[1][i + 1]));
  for (let i = 0; i < stages.length; i++) out.push(flow(h, cards[1][i], cards[2][i]), flow(h, cards[2][i], cards[3][i]), dashed(flow(h, cards[3][i], cards[4][i])));
  return out;
}

/* ---------- fault tree ---------- */

/** A logic gate drawn as an outline, with its name inside so it reads at any zoom. */
function gate(h: Kit, cx: number, top: number, kind: 'AND' | 'OR'): XElement[] {
  const w = 30;
  const ht = 60;
  const pts: Point[] = [];
  if (kind === 'AND') {
    pts.push([cx - w, top + ht], [cx - w, top + w]);
    for (let i = 1; i < 16; i++) {
      const a = Math.PI + (i * Math.PI) / 16;
      pts.push([cx + w * Math.cos(a), top + w + w * Math.sin(a)]);
    }
    pts.push([cx + w, top + w], [cx + w, top + ht], [cx - w, top + ht]);
  } else {
    const q = (p0: Point, p1: Point, p2: Point, t: number): Point => [
      (1 - t) ** 2 * p0[0] + 2 * (1 - t) * t * p1[0] + t ** 2 * p2[0],
      (1 - t) ** 2 * p0[1] + 2 * (1 - t) * t * p1[1] + t ** 2 * p2[1],
    ];
    const bl: Point = [cx - w, top + ht];
    const br: Point = [cx + w, top + ht];
    const apex: Point = [cx, top];
    for (let i = 0; i <= 10; i++) pts.push(q(bl, [cx - w, top + 18], apex, i / 10));
    for (let i = 1; i <= 10; i++) pts.push(q(apex, [cx + w, top + 18], br, i / 10));
    for (let i = 1; i <= 10; i++) pts.push(q(br, [cx, top + ht - 18], bl, i / 10));
  }
  return [h.line(pts, INK, 'none', 2), h.textAt(cx, top + ht - 16, kind, 12)];
}

export function faultTree(style: StyleDefaults): XElement[] {
  const h = mk(style);
  const out: XElement[] = [
    ...title(h, 'Fault tree: why the website goes down', 'Start from the failure at the top. An OR gate fails if any input fails; an AND gate only if all of them do.'),
  ];
  const event = (cx: number, y: number, text: string, tint: Tint = TINT.gray) =>
    h.shape('rectangle', cx - 110, y, 220, 64, text, { bg: tint[1], stroke: tint[0] === TINT.gray[0] ? INK : tint[0], fontSize: 15, roundness: false });
  const basic = (cx: number, y: number, text: string, p: string) => [
    h.shape('ellipse', cx - 80, y, 160, 90, text, { bg: '#ffffff', stroke: INK, fontSize: 14 }),
    h.textAt(cx, y + 108, p, 13, MUTED),
  ];
  const undeveloped = (cx: number, y: number, text: string) => [
    h.shape('diamond', cx - 95, y - 5, 190, 100, text, { bg: '#ffffff', stroke: INK, fontSize: 13 }),
    h.textAt(cx, y + 108, 'not analysed further', 13, MUTED),
  ];
  /** A gate under the event at cx, wired to children whose tops are at `childTop`. */
  const tree = (cx: number, from: number, kind: 'AND' | 'OR', kids: number[], childTop: number) => {
    const g = from + 26;
    const bus = g + 60 + 22;
    out.push(h.line([[cx, from], [cx, g]], INK, 'none', 2), ...gate(h, cx, g, kind), h.line([[cx, g + 60], [cx, bus]], INK, 'none', 2));
    out.push(h.line([[Math.min(...kids), bus], [Math.max(...kids), bus]], INK, 'none', 2));
    for (const k of kids) out.push(h.line([[k, bus], [k, childTop]], INK, 'none', 2));
  };
  out.push(event(560, 0, 'Website is down', TINT.red));
  tree(560, 64, 'OR', [180, 560, 940], 190);
  out.push(event(180, 190, 'Server fails'), event(560, 190, 'Software fault'), ...basic(940, 190, 'Network outage', 'p = 0.002'));
  tree(180, 254, 'AND', [50, 260], 380);
  out.push(...basic(50, 380, 'Main power fails', 'p = 0.01'), ...basic(260, 380, 'Backup power fails', 'p = 0.05'));
  tree(560, 254, 'OR', [480, 700], 380);
  out.push(...basic(480, 380, 'Bad release', 'p = 0.02'), ...undeveloped(700, 380, 'Database\noverloaded'));
  return out;
}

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

export function storyMap(style: StyleDefaults): XElement[] {
  const h = mk(style);
  const out: XElement[] = [
    ...title(h, 'User story map: a meal planning app', 'The backbone runs left to right in the order people use it. Stories below are sliced into releases.'),
  ];
  const L = 180;
  const CW = 200;
  const activities = ['Find recipes', 'Plan the week', 'Shop'];
  const tasks = ['Search', 'Browse by diet', 'Add to the plan', 'Change servings', 'Make a list', 'Order online'];
  const stories: [number, number, string][] = [
    [0, 0, 'Search by name'],
    [1, 0, 'Vegetarian filter'],
    [2, 0, 'Drag a recipe to a day'],
    [4, 0, 'List from the plan'],
    [0, 1, 'Search by ingredient'],
    [1, 1, 'More diets'],
    [3, 1, 'Servings per meal'],
    [4, 1, 'Group by aisle'],
    [5, 1, 'Send to a shop'],
  ];
  out.push(h.line([[L, 22], [L + tasks.length * CW - 10, 22]], MUTED, 'arrow', 2), h.text(0, 12, 'Their journey', 14, MUTED));
  activities.forEach((a, i) => out.push(block(h, L + i * 2 * CW, 50, 2 * CW - 10, 60, a, TINT.orange, 17)));
  tasks.forEach((t, i) => out.push(block(h, L + i * CW, 130, CW - 10, 60, t, TINT.blue, 15)));
  out.push(h.text(0, 70, 'Activities', 15, MUTED), h.text(0, 150, 'Tasks', 15, MUTED));
  const releases = ['Release 1 (MVP)', 'Release 2'];
  releases.forEach((r, k) => {
    const y = 220 + k * 140;
    out.push(dashed(h.line([[0, y], [L + tasks.length * CW - 10, y]], MUTED, 'none', 1.5)), h.text(0, y + 14, r, 15, TINT.green[0]));
  });
  for (const [col, rel, text] of stories) out.push(h.sticky(L + col * CW, 234 + rel * 140, text, STICKY.yellow, CW - 10, 110));
  return out;
}

/* ---------- sitemap ---------- */

export function sitemap(style: StyleDefaults): XElement[] {
  const h = mk(style);
  const out: XElement[] = [...title(h, 'Sitemap', 'Every page of the site and where it sits. Each level down is one more click from the home page.')];
  const page = (x: number, y: number, text: string, tint: Tint, w = 170) => block(h, x, y, w, 56, text, tint, 15);
  const home = page(420, 0, 'Home', TINT.purple);
  out.push(home);
  const sections: [string, string[]][] = [
    ['Products', ['Product A', 'Product B', 'Compare']],
    ['Pricing', []],
    ['Blog', ['Articles', 'Topics']],
    ['About', ['Team', 'Careers', 'Contact']],
    ['Account', ['Sign in', 'Settings']],
  ];
  sections.forEach(([name, kids], i) => {
    const x = i * 210;
    const sec = page(x, 130, name, TINT.blue);
    out.push(sec, h.link(home, sec, 'none', '#495057', '', 'elbow'));
    kids.forEach((k, j) => {
      const y = 230 + j * 76;
      out.push(page(x + 30, y, k, TINT.gray, 150), h.line([[x + 14, 186], [x + 14, y + 28], [x + 30, y + 28]], '#495057', 'none', 2));
    });
  });
  return out;
}

/* ---------- concept map ---------- */

export function conceptMap(style: StyleDefaults): XElement[] {
  const h = mk(style);
  const out: XElement[] = [
    ...title(h, 'Concept map: how plants make food', 'Concepts in boxes, joined by linking words, so each arrow reads as a sentence: “plants carry out photosynthesis”.'),
  ];
  const c = (cx: number, cy: number, text: string, tint: Tint = TINT.blue) => block(h, cx - 90, cy - 30, 180, 60, text, tint, 16);
  const plants = c(500, 30, 'Plants', TINT.green);
  const leaves = c(150, 180, 'Leaves', TINT.green);
  const photo = c(500, 220, 'Photosynthesis', TINT.purple);
  const sun = c(130, 420, 'Sunlight', TINT.yellow);
  const water = c(380, 450, 'Water');
  const co2 = c(640, 590, 'Carbon dioxide', TINT.gray);
  const glucose = c(780, 420, 'Glucose', TINT.orange);
  const oxygen = c(1000, 300, 'Oxygen');
  const animals = c(1000, 590, 'Animals', TINT.red);
  out.push(plants, leaves, photo, sun, water, co2, glucose, oxygen, animals);
  out.push(flow(h, plants, photo, 'carry out'), flow(h, plants, leaves, 'have'), flow(h, photo, leaves, 'happens in'));
  out.push(flow(h, photo, sun, 'uses'), flow(h, photo, water, 'uses'), flow(h, photo, co2, 'uses'));
  out.push(flow(h, photo, glucose, 'makes'), flow(h, photo, oxygen, 'releases'), flow(h, animals, oxygen, 'breathe in'), dashed(flow(h, animals, co2, 'breathe out')));
  return out;
}
