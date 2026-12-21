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

export const DEPLOYMENT = `// UML deployment diagram: nodes, execution environments and artifacts
title UML deployment diagram
subtitle Where the software runs: devices and servers (nodes), what is deployed on them, and how they talk.
direction right

group «device» Customer phone [color: teal] {
  Mobile browser [color: teal]
}
group «node» Web server [color: gray] {
  group «executionEnvironment» Node.js [color: blue] {
    storefront.js [color: orange, icon: file-code, label: "«artifact»\\nstorefront.js"]
  }
}
group «node» Application server [color: gray] {
  orders-service.jar [color: orange, icon: file-code, label: "«artifact»\\norders-service.jar"]
  billing-service.jar [color: orange, icon: file-code, label: "«artifact»\\nbilling-service.jar"]
}
group «node» Database server [color: gray] {
  Postgres [shape: cylinder, color: green]
}
Note [shape: sticky, label: "Each box is a node (hardware or a runtime). Lines between nodes are communication paths; artifacts are the files deployed on them."]

Mobile browser - storefront.js: HTTPS
storefront.js - orders-service.jar, billing-service.jar: REST / TLS
orders-service.jar, billing-service.jar - Postgres: TCP 5432
`;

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

export const PACKAGE = `// UML package diagram
title UML package diagram
subtitle How the code is organised into packages, and which package depends on which.
direction right

group web [color: blue] {
  ui [color: blue, icon: folder]
  api [color: blue, icon: folder]
}
group domain [color: yellow] {
  orders [color: yellow, icon: folder]
  billing [color: yellow, icon: folder]
}
group infrastructure [color: gray] {
  persistence [color: gray, icon: folder]
  messaging [color: gray, icon: folder]
}
shared [color: green, icon: folder]

ui --> api
api --> orders: «import»
orders --> persistence: «access»
billing --> messaging: «use»
orders, billing --> shared: «import»
`;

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

export const COMMUNICATION = `// UML communication diagram
title UML communication diagram
subtitle The same messages as a sequence diagram, drawn on the links between objects. Numbers give the order.
direction right

":Customer" [color: teal]
":Checkout" [color: blue]
":Cart" [color: blue]
":Inventory" [color: purple]
":Payments" [color: orange]
Note [shape: sticky, label: "Boxes are objects, lines are links. Each numbered message travels along a link; 1.1 is sent while handling 1."]

":Customer" > ":Checkout": 1: checkout()
":Checkout" > ":Cart": 1.1: items()
":Checkout" > ":Inventory": 1.2: reserve(items)
":Checkout" > ":Payments": 1.3: charge(total)
`;

/* ---------- interaction overview ---------- */

export const INTERACTION_OVERVIEW = `// UML interaction overview diagram
title UML interaction overview diagram
subtitle An activity flow whose steps are interactions: each frame is a sequence diagram, inline or by reference.
direction down

Start [shape: start]
Log in [color: blue, label: "ref\\nLog in"]
Signed in? [shape: diamond, color: yellow]
Reset password [color: red, label: "ref\\nReset password"]
group sd Browse [color: teal] {
  ":Shopper" [color: teal]
  ":Catalogue" [color: teal]
}
Check out [color: blue, label: "ref\\nCheck out"]
End [shape: end]

Start > Log in > Signed in?
Signed in? > ":Shopper": yes
Signed in? > Reset password: no
Log in <-- Reset password
":Shopper" > ":Catalogue": search(q)
":Catalogue" --> Check out: results
Check out > End
`;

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
