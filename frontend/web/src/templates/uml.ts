import type { Arrowhead, Point, StyleDefaults, XElement } from '../types';
import { TINT, grouped, mk, type Kit } from './kit';

/*
 * UML diagrams beyond class, sequence and state: the rest of the fourteen diagram types of UML 2.
 * Activity, use case and component diagrams are drawn by the diagram language; the others need
 * notation it doesn't have (3D nodes, tabbed packages, underlined objects, timing tracks…), so they
 * are built here from ordinary editable elements.
 */

export const ACTIVITY = `flowchart
// Activity diagram: a bar splits the work into parallel paths and joins them again
direction down

Start [shape: start]
Receive order
In stock? [shape: diamond, color: orange]
Fork [shape: bar]
Pack items [color: blue]
Charge card [color: blue]
Join [shape: bar]
Ship order
Cancel order [color: red]
End [shape: end]

Start > Receive order > In stock?
In stock? > Fork: yes
In stock? > Cancel order: no
Fork > Pack items, Charge card
Pack items > Join
Charge card > Join
Join > Ship order > End
Cancel order > End
`;

export const USE_CASE = `// Use case diagram: actors outside the system, use cases (ovals) inside it
direction right

Customer [icon: user]
group Online shop [color: gray] {
  Browse products [shape: oval]
  Place order [shape: oval]
  Pay [shape: oval]
  Track delivery [shape: oval]
}
Payment provider [icon: credit-card]

Customer - Browse products
Customer - Place order
Customer - Track delivery
Place order --> Pay: «include»
Pay - Payment provider
`;

export const COMPONENT = `// Component diagram: parts of the software and what each depends on
direction right

group Web shop [color: blue] {
  Storefront UI [icon: layout-dashboard]
  Cart [icon: shopping-cart]
}
group Back end [color: green] {
  Orders API [icon: server]
  Catalogue [icon: book-open]
  Payments [icon: credit-card]
}

Storefront UI --> Catalogue: ICatalogue
Storefront UI --> Orders API: IOrders
Cart --> Orders API
Orders API --> Payments: IPayment
`;

/* ---------- helpers ---------- */

type Tint = readonly [string, string];
const INK = '#1e1e1e';
const MUTED = '#868e96';

const title = (h: Kit, text: string, sub: string) => [h.text(0, -80, text, 32), h.text(0, -36, sub, 16, MUTED)];

/** A connector between two shapes, with UML arrowheads and line style. */
function rel(h: Kit, a: XElement, b: XElement, o: { start?: Arrowhead; end?: Arrowhead; dashed?: boolean; text?: string; stroke?: string; routing?: XElement['routing'] } = {}): XElement {
  const el = h.link(a, b, 'none', o.stroke ?? '#495057', o.text ?? '', o.routing ?? 'straight');
  return { ...el, startArrowhead: o.start ?? 'none', endArrowhead: o.end ?? 'none', strokeStyle: o.dashed ? 'dashed' : 'solid' };
}

/** A box with a name compartment and optional compartments under it (class, object, stereotype). */
function umlBox(h: Kit, x: number, y: number, w: number, name: string, rows: string[][], o: { color?: Tint; underline?: boolean; stereotype?: string } = {}): XElement[] {
  const [stroke, bg] = o.color ?? TINT.blue;
  const head = o.stereotype ? 54 : 38;
  const heights = rows.map((r) => Math.max(30, r.length * 22 + 12));
  const total = head + heights.reduce((s, v) => s + v, 0);
  const label = o.stereotype ? `${o.stereotype}\n${name}` : name;
  // the outline comes first, so connectors attach to the whole box
  const out: XElement[] = [h.shape('rectangle', x, y, w, total, '', { bg: '#ffffff', stroke, roundness: false })];
  const header = h.shape('rectangle', x, y, w, head, label, { bg, stroke, roundness: false, fontSize: 16 });
  out.push(o.underline ? { ...header, underline: true } : header);
  let top = y + head;
  rows.forEach((r, i) => {
    if (i > 0) out.push(h.line([[x, top], [x + w, top]], stroke, 'none', 1.5));
    if (r.length) out.push(h.text(x + 10, top + 6, r.join('\n'), 14, INK));
    top += heights[i];
  });
  return grouped(out);
}

/** A deployment node: a box drawn in three dimensions. The front face is first, for connectors. */
export function node3d(h: Kit, x: number, y: number, w: number, ht: number, label: string, color: Tint = TINT.gray): XElement[] {
  const d = 16;
  const [stroke, bg] = color;
  const front = h.shape('rectangle', x, y + d, w, ht - d, label, { bg, stroke, roundness: false, fontSize: 15, verticalAlign: 'top' });
  const top = h.line([[x, y + d], [x + d, y], [x + w + d, y], [x + w, y + d]], stroke, 'none', 2);
  const side = h.line([[x + w, y + d], [x + w + d, y], [x + w + d, y + ht - d], [x + w, y + ht]], stroke, 'none', 2);
  return grouped([front, top, side]);
}

/** A package: a folder with its name on the tab. The body is first, for connectors. */
export function pkg(h: Kit, x: number, y: number, w: number, ht: number, name: string, color: Tint = TINT.yellow, stereotype = ''): XElement[] {
  const [stroke, bg] = color;
  const tabW = Math.max(110, name.length * 10 + 30);
  const body = h.shape('rectangle', x, y + 30, w, ht - 30, '', { bg, stroke, roundness: false });
  const tab = h.shape('rectangle', x, y, tabW, 30, stereotype ? `${stereotype} ${name}` : name, { bg, stroke, roundness: false, fontSize: 15 });
  return [body, tab];
}

/** An artifact: a document with the «artifact» keyword. */
export const artifact = (h: Kit, x: number, y: number, name: string, color: Tint = TINT.orange): XElement[] => [
  h.shape('rectangle', x, y, 190, 56, `«artifact»\n${name}`, { bg: color[1], stroke: color[0], roundness: false, fontSize: 14 }),
  ...h.icon(x + 166, y + 6, 18, 'lucide:file-text', color[0]),
];

/** An interaction frame: a box with its kind and name in the corner tab (sd, ref, alt…). */
function frameBox(h: Kit, x: number, y: number, w: number, ht: number, tag: string, body = '', color: Tint = TINT.blue): XElement[] {
  const box = h.shape('rectangle', x, y, w, ht, body, { bg: '#ffffff', stroke: color[0], roundness: false, fontSize: 16 });
  const tw = tag.length * 9 + 24;
  const corner = h.line([[x, y + 26], [x + tw - 8, y + 26], [x + tw, y + 18], [x + tw, y]], color[0], 'none', 1.5);
  return [box, corner, h.text(x + 8, y + 4, tag, 14, color[0])];
}

/* ---------- deployment ---------- */

export function deployment(style: StyleDefaults): XElement[] {
  const h = mk(style);
  const out: XElement[] = [...title(h, 'UML deployment diagram', 'Where the software runs: devices and servers (nodes), what is deployed on them, and how they talk.')];
  const phone = node3d(h, 0, 120, 200, 140, '«device»\nCustomer phone', TINT.teal);
  const web = node3d(h, 300, 40, 300, 300, '«node»\nWeb server', TINT.gray);
  const runtime = h.shape('rectangle', 320, 130, 250, 180, '«executionEnvironment»\nNode.js', { bg: '#ffffff', stroke: TINT.blue[0], roundness: false, fontSize: 14, verticalAlign: 'top' });
  const webApp = artifact(h, 350, 210, 'storefront.js');
  const app = node3d(h, 720, 40, 300, 220, '«node»\nApplication server', TINT.gray);
  const svc = artifact(h, 760, 130, 'orders-service.jar');
  const svc2 = artifact(h, 760, 196, 'billing-service.jar');
  const db = node3d(h, 720, 360, 300, 190, '«node»\nDatabase server', TINT.gray);
  const pg = h.shape('cylinder', 800, 430, 140, 100, 'Postgres', { bg: TINT.green[1], stroke: TINT.green[0], fontSize: 15 });
  out.push(...phone, ...web, runtime, ...webApp, ...app, ...svc, ...svc2, ...db, pg);
  // communication paths join the nodes (their front faces)
  out.push(rel(h, phone[0], web[0], { text: 'HTTPS' }), rel(h, web[0], app[0], { text: 'REST / TLS' }), rel(h, app[0], db[0], { text: 'TCP 5432' }));
  out.push(h.sticky(0, 380, 'Each 3D box is a node (hardware or a runtime). Lines between nodes are communication paths; artifacts are the files deployed on them.', '#fff3bf', 260, 150));
  return out;
}

/* ---------- object ---------- */

export function objectDiagram(style: StyleDefaults): XElement[] {
  const h = mk(style);
  const out: XElement[] = [...title(h, 'UML object diagram', 'A snapshot of the objects at one moment: each is an instance of a class, with its values.')];
  const alice = umlBox(h, 0, 60, 220, 'alice : Customer', [['name = "Alice"', 'tier = GOLD']], { color: TINT.teal, underline: true });
  const order = umlBox(h, 340, 60, 240, 'order42 : Order', [['id = 42', 'status = PAID', 'total = 74.00']], { underline: true });
  const l1 = umlBox(h, 220, 300, 220, 'line1 : OrderLine', [['qty = 2', 'price = 12.00']], { color: TINT.purple, underline: true });
  const l2 = umlBox(h, 500, 300, 220, 'line2 : OrderLine', [['qty = 1', 'price = 50.00']], { color: TINT.purple, underline: true });
  const book = umlBox(h, 220, 500, 220, 'book : Product', [['sku = "B-17"']], { color: TINT.orange, underline: true });
  const lamp = umlBox(h, 500, 500, 220, 'lamp : Product', [['sku = "L-03"']], { color: TINT.orange, underline: true });
  out.push(...alice, ...order, ...l1, ...l2, ...book, ...lamp);
  out.push(rel(h, alice[0], order[0], { text: 'placed' }), rel(h, order[0], l1[0]), rel(h, order[0], l2[0]), rel(h, l1[0], book[0]), rel(h, l2[0], lamp[0]));
  out.push(h.sticky(800, 60, 'Names are underlined: object : Class. Lines are links, instances of the class diagram’s associations.', '#fff3bf', 240, 140));
  return out;
}

/* ---------- package ---------- */

export function packageDiagram(style: StyleDefaults): XElement[] {
  const h = mk(style);
  const out: XElement[] = [...title(h, 'UML package diagram', 'How the code is organised into packages, and which package depends on which.')];
  const web = pkg(h, 0, 40, 320, 230, 'web', TINT.blue);
  const ui = pkg(h, 20, 110, 130, 130, 'ui', TINT.blue);
  const api = pkg(h, 170, 110, 130, 130, 'api', TINT.blue);
  const domain = pkg(h, 440, 40, 320, 230, 'domain', TINT.yellow);
  const orders = pkg(h, 460, 110, 130, 130, 'orders', TINT.yellow);
  const billing = pkg(h, 610, 110, 130, 130, 'billing', TINT.yellow);
  const infra = pkg(h, 220, 380, 320, 200, 'infrastructure', TINT.gray);
  const db = pkg(h, 240, 450, 130, 110, 'persistence', TINT.gray);
  const mq = pkg(h, 390, 450, 130, 110, 'messaging', TINT.gray);
  const shared = pkg(h, 880, 40, 200, 140, 'shared', TINT.green);
  out.push(...web, ...ui, ...api, ...domain, ...orders, ...billing, ...infra, ...db, ...mq, ...shared);
  out.push(rel(h, api[0], orders[0], { end: 'arrow', dashed: true, text: '«import»' }));
  out.push(rel(h, orders[0], db[0], { end: 'arrow', dashed: true, text: '«access»' }));
  out.push(rel(h, billing[0], mq[0], { end: 'arrow', dashed: true, text: '«use»' }));
  out.push(rel(h, domain[0], shared[0], { end: 'arrow', dashed: true, text: '«import»' }));
  out.push(rel(h, ui[0], api[0], { end: 'arrow', dashed: true }));
  return out;
}

/* ---------- timing ---------- */

export function timing(style: StyleDefaults): XElement[] {
  const h = mk(style);
  const out: XElement[] = [...title(h, 'UML timing diagram', 'How states change over time: each track is one object, read left to right along the time axis.')];
  const X0 = 220;
  const UNIT = 12; // px per second
  const W = 60 * UNIT;
  out.push(...frameBox(h, 0, 0, X0 + W + 40, 560, 'sd Crossing', '', TINT.gray));
  const tracks: { name: string; states: string[]; steps: [number, number][]; y: number; color: Tint }[] = [
    // [time in s, state index]
    { name: 'Traffic light', states: ['Green', 'Yellow', 'Red'], steps: [[0, 0], [25, 1], [30, 2], [55, 0], [60, 0]], y: 50, color: TINT.green },
    { name: 'Pedestrian signal', states: ["Don't walk", 'Walk'], steps: [[0, 0], [32, 1], [52, 0], [60, 0]], y: 250, color: TINT.blue },
  ];
  const levelY = (tr: (typeof tracks)[number], i: number) => tr.y + 30 + i * (150 / Math.max(1, tr.states.length - 1));
  for (const tr of tracks) {
    out.push(h.shape('rectangle', 10, tr.y, 120, 170, tr.name, { bg: tr.color[1], stroke: tr.color[0], roundness: false, fontSize: 15 }));
    tr.states.forEach((s, i) => out.push(h.text(140, levelY(tr, i) - 10, s, 13, '#495057')));
    out.push(h.line([[X0 - 10, tr.y + 185], [X0 + W + 20, tr.y + 185]], '#dee2e6', 'none', 1));
    const pts: Point[] = [];
    tr.steps.forEach(([sec, s], i) => {
      const x = X0 + sec * UNIT;
      if (i > 0) pts.push([x, pts[pts.length - 1][1]]);
      pts.push([x, levelY(tr, s)]);
    });
    out.push(h.line(pts, tr.color[0], 'none', 3));
  }
  // the light turning red tells the signal it can show Walk
  const red = X0 + 30 * UNIT;
  out.push(h.line([[red, levelY(tracks[0], 2)], [X0 + 32 * UNIT, levelY(tracks[1], 1)]], '#495057', 'arrow', 1.5, 'dashed'));
  out.push(h.text(red + 30, 200, 'red()', 14, '#495057'));
  // a duration constraint on the walk phase
  out.push(h.line([[X0 + 32 * UNIT, 455], [X0 + 32 * UNIT, 475]], '#e8590c', 'none', 1.5), h.line([[X0 + 52 * UNIT, 455], [X0 + 52 * UNIT, 475]], '#e8590c', 'none', 1.5));
  out.push(h.line([[X0 + 32 * UNIT, 465], [X0 + 52 * UNIT, 465]], '#e8590c', 'none', 1.5), h.textAt(X0 + 42 * UNIT, 482, '{ 20 s }', 14, '#e8590c'));
  // time axis
  out.push(h.line([[X0, 510], [X0 + W + 10, 510]], INK, 'arrow', 1.5));
  for (let s = 0; s <= 60; s += 10) out.push(h.line([[X0 + s * UNIT, 504], [X0 + s * UNIT, 516]], INK, 'none', 1.5), h.textAt(X0 + s * UNIT, 532, `${s} s`, 13, '#495057'));
  return out;
}

/* ---------- communication ---------- */

export function communication(style: StyleDefaults): XElement[] {
  const h = mk(style);
  const out: XElement[] = [...title(h, 'UML communication diagram', 'The same messages as a sequence diagram, drawn on the links between objects. Numbers give the order.')];
  const obj = (x: number, y: number, name: string, color: Tint = TINT.blue) => ({ ...h.shape('rectangle', x, y, 170, 60, name, { bg: color[1], stroke: color[0], roundness: false, fontSize: 16 }), underline: true });
  const customer = obj(0, 200, ':Customer', TINT.teal);
  const checkout = obj(330, 200, ':Checkout');
  const cart = obj(330, 0, ':Cart');
  const stock = obj(680, 60, ':Inventory', TINT.purple);
  const pay = obj(680, 340, ':Payments', TINT.orange);
  out.push(customer, checkout, cart, stock, pay);
  const links: [XElement, XElement, string][] = [
    [customer, checkout, '1: checkout()'],
    [checkout, cart, '1.1: items()'],
    [checkout, stock, '1.2: reserve(items)'],
    [checkout, pay, '1.3: charge(total)'],
  ];
  for (const [a, b, msg] of links) {
    out.push(rel(h, a, b));
    // the message's arrow runs beside the link, pointing at the receiver
    const ca: Point = [a.x + a.width / 2, a.y + a.height / 2];
    const cb: Point = [b.x + b.width / 2, b.y + b.height / 2];
    const len = Math.hypot(cb[0] - ca[0], cb[1] - ca[1]);
    const [ux, uy] = [(cb[0] - ca[0]) / len, (cb[1] - ca[1]) / len];
    const [nx, ny] = [-uy * 22, ux * 22];
    const mid: Point = [(ca[0] + cb[0]) / 2 + nx, (ca[1] + cb[1]) / 2 + ny];
    out.push(h.line([[mid[0] - ux * 40, mid[1] - uy * 40], [mid[0] + ux * 40, mid[1] + uy * 40]], '#495057', 'arrow', 1.5));
    out.push(h.text(mid[0] + nx * 0.9 - 50, mid[1] + ny * 0.9 - 10, msg, 14, '#1971c2'));
  }
  out.push(h.sticky(0, 380, 'Boxes are objects, lines are links. Each numbered message travels along a link; 1.1 is sent while handling 1.', '#fff3bf', 260, 140));
  return out;
}

/* ---------- interaction overview ---------- */

export function interactionOverview(style: StyleDefaults): XElement[] {
  const h = mk(style);
  const out: XElement[] = [...title(h, 'UML interaction overview diagram', 'An activity flow whose steps are interactions: each frame is a sequence diagram, inline or by reference.')];
  const start = h.shape('ellipse', 185, 0, 30, 30, '', { bg: INK, stroke: INK });
  const login = frameBox(h, 80, 70, 240, 80, 'ref', 'Log in', TINT.blue);
  const ok = h.shape('diamond', 130, 200, 140, 90, 'Signed in?', { bg: TINT.yellow[1], stroke: TINT.yellow[0], fontSize: 15 });
  const reset = frameBox(h, 440, 200, 240, 80, 'ref', 'Reset password', TINT.red);
  const browse = frameBox(h, 40, 340, 320, 200, 'sd Browse', '', TINT.teal);
  const shopper = h.shape('rectangle', 70, 380, 110, 40, ':Shopper', { bg: TINT.teal[1], stroke: TINT.teal[0], roundness: false, fontSize: 14 });
  const catalogue = h.shape('rectangle', 220, 380, 110, 40, ':Catalogue', { bg: TINT.teal[1], stroke: TINT.teal[0], roundness: false, fontSize: 14 });
  const lifelines = [h.line([[125, 420], [125, 525]], '#495057', 'none', 1.5, 'dashed'), h.line([[275, 420], [275, 525]], '#495057', 'none', 1.5, 'dashed')];
  const msgs = [{ ...h.line([[125, 455], [275, 455]], INK, 'arrow', 1.5), text: 'search(q)', fontSize: 13 }, { ...h.line([[275, 495], [125, 495]], INK, 'arrow', 1.5, 'dashed'), text: 'results', fontSize: 13 }];
  const checkout = frameBox(h, 80, 600, 240, 80, 'ref', 'Check out', TINT.blue);
  const end = h.shape('ellipse', 182, 730, 36, 36, '', { stroke: INK, strokeWidth: 4 });
  const endDot = h.shape('ellipse', 191, 739, 18, 18, '', { bg: INK, stroke: INK });
  out.push(start, ...login, ok, ...reset, ...browse, shopper, catalogue, ...lifelines, ...msgs, ...checkout, end, endDot);
  const flow = (a: XElement, b: XElement, text = '') => rel(h, a, b, { end: 'arrow', text, stroke: INK, routing: 'elbow' });
  out.push(flow(start, login[0]), flow(login[0], ok), flow(ok, browse[0], 'yes'), flow(ok, reset[0], 'no'), flow(reset[0], login[0]), flow(browse[0], checkout[0]), flow(checkout[0], end));
  return out;
}

/* ---------- composite structure ---------- */

export function compositeStructure(style: StyleDefaults): XElement[] {
  const h = mk(style);
  const out: XElement[] = [...title(h, 'UML composite structure diagram', 'The inside of one class: its parts, how they are connected, and the ports it talks through.')];
  const [stroke, bg] = TINT.blue;
  const car = h.shape('rectangle', 0, 0, 760, 420, '', { bg, stroke, roundness: false });
  const name = h.text(330, 12, 'Car', 22);
  const part = (x: number, y: number, label: string, color: Tint = TINT.gray) => h.shape('rectangle', x, y, 180, 70, label, { bg: '#ffffff', stroke: color[0], roundness: false, fontSize: 15 });
  const engine = part(290, 80, 'e : Engine', TINT.orange);
  const gearbox = part(290, 200, 'g : Gearbox', TINT.purple);
  const front = part(60, 320, 'front : Wheel [2]');
  const rear = part(520, 320, 'rear : Wheel [2]');
  const ctrl = part(60, 80, 'ecu : Controller', TINT.teal);
  // ports sit on the border: small squares
  const port = (x: number, y: number) => h.shape('rectangle', x, y, 20, 20, '', { bg: '#ffffff', stroke, roundness: false });
  const diag = port(-10, 105);
  const fuel = port(750, 105);
  out.push(car, name, engine, gearbox, front, rear, ctrl, diag, fuel, h.text(-90, 75, 'diagnostics', 13, stroke), h.text(780, 75, 'fuel', 13, stroke));
  out.push(rel(h, engine, gearbox, { text: 'shaft' }), rel(h, gearbox, front, { text: 'axle' }), rel(h, gearbox, rear, { text: 'axle' }), rel(h, ctrl, engine, { text: 'CAN' }));
  // delegation from a port to the part that handles it
  out.push(rel(h, diag, ctrl, { end: 'arrow', text: '«delegate»' }), rel(h, fuel, engine, { end: 'arrow', text: '«delegate»' }));
  return out;
}

/* ---------- profile ---------- */

export function profile(style: StyleDefaults): XElement[] {
  const h = mk(style);
  const out: XElement[] = [...title(h, 'UML profile diagram', 'Extends UML for one domain: stereotypes add new kinds of element, with their own properties.')];
  const p = pkg(h, 0, 0, 760, 400, 'Cloud', TINT.purple, '«profile»');
  const cls = umlBox(h, 60, 70, 220, 'Class', [], { color: TINT.gray, stereotype: '«metaclass»' });
  const comp = umlBox(h, 460, 70, 220, 'Component', [], { color: TINT.gray, stereotype: '«metaclass»' });
  const micro = umlBox(h, 40, 230, 260, 'Microservice', [['version : String', 'team : String']], { color: TINT.purple, stereotype: '«stereotype»' });
  const queue = umlBox(h, 440, 230, 260, 'Queue', [['fifo : Boolean = true']], { color: TINT.purple, stereotype: '«stereotype»' });
  out.push(...p, ...cls, ...comp, ...micro, ...queue);
  // an extension: solid line, filled triangle at the metaclass
  out.push(rel(h, micro[0], cls[0], { end: 'triangle', stroke: INK }), rel(h, queue[0], comp[0], { end: 'triangle', stroke: INK }));
  // the profile applied to a model
  const applied = umlBox(h, 880, 220, 260, 'Orders', [['place(order)']], { color: TINT.blue, stereotype: '«Microservice»' });
  const note = h.sticky(880, 40, '{ version = "2.1",\n  team = "Checkout" }', '#fff3bf', 220, 100);
  out.push(...applied, note, rel(h, note, applied[0], { dashed: true }));
  out.push(h.text(800, 430, 'Applying the profile: Orders is a «Microservice», with values for its tags.', 14, MUTED));
  return out;
}
