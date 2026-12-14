import type { StyleDefaults, XElement } from '../types';
import { STICKY, TINT, mk, type Kit } from './kit';
import { INK, MUTED, block, dashed, flow, title } from './ml';

/*
 * Software architecture and data diagrams: the C4 model (context, container, component), Kubernetes,
 * zero trust, a STRIDE threat model, a data flow diagram, a star schema, a Chen ER diagram and a data
 * pipeline. They are built from ordinary editable elements so each notation looks as its readers expect.
 */

type Tint = readonly [string, string];

/* ---------- C4 building blocks ---------- */

export const C4 = {
  person: TINT.blue,
  system: TINT.blue,
  container: TINT.teal,
  component: TINT.purple,
  external: TINT.gray,
} as const;

/** A C4 element: name, its kind in brackets, then a short description. */
export const c4Box = (h: Kit, x: number, y: number, w: number, ht: number, name: string, kind: string, desc: string, tint: Tint, type: XElement['type'] = 'rectangle') =>
  h.shape(type, x, y, w, ht, `${name}\n[${kind}]\n${desc}`, { bg: tint[1], stroke: tint[0], fontSize: 14, roundness: true });

/** A C4 person: a head above a rounded body that holds the text. */
export function c4Person(h: Kit, x: number, y: number, name: string, desc: string, tint: Tint = C4.person): { els: XElement[]; body: XElement } {
  const head = h.shape('ellipse', x + 60, y, 60, 60, '', { bg: tint[1], stroke: tint[0] });
  const body = h.shape('rectangle', x, y + 50, 180, 100, `${name}\n[Person]\n${desc}`, { bg: tint[1], stroke: tint[0], fontSize: 14, roundness: true });
  return { els: [body, head], body };
}

/** A C4 boundary: a dashed box named at its bottom left, as C4 draws it. */
export const c4Boundary = (h: Kit, x: number, y: number, w: number, ht: number, name: string, kind: string) => [
  h.shape('rectangle', x, y, w, ht, '', { stroke: MUTED, strokeStyle: 'dashed', roundness: false }),
  h.text(x + 12, y + ht - 46, `${name}\n[${kind}]`, 14, '#495057'),
];

/** A C4 relationship: a dashed arrow labelled with what it does and how. */
const rel = (h: Kit, a: XElement, b: XElement, text: string) => dashed(h.link(a, b, 'arrow', '#495057', text));

/* ---------- C4: system context ---------- */

export function c4Context(style: StyleDefaults): XElement[] {
  const h = mk(style);
  const out: XElement[] = [...title(h, 'C4 system context: online bookshop', 'The system as one box, the people who use it, and the other systems it depends on.')];
  const customer = c4Person(h, 60, 0, 'Customer', 'Browses and buys books');
  const staff = c4Person(h, 760, 0, 'Shop staff', 'Manages stock and orders');
  const shop = c4Box(h, 360, 240, 280, 120, 'Online bookshop', 'Software System', 'Lets customers find, order\nand track books', C4.system);
  const pay = c4Box(h, 0, 470, 260, 110, 'Payment provider', 'External System', 'Takes card payments', C4.external);
  const mail = c4Box(h, 370, 470, 260, 110, 'Email service', 'External System', 'Sends order emails', C4.external);
  const ware = c4Box(h, 740, 470, 260, 110, 'Warehouse system', 'External System', 'Picks and ships orders', C4.external);
  out.push(...customer.els, ...staff.els, shop, pay, mail, ware);
  out.push(rel(h, customer.body, shop, 'Orders books\n[HTTPS]'), rel(h, staff.body, shop, 'Manages stock\n[HTTPS]'), rel(h, shop, pay, 'Charges cards\n[API]'));
  out.push(rel(h, shop, mail, 'Sends emails\n[SMTP]'), rel(h, shop, ware, 'Sends orders\n[API]'), rel(h, mail, customer.body, ''));
  out.push(h.sticky(1060, 220, 'Level 1 of 4. Zoom in: containers, then components, then code.', STICKY.yellow, 220, 120));
  return out;
}

/* ---------- C4: containers ---------- */

export function c4Container(style: StyleDefaults): XElement[] {
  const h = mk(style);
  const out: XElement[] = [...title(h, 'C4 containers: online bookshop', 'The applications and data stores inside the system, what each is built with, and how they talk.')];
  const customer = c4Person(h, 390, 0, 'Customer', 'Browses and buys books');
  out.push(...c4Boundary(h, 0, 190, 960, 470, 'Online bookshop', 'Software System'));
  const web = c4Box(h, 60, 230, 240, 110, 'Web app', 'Container: single-page app', 'Catalogue, basket, checkout', C4.container);
  const mobile = c4Box(h, 660, 230, 240, 110, 'Mobile app', 'Container: iOS and Android', 'Same features on phones', C4.container);
  const api = c4Box(h, 360, 370, 240, 110, 'API', 'Container: web service', 'Business logic as JSON', C4.container);
  const db = c4Box(h, 60, 500, 240, 120, 'Database', 'Container: relational DB', 'Books, customers, orders', C4.container, 'cylinder');
  const search = c4Box(h, 360, 510, 240, 110, 'Search index', 'Container: search engine', 'Full-text book search', C4.container, 'cylinder');
  const worker = c4Box(h, 660, 500, 240, 110, 'Order worker', 'Container: background job', 'Payments, emails, shipping', C4.container);
  const pay = c4Box(h, 1040, 440, 230, 100, 'Payment provider', 'External System', 'Takes card payments', C4.external);
  out.push(...customer.els, web, mobile, api, db, search, worker, pay);
  out.push(rel(h, customer.body, web, 'Uses [HTTPS]'), rel(h, customer.body, mobile, 'Uses'), rel(h, web, api, 'Calls\n[JSON/HTTPS]'), rel(h, mobile, api, 'Calls\n[JSON/HTTPS]'));
  out.push(rel(h, api, db, 'Reads and writes\n[SQL]'), rel(h, api, search, 'Queries'), rel(h, api, worker, 'Queues jobs'), rel(h, worker, pay, 'Charges cards\n[API]'));
  return out;
}

/* ---------- C4: components ---------- */

export function c4Component(style: StyleDefaults): XElement[] {
  const h = mk(style);
  const out: XElement[] = [...title(h, 'C4 components: the bookshop API', 'The main parts inside one container, what each is responsible for, and what it uses.')];
  const web = c4Box(h, 360, 0, 240, 100, 'Web app', 'Container: single-page app', 'Calls the API', C4.container);
  out.push(...c4Boundary(h, 0, 150, 960, 360, 'API', 'Container: web service'));
  const catalog = c4Box(h, 40, 190, 260, 100, 'Catalogue controller', 'Component', 'Lists and finds books', C4.component);
  const orders = c4Box(h, 350, 190, 260, 100, 'Order controller', 'Component', 'Basket and checkout', C4.component);
  const auth = c4Box(h, 660, 190, 260, 100, 'Sign-in component', 'Component', 'Checks sessions', C4.component);
  const repo = c4Box(h, 200, 350, 260, 100, 'Order repository', 'Component', 'Saves and loads orders', C4.component);
  const payment = c4Box(h, 540, 350, 260, 100, 'Payment adapter', 'Component', 'Wraps the provider API', C4.component);
  const db = c4Box(h, 200, 560, 260, 110, 'Database', 'Container: relational DB', 'Books, customers, orders', C4.container, 'cylinder');
  const pay = c4Box(h, 540, 560, 260, 100, 'Payment provider', 'External System', 'Takes card payments', C4.external);
  out.push(web, catalog, orders, auth, repo, payment, db, pay);
  out.push(rel(h, web, catalog, 'Calls'), rel(h, web, orders, 'Calls'), rel(h, web, auth, 'Signs in'), rel(h, orders, repo, 'Uses'), rel(h, orders, payment, 'Uses'));
  out.push(rel(h, catalog, repo, 'Uses'), rel(h, repo, db, 'Reads and writes\n[SQL]'), rel(h, payment, pay, 'Charges cards\n[API]'));
  return out;
}

/* ---------- Kubernetes ---------- */

const k8s = (h: Kit, x: number, y: number, w: number, ht: number, kind: string, name: string, tint: Tint, type: XElement['type'] = 'rectangle') =>
  h.shape(type, x, y, w, ht, `${kind}\n${name}`, { bg: tint[1], stroke: tint[0], fontSize: 14, roundness: true });

export function kubernetes(style: StyleDefaults): XElement[] {
  const h = mk(style);
  const out: XElement[] = [...title(h, 'Kubernetes deployment', 'How a web app runs on a cluster: traffic enters through an ingress, services spread it across pods, and storage outlives the pods.')];
  const user = h.shape('rectangle', 0, 220, 130, 70, 'Users', { bg: TINT.gray[1], stroke: TINT.gray[0], fontSize: 16, roundness: true, icon: 'lucide:users' });
  out.push(h.shape('rectangle', 180, 0, 1060, 560, '', { stroke: TINT.blue[0], strokeStyle: 'dashed', roundness: true }), h.text(196, 10, 'Cluster · namespace: shop', 16, TINT.blue[0]));
  const ingress = k8s(h, 220, 215, 150, 80, 'Ingress', 'shop.example.com', TINT.orange);
  const svc = k8s(h, 420, 215, 140, 80, 'Service', 'web', TINT.green);
  out.push(h.shape('rectangle', 610, 60, 260, 400, '', { bg: TINT.blue[1], stroke: TINT.blue[0], roundness: true }), h.text(626, 70, 'Deployment: web\nreplicas: 3', 14, TINT.blue[0]));
  const pods = [0, 1, 2].map((i) => k8s(h, 650, 130 + i * 105, 180, 80, 'Pod', `web-${['7f9c', 'a21b', 'c3d8'][i]}`, TINT.teal));
  const hpa = k8s(h, 640, 480, 200, 60, 'HorizontalPodAutoscaler', '', TINT.purple);
  const dbSvc = k8s(h, 920, 215, 130, 80, 'Service', 'db', TINT.green);
  const db = k8s(h, 1080, 200, 140, 110, 'StatefulSet', 'postgres-0', TINT.teal);
  const pvc = k8s(h, 1080, 380, 140, 70, 'PVC', 'data-10Gi', TINT.yellow);
  const pv = h.shape('cylinder', 1290, 360, 130, 110, 'Persistent\nvolume', { bg: TINT.yellow[1], stroke: TINT.yellow[0], fontSize: 14 });
  const config = k8s(h, 920, 60, 130, 64, 'ConfigMap', 'web-config', TINT.gray);
  const secret = k8s(h, 1080, 60, 140, 64, 'Secret', 'db-password', TINT.red);
  out.push(user, ingress, svc, ...pods, hpa, dbSvc, db, pvc, pv, config, secret);
  out.push(flow(h, user, ingress, 'HTTPS'), flow(h, ingress, svc));
  for (const p of pods) out.push(flow(h, svc, p), flow(h, p, dbSvc));
  out.push(flow(h, dbSvc, db), flow(h, db, pvc, 'mounts'), flow(h, pvc, pv, 'bound to'));
  out.push(dashed(h.link(config, pods[0], 'arrow', MUTED, 'env')), dashed(h.link(secret, db, 'arrow', MUTED)), dashed(h.link(hpa, pods[2], 'arrow', TINT.purple[0], 'scales')));
  return out;
}

/* ---------- zero trust ---------- */

export function zeroTrust(style: StyleDefaults): XElement[] {
  const h = mk(style);
  const out: XElement[] = [...title(h, 'Zero-trust architecture', 'No network is trusted. Every request is checked against identity, device and context before it reaches a resource.')];
  const signals: [string, string][] = [
    ['Identity provider', 'lucide:fingerprint'],
    ['Device health', 'lucide:monitor-check'],
    ['Threat intelligence', 'lucide:radar'],
    ['Activity logs', 'lucide:scroll-text'],
  ];
  const sig = signals.map(([t, icon], i) => h.shape('rectangle', 30 + i * 170, 0, 150, 70, t, { bg: TINT.gray[1], stroke: TINT.gray[0], fontSize: 13, roundness: true, icon }));
  const pdp = block(h, 270, 150, 200, 90, 'Policy decision point\n(policy engine)', TINT.purple, 14);
  const subject = h.shape('rectangle', 0, 330, 170, 90, 'User on a\ndevice', { bg: TINT.gray[1], stroke: TINT.gray[0], fontSize: 15, roundness: true, icon: 'lucide:laptop' });
  const pep = h.shape('rectangle', 270, 320, 200, 110, 'Policy enforcement\npoint\n(access gateway)', { bg: TINT.orange[1], stroke: TINT.orange[0], fontSize: 14, roundness: true, icon: 'lucide:shield-check' });
  const resources = ['App', 'Data', 'Service'].map((t, i) => {
    const y = 230 + i * 120;
    out.push(h.shape('rectangle', 625, y - 12, 170, 104, '', { stroke: TINT.green[0], strokeStyle: 'dashed', roundness: true }));
    return block(h, 640, y, 140, 80, t, TINT.green, 16);
  });
  out.push(...sig, pdp, subject, pep, ...resources);
  for (const x of sig) out.push(dashed(h.link(x, pdp, 'arrow', MUTED)));
  out.push(h.text(500, 110, 'signals', 13, MUTED));
  out.push(flow(h, subject, pep, 'every request'), h.link(pep, pdp, 'arrow', TINT.purple[0], 'allow?'));
  for (const r of resources) out.push(flow(h, pep, r));
  out.push(h.text(610, 590, 'each resource has its own small perimeter', 13, TINT.green[0]));
  out.push(h.sticky(860, 230, 'Never trust, always verify.\nGrant the least access needed, for the shortest time, and check again on every request.', STICKY.yellow, 280, 150));
  return out;
}

/* ---------- data flow diagram ---------- */

/** A labelled arrow through fixed points, for flows that run both ways between the same two elements. */
const path = (h: Kit, pts: [number, number][], text: string) => ({ ...h.line(pts, '#495057', 'arrow', 2), text, fontSize: 14 });

/** A data store as DFDs draw it: open at the right, with its id in a small box at the left. */
export function dataStore(h: Kit, x: number, y: number, w: number, id: string, name: string): { els: XElement[]; box: XElement } {
  const box = h.shape('rectangle', x, y, w, 50, '', { bg: TINT.gray[1], stroke: 'transparent', roundness: false });
  return {
    box,
    els: [
      box,
      h.line([[x + w, y], [x, y], [x, y + 50], [x + w, y + 50]], INK, 'none', 2),
      h.line([[x + 50, y], [x + 50, y + 50]], INK, 'none', 2),
      h.textAt(x + 25, y + 25, id, 15),
      h.text(x + 62, y + 13, name, 16),
    ],
  };
}
const process = (h: Kit, cx: number, cy: number, text: string, tint: Tint = TINT.blue) =>
  h.shape('ellipse', cx - 85, cy - 55, 170, 110, text, { bg: tint[1], stroke: tint[0], fontSize: 15 });
const external = (h: Kit, x: number, y: number, text: string) =>
  h.shape('rectangle', x, y, 150, 80, text, { bg: '#ffffff', stroke: INK, fontSize: 16, roundness: false, strokeWidth: 2 });

export function dfd(style: StyleDefaults): XElement[] {
  const h = mk(style);
  const out: XElement[] = [...title(h, 'Data flow diagram (level 1): online orders', 'Where data comes from, which processes change it, and where it is stored. No timing or decisions: only the data.')];
  const customer = external(h, 0, 160, 'Customer');
  const bank = external(h, 1030, 20, 'Bank');
  const courier = external(h, 1030, 330, 'Courier');
  const p1 = process(h, 380, 100, '1.0\nTake order');
  const p2 = process(h, 760, 70, '2.0\nTake payment');
  const p3 = process(h, 760, 370, '3.0\nShip order');
  const d1 = dataStore(h, 180, 320, 230, 'D1', 'Orders');
  const d2 = dataStore(h, 420, 470, 230, 'D2', 'Customers');
  out.push(customer, bank, courier, p1, p2, p3, ...d1.els, ...d2.els);
  out.push(path(h, [[150, 178], [297, 95]], 'order details'), path(h, [[305, 135], [150, 218]], 'confirmation'), flow(h, p1, d1.box, 'new order'), flow(h, p1, d2.box, 'address'));
  out.push(flow(h, p1, p2, 'amount due'), path(h, [[845, 52], [1030, 42]], 'card charge'), path(h, [[1030, 82], [845, 92]], 'approval'), flow(h, p2, d1.box, 'paid'));
  out.push(flow(h, d1.box, p3, 'paid orders'), flow(h, d2.box, p3, 'address'), flow(h, p3, courier, 'parcel label'));
  return out;
}

/* ---------- threat model (STRIDE) ---------- */

const threat = (h: Kit, x: number, y: number, text: string) =>
  h.shape('rectangle', x, y, 190, 44, text, { bg: TINT.red[1], stroke: TINT.red[0], fontSize: 13, roundness: true });

export function threatModel(style: StyleDefaults): XElement[] {
  const h = mk(style);
  const out: XElement[] = [...title(h, 'Threat model (STRIDE)', 'A data flow diagram with trust boundaries; each red tag is a threat to that element and needs a mitigation.')];
  const user = external(h, 0, 180, 'User\n(browser)');
  const web = process(h, 400, 220, 'Web app');
  const api = process(h, 720, 220, 'Orders API');
  const db = dataStore(h, 980, 195, 220, 'D1', 'Orders DB');
  const log = dataStore(h, 640, 420, 220, 'D2', 'Audit log');
  out.push(user, web, api, ...db.els, ...log.els);
  out.push(flow(h, user, web, 'sign in, orders'), flow(h, web, api, 'API calls'), flow(h, api, db.box, 'SQL'), flow(h, api, log.box, 'events'));
  // trust boundaries: the internet, the app zone and the data zone
  out.push(h.line([[240, 40], [240, 520]], TINT.red[0], 'none', 2, 'dashed'), h.text(250, 40, 'Internet | App zone', 13, TINT.red[0]));
  out.push(h.line([[930, 40], [930, 520]], TINT.red[0], 'none', 2, 'dashed'), h.text(940, 40, 'App zone | Data zone', 13, TINT.red[0]));
  const tags = [
    threat(h, 0, 300, 'S · Spoofing: stolen\npassword'),
    threat(h, 305, 100, 'D · Denial of service:\nrequest floods'),
    threat(h, 625, 100, 'E · Elevation of\nprivilege: admin APIs'),
    threat(h, 990, 290, 'I · Information\ndisclosure: data leak'),
    threat(h, 990, 360, 'T · Tampering:\nSQL injection'),
    threat(h, 900, 430, 'R · Repudiation:\n“I never ordered”'),
  ];
  out.push(...tags);
  out.push(h.sticky(1260, 80, 'STRIDE\nS spoofing\nT tampering\nR repudiation\nI information disclosure\nD denial of service\nE elevation of privilege', STICKY.yellow, 220, 200));
  return out;
}

/* ---------- star schema ---------- */

/** A table: a coloured header with its name, and a body listing its columns. */
export function dbTable(h: Kit, x: number, y: number, name: string, cols: string[], tint: Tint, w = 210): { els: XElement[]; body: XElement } {
  const head = h.shape('rectangle', x, y, w, 40, name, { bg: tint[1], stroke: tint[0], fontSize: 16, roundness: false });
  const body = h.shape('rectangle', x, y + 40, w, 16 + cols.length * 24, cols.join('\n'), { bg: '#ffffff', stroke: tint[0], fontSize: 14, roundness: false, textAlign: 'left', fontFamily: 'mono' });
  return { els: [head, body], body };
}
const oneToMany = (h: Kit, one: XElement, many: XElement): XElement => ({ ...h.link(one, many, 'none', '#495057', '', 'elbow'), startArrowhead: 'bar', endArrowhead: 'crowfoot' });

export function starSchema(style: StyleDefaults): XElement[] {
  const h = mk(style);
  const out: XElement[] = [...title(h, 'Star schema: sales', 'A fact table of measurements in the middle, joined to dimension tables that describe them.')];
  const fact = dbTable(h, 420, 150, 'fact_sales', ['🔑 date_key', '🔑 product_key', '🔑 store_key', '🔑 customer_key', '   quantity', '   revenue', '   discount'], TINT.orange, 240);
  const dims = [
    dbTable(h, 60, 0, 'dim_date', ['🔑 date_key', '   date', '   month', '   quarter', '   year'], TINT.blue),
    dbTable(h, 860, 0, 'dim_product', ['🔑 product_key', '   name', '   category', '   brand'], TINT.blue),
    dbTable(h, 60, 330, 'dim_store', ['🔑 store_key', '   city', '   region', '   size'], TINT.blue),
    dbTable(h, 860, 330, 'dim_customer', ['🔑 customer_key', '   segment', '   country', '   since'], TINT.blue),
  ];
  for (const d of dims) out.push(...d.els, oneToMany(h, d.body, fact.body));
  out.push(...fact.els);
  out.push(h.textAt(540, 110, 'fact: one row per sale', 14, TINT.orange[0]), h.textAt(540, 520, 'dimensions: who, what, where, when', 14, TINT.blue[0]));
  return out;
}

/* ---------- Chen ER ---------- */

const entity = (h: Kit, x: number, y: number, text: string) => h.shape('rectangle', x, y, 160, 70, text, { bg: TINT.blue[1], stroke: TINT.blue[0], fontSize: 17, roundness: false });
const relation = (h: Kit, x: number, y: number, text: string) => h.shape('diamond', x, y, 150, 100, text, { bg: TINT.yellow[1], stroke: TINT.yellow[0], fontSize: 15 });
const attr = (h: Kit, x: number, y: number, text: string, o: { key?: boolean; derived?: boolean; multi?: boolean } = {}) => {
  const e = h.shape('ellipse', x, y, 130, 56, text, { bg: '#ffffff', stroke: TINT.green[0], fontSize: 14, strokeWidth: o.key ? 3.5 : 2, ...(o.derived && { strokeStyle: 'dashed' as const }) });
  return o.multi ? [h.shape('ellipse', x - 6, y - 6, 142, 68, '', { stroke: TINT.green[0] }), e] : [e];
};
const tie = (h: Kit, a: XElement, b: XElement, text = '') => ({ ...h.link(a, b, 'none', INK, text), fontSize: 16 });

export function chenEr(style: StyleDefaults): XElement[] {
  const h = mk(style);
  const out: XElement[] = [...title(h, 'Entity–relationship diagram (Chen notation)', 'Entities are rectangles, relationships diamonds, attributes ovals; the numbers say how many of each can be related.')];
  const student = entity(h, 100, 200, 'Student');
  const course = entity(h, 700, 200, 'Course');
  const enrols = relation(h, 405, 185, 'Enrols in');
  const dept = entity(h, 700, 480, 'Department');
  const offers = relation(h, 705, 335, 'Offers');
  // a weak entity and its identifying relationship are drawn double
  const section = entity(h, 1080, 200, 'Section');
  const sectionOuter = h.shape('rectangle', 1074, 194, 172, 82, '', { stroke: TINT.blue[0], roundness: false });
  const has = relation(h, 880, 185, 'Has');
  const hasInner = h.shape('diamond', 895, 195, 120, 80, '', { stroke: TINT.yellow[0] });
  const sid = attr(h, 0, 60, 'Student ID', { key: true });
  const sname = attr(h, 160, 40, 'Name');
  const phone = attr(h, 0, 360, 'Phone', { multi: true });
  const age = attr(h, 180, 380, 'Age', { derived: true });
  const grade = attr(h, 415, 60, 'Grade');
  const cid = attr(h, 640, 60, 'Course ID', { key: true });
  const title_ = attr(h, 800, 60, 'Title');
  const secNo = attr(h, 1100, 60, 'Section no.');
  out.push(sectionOuter, student, course, enrols, dept, offers, section, has, hasInner, ...sid, ...sname, ...phone, ...age, ...grade, ...cid, ...title_, ...secNo);
  out.push(tie(h, student, enrols, 'M'), tie(h, enrols, course, 'N'), tie(h, dept, offers, '1'), tie(h, offers, course, 'N'), tie(h, course, has, '1'), tie(h, has, section, 'N'));
  for (const [a, e] of [[sid, student], [sname, student], [phone, student], [age, student], [grade, enrols], [cid, course], [title_, course], [secNo, section]] as [XElement[], XElement][])
    out.push(h.link(a[a.length - 1], e, 'none', TINT.green[0]));
  out.push(h.sticky(0, 470, 'Thick oval: key attribute\nDouble oval: many values\nDashed oval: derived\nDouble box: weak entity', STICKY.yellow, 260, 130));
  return out;
}

/* ---------- data pipeline ---------- */

export function dataPipeline(style: StyleDefaults): XElement[] {
  const h = mk(style);
  const out: XElement[] = [...title(h, 'Modern data pipeline', 'Data moves from sources through raw, cleaned and business-ready layers, to the people and models that use it.')];
  const col = (x: number, name: string, items: [string, string][], tint: Tint, type: XElement['type'] = 'rectangle') => {
    out.push(h.textAt(x + 90, 0, name, 17, tint[0]));
    return items.map(([t, icon], i) => h.shape(type, x, 40 + i * 95, 180, 75, t, { bg: tint[1], stroke: tint[0], fontSize: 14, roundness: true, icon }));
  };
  const sources = col(0, 'Sources', [['App database', 'lucide:database'], ['Event stream', 'lucide:activity'], ['SaaS tools', 'lucide:cloud'], ['Files', 'lucide:file-spreadsheet']], TINT.gray);
  const ingest = col(250, 'Ingest', [['Change data capture', 'lucide:refresh-cw'], ['Stream consumer', 'lucide:radio'], ['Batch loader', 'lucide:download']], TINT.blue);
  const layers: [string, Tint][] = [
    ['Raw (bronze)\nas it arrived', TINT.orange],
    ['Cleaned (silver)\ntyped, deduplicated', TINT.gray],
    ['Business (gold)\nmetrics and models', TINT.yellow],
  ];
  out.push(h.textAt(640, 0, 'Lakehouse', 17, TINT.teal[0]), h.shape('rectangle', 510, 30, 260, 360, '', { stroke: TINT.teal[0], strokeStyle: 'dashed', roundness: true }));
  const store = layers.map(([t, tint], i) => h.shape('cylinder', 540, 45 + i * 115, 200, 100, t, { bg: tint[1], stroke: tint[0], fontSize: 14 }));
  const uses = col(840, 'Use', [['Dashboards', 'lucide:chart-column'], ['ML features', 'lucide:brain'], ['Reverse ETL to apps', 'lucide:send'], ['Ad-hoc SQL', 'lucide:terminal']], TINT.green);
  out.push(...sources, ...ingest, ...store, ...uses);
  out.push(flow(h, sources[0], ingest[0]), flow(h, sources[1], ingest[1]), flow(h, sources[2], ingest[2]), flow(h, sources[3], ingest[2]));
  for (const i of ingest) out.push(flow(h, i, store[0]));
  out.push(flow(h, store[0], store[1], 'transform'), flow(h, store[1], store[2], 'model'));
  for (const u of uses) out.push(flow(h, store[2], u));
  const bar = (y: number, text: string, tint: Tint) => h.shape('rectangle', 0, y, 1020, 44, text, { bg: tint[1], stroke: tint[0], fontSize: 14, roundness: true });
  out.push(bar(440, 'Orchestration: schedules, retries, dependencies', TINT.purple), bar(494, 'Data quality checks · lineage · catalogue · access control', TINT.teal));
  return out;
}
