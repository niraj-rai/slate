import type { Point, StyleDefaults, XElement } from '../types';
import { STICKY, TINT, mk } from './kit';

/* Process, business and planning templates, built from ordinary editable elements. */

export function fishbone(style: StyleDefaults): XElement[] {
  const h = mk(style);
  const head = h.shape('rectangle', 940, 230, 220, 100, 'Late deliveries', { bg: TINT.red[1], stroke: TINT.red[0], fontSize: 20 });
  const out: XElement[] = [h.text(0, -70, 'Fishbone (Ishikawa) diagram', 32), h.text(0, -26, 'Write the problem in the head, then the possible causes on each bone.', 16, '#868e96')];
  out.push(h.line([[40, 280], [940, 280]], '#1e1e1e', 'arrow', 3), head);
  const bones: [string, string[]][] = [
    ['People', ['Not enough drivers', 'New staff untrained']],
    ['Methods', ['Manual route planning', 'No order cut-off']],
    ['Machines', ['Old vans break down', 'Scanner outages']],
    ['Materials', ['Packaging out of stock', 'Wrong labels']],
    ['Measurements', ['No delivery-time KPI', 'Late status updates']],
    ['Environment', ['Traffic at peak hours', 'Bad weather']],
  ];
  bones.forEach(([name, causes], i) => {
    const top = i < 3;
    const x = 300 + (i % 3) * 260;
    const p0: Point = [x - 150, top ? 70 : 490];
    const p1: Point = [x, 280];
    out.push(h.line([p0, p1], '#495057', 'none', 2));
    out.push(h.shape('rectangle', p0[0] - 80, top ? p0[1] - 56 : p0[1] + 8, 160, 48, name, { bg: TINT.blue[1], stroke: TINT.blue[0] }));
    causes.forEach((c, k) => {
      const t = 0.3 + k * 0.35;
      const px = p0[0] + (p1[0] - p0[0]) * t;
      const py = p0[1] + (p1[1] - p0[1]) * t;
      out.push(h.line([[px - 150, py], [px, py]], '#adb5bd', 'none', 1.5));
      out.push(h.text(px - 150, py - 22, c, 14, '#495057'));
    });
  });
  return out;
}

export function valueStream(style: StyleDefaults): XElement[] {
  const h = mk(style);
  const out: XElement[] = [h.text(0, -70, 'Value stream map', 32)];
  const supplier = h.shape('rectangle', 0, 40, 170, 90, 'Supplier\nSteel Co.', { bg: TINT.gray[1], stroke: TINT.gray[0], icon: 'lucide:factory' });
  const customer = h.shape('rectangle', 1180, 40, 170, 90, 'Customer\n460 pcs / day', { bg: TINT.gray[1], stroke: TINT.gray[0], icon: 'lucide:store' });
  const control = h.shape('rectangle', 520, 20, 280, 70, 'Production control\nweekly schedule', { bg: TINT.purple[1], stroke: TINT.purple[0], fontSize: 16 });
  out.push(supplier, customer, control);
  // information flows are dashed
  for (const [from, to, label] of [[control, supplier, '6-week forecast'], [customer, control, 'daily orders']] as const) out.push({ ...h.link(from, to, 'arrow', '#6741d9', label), strokeStyle: 'dashed' });
  const steps: [string, string, string][] = [
    ['Cutting', 'C/T 45 s\nC/O 30 min\nUptime 90%', '3 days'],
    ['Welding', 'C/T 60 s\nC/O 10 min\nUptime 85%', '2 days'],
    ['Assembly', 'C/T 62 s\nC/O 0\nUptime 100%', '4 days'],
    ['Shipping', 'C/T 30 s\nC/O 0\nUptime 100%', '1 day'],
  ];
  const boxes: XElement[] = [];
  steps.forEach(([name, data, wait], i) => {
    const x = 200 + i * 250;
    const box = h.shape('rectangle', x, 210, 170, 60, name, { bg: TINT.blue[1], stroke: TINT.blue[0] });
    const info = h.shape('rectangle', x, 270, 170, 96, data, { bg: '#ffffff', stroke: TINT.blue[0], fontSize: 14, textAlign: 'left', roundness: false });
    boxes.push(box);
    out.push(box, info);
    // inventory before the next step
    if (i < steps.length - 1) {
      out.push(h.shape('diamond', x + 185, 150, 50, 40, 'I', { bg: STICKY.yellow, stroke: '#f08c00', fontSize: 14 }), h.textAt(x + 210, 205, wait, 14, '#e8590c'));
    }
  });
  boxes.slice(1).forEach((b, i) => {
    const a = h.link(boxes[i], b, 'arrow', '#1e1e1e');
    out.push({ ...a, strokeStyle: 'dashed', strokeWidth: 3 });
  });
  out.push(...h.icon(60, 170, 48, 'lucide:truck', '#495057'), ...h.icon(1240, 170, 48, 'lucide:truck', '#495057'));
  out.push(h.line([[85, 130], [85, 170]], '#495057', 'none'), h.line([[110, 194], [200, 240]], '#1e1e1e', 'arrow', 2));
  out.push(h.line([[1120, 240], [1240, 194]], '#1e1e1e', 'arrow', 2), h.line([[1265, 170], [1265, 130]], '#1e1e1e', 'arrow', 2));
  // timeline ladder: waiting time up, processing time down
  const ladder: Point[] = [[180, 420]];
  steps.forEach((_, i) => {
    const x = 200 + i * 250;
    ladder.push([x, 420], [x, 460], [x + 170, 460]);
    if (i < steps.length - 1) ladder.push([x + 170, 420]);
    out.push(h.text(x + 60, 466, steps[i][1].split('\n')[0].replace('C/T ', ''), 14, '#2f9e44'));
    if (i < steps.length - 1) out.push(h.text(x + 180, 394, steps[i][2], 14, '#e8590c'));
  });
  out.push(h.line(ladder, '#495057', 'none', 2));
  out.push(h.shape('rectangle', 1180, 400, 170, 80, 'Lead time 10 days\nProcess 197 s', { bg: STICKY.green, stroke: TINT.green[0], fontSize: 14 }));
  return out;
}

export function sipoc(style: StyleDefaults): XElement[] {
  const h = mk(style);
  const cols: [string, string, string, string[]][] = [
    ['Suppliers', TINT.blue[0], TINT.blue[1], ['Customers', 'Payment provider', 'Warehouse team']],
    ['Inputs', TINT.teal[0], TINT.teal[1], ['Order details', 'Payment', 'Stock levels']],
    ['Process', TINT.purple[0], TINT.purple[1], ['Receive order', 'Take payment', 'Pick & pack', 'Ship']],
    ['Outputs', TINT.orange[0], TINT.orange[1], ['Shipped parcel', 'Invoice', 'Tracking email']],
    ['Customers', TINT.green[0], TINT.green[1], ['Shopper', 'Finance team', 'Support team']],
  ];
  const out: XElement[] = [h.text(0, -70, 'SIPOC diagram', 32), h.text(0, -26, 'Suppliers → Inputs → Process → Outputs → Customers', 16, '#868e96')];
  cols.forEach(([name, stroke, fill, items], i) => {
    const x = i * 250;
    out.push(h.shape('rectangle', x, 0, 230, 60, name, { bg: fill, stroke, fontSize: 20 }));
    const els = items.map((t, j) =>
      name === 'Process' ? h.shape('rectangle', x + 25, 90 + j * 110, 180, 70, t, { bg: '#ffffff', stroke }) : h.sticky(x + 25, 90 + j * 140, t, fill, 180, 110),
    );
    out.push(...els);
    if (name === 'Process') els.slice(1).forEach((b, j) => out.push(h.link(els[j], b, 'arrow', stroke)));
  });
  return out;
}

export function raci(style: StyleDefaults): XElement[] {
  const h = mk(style);
  const roles = ['Product manager', 'Designer', 'Engineer', 'QA', 'Stakeholder'];
  const tasks: [string, string][] = [
    ['Define requirements', 'ACRIC'],
    ['Design the UI', 'CRCIC'],
    ['Build the feature', 'ICRCI'],
    ['Test the release', 'IICRI'],
    ['Approve launch', 'RIICA'],
  ];
  const fill: Record<string, readonly [string, string]> = { R: TINT.blue, A: TINT.red, C: TINT.yellow, I: TINT.gray };
  const W0 = 260;
  const W = 150;
  const H = 56;
  const out: XElement[] = [h.text(0, -70, 'RACI matrix', 32)];
  out.push(h.shape('rectangle', 0, 0, W0, H, 'Task / role', { bg: '#e9ecef', stroke: '#495057', roundness: false }));
  roles.forEach((r, i) => out.push(h.shape('rectangle', W0 + i * W, 0, W, H, r, { bg: '#e9ecef', stroke: '#495057', roundness: false, fontSize: 16 })));
  tasks.forEach(([task, codes], j) => {
    const y = H + j * H;
    out.push(h.shape('rectangle', 0, y, W0, H, task, { stroke: '#495057', roundness: false, textAlign: 'left', fontSize: 16 }));
    [...codes].forEach((c, i) => out.push(h.shape('rectangle', W0 + i * W, y, W, H, c, { bg: fill[c][1], stroke: '#495057', roundness: false, fontSize: 20 })));
  });
  const legend: [string, string][] = [
    ['R', 'Responsible: does the work'],
    ['A', 'Accountable: signs it off'],
    ['C', 'Consulted: gives input'],
    ['I', 'Informed: kept up to date'],
  ];
  legend.forEach(([c, text], i) => {
    const x = (i % 2) * 460;
    const y = H * (tasks.length + 1) + 30 + Math.floor(i / 2) * 50;
    out.push(h.shape('rectangle', x, y, 40, 40, c, { bg: fill[c][1], stroke: fill[c][0], fontSize: 18 }), h.text(x + 52, y + 9, text, 16, '#495057'));
  });
  return out;
}

export function funnel(style: StyleDefaults): XElement[] {
  const h = mk(style);
  const stages: [string, string, readonly [string, string]][] = [
    ['Awareness', '10,000 visitors', TINT.blue],
    ['Interest', '3,200 sign-ups', TINT.teal],
    ['Consideration', '1,100 trials', TINT.green],
    ['Intent', '420 demos', TINT.yellow],
    ['Purchase', '180 customers', TINT.orange],
  ];
  const out: XElement[] = [h.text(0, -70, 'Sales funnel', 32)];
  stages.forEach(([name, value, [stroke, fillColor]], i) => {
    const w = 760 - i * 130;
    const x = (760 - w) / 2;
    const y = i * 84;
    out.push(h.shape('rectangle', x, y, w, 72, `${name}\n${value}`, { bg: fillColor, stroke, fontSize: 18 }));
    if (i) out.push(h.text(800, y + 26, `${Math.round((parseInt(value.replace(/\D/g, ''), 10) / parseInt(stages[i - 1][1].replace(/\D/g, ''), 10)) * 100)}% from ${stages[i - 1][0].toLowerCase()}`, 14, '#868e96'));
  });
  return out;
}

export function pyramid(style: StyleDefaults): XElement[] {
  const h = mk(style);
  const levels: [string, readonly [string, string]][] = [
    ['Vision', TINT.purple],
    ['Mission', TINT.blue],
    ['Strategy', TINT.teal],
    ['Objectives & key results', TINT.green],
    ['Projects and daily work', TINT.yellow],
  ];
  const out: XElement[] = [h.text(0, -70, 'Strategy pyramid', 32)];
  levels.forEach(([name, [stroke, fillColor]], i) => {
    const w = 180 + i * 150;
    const x = (780 - w) / 2;
    out.push(h.shape('rectangle', x, i * 80, w, 72, name, { bg: fillColor, stroke, fontSize: 18 }));
  });
  out.push(h.text(820, 20, 'Why we exist', 16, '#868e96'), h.text(820, 340, 'What we do every day', 16, '#868e96'), h.line([[800, 380], [800, 20]], '#adb5bd', 'arrow', 2));
  return out;
}

export function timeline(style: StyleDefaults): XElement[] {
  const h = mk(style);
  const items: [string, string, string][] = [
    ['Jan', 'Kick-off', 'Team formed, goals agreed'],
    ['Mar', 'Discovery', 'Interviews and prototypes'],
    ['May', 'Alpha', 'First internal release'],
    ['Jul', 'Beta', 'Open to 100 customers'],
    ['Sep', 'Launch', 'Generally available'],
    ['Nov', 'Review', 'Metrics and next steps'],
  ];
  const colors = [TINT.blue, TINT.teal, TINT.green, TINT.yellow, TINT.orange, TINT.purple];
  const out: XElement[] = [h.text(0, -220, 'Project timeline', 32), h.line([[0, 0], [1300, 0]], '#495057', 'arrow', 3)];
  items.forEach(([date, title, text], i) => {
    const x = 80 + i * 210;
    const up = i % 2 === 0;
    const [stroke, fillColor] = colors[i];
    out.push(h.shape('ellipse', x - 14, -14, 28, 28, '', { bg: stroke, stroke }));
    out.push(h.line([[x, up ? -14 : 14], [x, up ? -60 : 60]], stroke, 'none', 2));
    out.push(h.shape('rectangle', x - 90, up ? -150 : 60, 180, 90, `${title}\n${text}`, { bg: fillColor, stroke, fontSize: 15 }));
    out.push(h.textAt(x, up ? 30 : -30, date, 16, '#495057'));
  });
  return out;
}

export function venn(style: StyleDefaults): XElement[] {
  const h = mk(style);
  const out: XElement[] = [h.text(0, -70, 'Venn diagram', 32)];
  const circles: [number, number, string, readonly [string, string], [number, number]][] = [
    [0, 0, 'Desirable', TINT.blue, [90, 110]],
    [260, 0, 'Feasible', TINT.green, [470, 110]],
    [130, 220, 'Viable', TINT.orange, [280, 480]],
  ];
  circles.forEach(([x, y, , [stroke, fillColor]]) => out.push(h.shape('ellipse', x, y, 380, 380, '', { bg: fillColor, stroke, opacity: 70 })));
  circles.forEach(([, , name, [stroke], [tx, ty]]) => out.push(h.textAt(tx, ty, name, 22, stroke)));
  out.push(h.textAt(320, 300, 'Innovation', 18, '#1e1e1e'));
  out.push(h.textAt(320, 90, 'Usable product', 14, '#495057'), h.textAt(180, 330, 'Valued offer', 14, '#495057'), h.textAt(460, 330, 'Efficient business', 14, '#495057'));
  return out;
}

export function pdca(style: StyleDefaults): XElement[] {
  const h = mk(style);
  const steps: [string, string, readonly [string, string], number, number][] = [
    ['Plan', 'Find the problem and plan a change', TINT.blue, 200, 0],
    ['Do', 'Try the change on a small scale', TINT.green, 400, 200],
    ['Check', 'Measure the results', TINT.yellow, 200, 400],
    ['Act', 'Adopt, adjust or drop the change', TINT.red, 0, 200],
  ];
  const out: XElement[] = [h.text(0, -70, 'PDCA cycle', 32)];
  const nodes = steps.map(([name, text, [stroke, fillColor], x, y]) => h.shape('ellipse', x, y, 200, 160, `${name}\n${text}`, { bg: fillColor, stroke, fontSize: 15 }));
  out.push(...nodes);
  nodes.forEach((n, i) => out.push(h.link(n, nodes[(i + 1) % nodes.length], 'arrow', '#495057')));
  out.push(h.textAt(300, 280, 'Continuous\nimprovement', 16, '#868e96'));
  return out;
}

export function stakeholderMap(style: StyleDefaults): XElement[] {
  const h = mk(style);
  const q: [string, string, string, string[]][] = [
    ['Keep satisfied', 'High power, low interest', '#fff9db', ['Legal', 'Board']],
    ['Manage closely', 'High power, high interest', '#fff5f5', ['CEO', 'Head of sales']],
    ['Monitor', 'Low power, low interest', '#f8f9fa', ['Suppliers']],
    ['Keep informed', 'Low power, high interest', '#e7f5ff', ['Customers', 'Support team']],
  ];
  const out: XElement[] = [h.text(0, -110, 'Stakeholder map', 32), h.text(300, -50, 'Interest →', 18, '#868e96'), h.text(-150, 290, 'Power ↑', 18, '#868e96')];
  q.forEach(([name, hint, bg, people], i) => {
    const x = (i % 2) * 400;
    const y = Math.floor(i / 2) * 320;
    out.push(h.frame(x, y, 380, 300, name, bg), h.text(x + 20, y + 20, hint, 15, '#868e96'));
    people.forEach((p, k) => out.push(h.sticky(x + 20 + k * 170, y + 70, p, STICKY.yellow, 150, 100)));
  });
  return out;
}

/* ---------- code templates ---------- */

export const BPMN = `swimlane
// BPMN-style process: start and end events, tasks, gateways and lanes
title Online order process
direction right

lane Customer [color: blue] {
  Order placed [shape: circle, color: green]
  Order delivered [shape: circle, color: red]
}
lane Sales [color: green] {
  Check payment
  Paid? [shape: diamond]
  Cancel order
  Order cancelled [shape: circle, color: red]
}
lane Warehouse [color: orange] {
  Pick items
  Pack and ship
}

Order placed > Check payment > Paid?
Paid? > Pick items: yes
Paid? > Cancel order: no
Cancel order > Order cancelled
Pick items > Pack and ship > Order delivered
`;

export const DECISION_TREE = `// Decision tree
title Should we build it?
direction right

Feature idea [shape: oval, color: blue]
Customers asking? [shape: diamond]
Fits our strategy? [shape: diamond]
Doable in a quarter? [shape: diamond]
Build it [color: green]
Partner or buy [color: orange]
Research demand [color: yellow]
Park it [color: gray]

Feature idea > Customers asking?
Customers asking? > Fits our strategy?: yes
Customers asking? > Research demand: no
Fits our strategy? > Doable in a quarter?: yes
Fits our strategy? > Park it: no
Doable in a quarter? > Build it: yes
Doable in a quarter? > Partner or buy: no
`;

export const USER_FLOW = `// User flow: screens and decisions in an app
title Checkout user flow
direction right

Product page [icon: smartphone]
Cart [icon: shopping-cart]
Signed in? [shape: diamond]
Sign in [icon: log-in]
Shipping details [icon: truck]
Payment [icon: credit-card]
Payment OK? [shape: diamond]
Order confirmed [icon: circle-check, color: green]
Payment error [icon: circle-alert, color: red]

Product page > Cart: add to cart
Cart > Signed in?: checkout
Signed in? > Shipping details: yes
Signed in? > Sign in: no
Sign in > Shipping details
Shipping details > Payment > Payment OK?
Payment OK? > Order confirmed: yes
Payment OK? > Payment error: no
Payment error --> Payment: retry
`;

export const NETWORK = `// Network diagram
title Office network
direction down

Internet [icon: globe]
group Edge [color: gray] {
  Firewall [icon: shield]
  Router [icon: router]
}
group DMZ [color: orange] {
  Web server [icon: server]
  VPN gateway [icon: lock]
}
group Office LAN [color: blue] {
  Core switch [icon: network]
  Wi-Fi access point [icon: wifi]
  Workstations [icon: monitor]
  Printer [icon: printer]
  Laptops [icon: laptop]
  Phones [icon: smartphone]
}
group Server room [color: purple] {
  File server [icon: server]
  Backup NAS [icon: hard-drive, shape: cylinder]
}

Internet <> Firewall
Firewall > Router
Firewall > Web server, VPN gateway
Router > Core switch
Core switch > Wi-Fi access point, Workstations, Printer, File server
File server -- Backup NAS: nightly backup
Wi-Fi access point -- Laptops, Phones
`;
