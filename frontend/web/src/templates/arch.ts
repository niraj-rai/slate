import type { XElement } from '../types';
import { TINT, type Kit } from './kit';
import { INK, MUTED } from './ml';

/*
 * Software architecture and data diagrams: the C4 model's drawn parts (its templates are code: dsl/c4-samples.ts),
 * then Kubernetes, zero trust, a STRIDE threat model, a data flow diagram, a star schema, a Chen ER diagram and a
 * data pipeline, written as diagram code.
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

/* ---------- Kubernetes ---------- */


export const KUBERNETES = `// Kubernetes deployment of a web app
title Kubernetes deployment
subtitle How a web app runs on a cluster: traffic enters through an ingress, services spread it across pods, and storage outlives the pods.
direction right

Users [icon: users, color: gray]
group Cluster · namespace: shop [color: blue] {
  Ingress [color: orange, icon: kubernetes, label: "Ingress\\nshop.example.com"]
  Service web [color: green, label: "Service\\nweb"]
  group Deployment: web · replicas: 3 [color: blue] {
    Pod 1 [color: teal, label: "Pod\\nweb-7f9c"]
    Pod 2 [color: teal, label: "Pod\\nweb-a21b"]
    Pod 3 [color: teal, label: "Pod\\nweb-c3d8"]
  }
  HPA [color: purple, label: "HorizontalPodAutoscaler"]
  ConfigMap [color: gray, label: "ConfigMap\\nweb-config"]
  Service db [color: green, label: "Service\\ndb"]
  StatefulSet [color: teal, label: "StatefulSet\\npostgres-0"]
  Secret [color: red, label: "Secret\\ndb-password"]
  PVC [color: yellow, label: "PVC\\ndata-10Gi"]
}
Persistent volume [shape: cylinder, color: yellow]

Users > Ingress: HTTPS
Ingress > Service web
Service web > Pod 1, Pod 2, Pod 3
Pod 1, Pod 2, Pod 3 > Service db
Service db > StatefulSet
StatefulSet > PVC: mounts
PVC > Persistent volume: bound to
ConfigMap --> Pod 1: env [color: gray]
Secret --> StatefulSet: [color: gray]
HPA --> Pod 3: scales [color: purple]
`;

/* ---------- zero trust ---------- */

export const ZERO_TRUST = `// Zero-trust architecture
title Zero-trust architecture
subtitle No network is trusted. Every request is checked against identity, device and context before it reaches a resource.
direction right

group Signals [color: gray] {
  Identity provider [icon: fingerprint, color: gray]
  Device health [icon: monitor-check, color: gray]
  Threat intelligence [icon: radar, color: gray]
  Activity logs [icon: scroll-text, color: gray]
}
User on a device [icon: laptop, color: gray]
Policy enforcement point [icon: shield-check, color: orange, label: "Policy enforcement point\\n(access gateway)"]
Policy decision point [color: purple, label: "Policy decision point\\n(policy engine)"]
group Each resource has its own small perimeter [color: green] {
  App [color: green]
  Data [color: green]
  Service [color: green]
}
Note [shape: sticky, label: "Never trust, always verify. Grant the least access needed, for the shortest time, and check again on every request."]

Identity provider, Device health, Threat intelligence, Activity logs --> Policy decision point: [color: gray]
User on a device > Policy enforcement point: every request
Policy decision point <> Policy enforcement point: allow? [color: purple]
Policy enforcement point > App, Data, Service
`;

/* ---------- data flow diagram ---------- */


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

export const DFD = `// Data flow diagram (level 1): online orders
title Data flow diagram (level 1): online orders
subtitle Where data comes from, which processes change it, and where it is stored. No timing or decisions: only the data.
direction right

Customer [color: gray]
Bank [color: gray]
Courier [color: gray]
Take order [shape: circle, color: blue, label: "1.0\\nTake order"]
Take payment [shape: circle, color: blue, label: "2.0\\nTake payment"]
Ship order [shape: circle, color: blue, label: "3.0\\nShip order"]
Orders [shape: cylinder, label: "D1 Orders"]
Customers [shape: cylinder, label: "D2 Customers"]

Customer > Take order: order details
Customer < Take order: confirmation
Take order > Orders: new order
Take order > Customers: address
Take order > Take payment: amount due
Take payment > Bank: card charge
Take payment < Bank: approval
Take payment > Orders: paid
Orders > Ship order: paid orders
Customers > Ship order: address
Ship order > Courier: parcel label
`;

/* ---------- threat model (STRIDE) ---------- */


export const THREAT_MODEL = `// Threat model (STRIDE): a data flow diagram with trust boundaries
title Threat model (STRIDE)
subtitle A data flow diagram with trust boundaries; each red tag is a threat to that element and needs a mitigation.
direction right

group Internet [color: gray] {
  User [label: "User\\n(browser)"]
  S [color: red, label: "S · Spoofing:\\nstolen password"]
}
group App zone [color: blue] {
  Web app [shape: circle, color: blue]
  Orders API [shape: circle, color: blue]
  D [color: red, label: "D · Denial of service:\\nrequest floods"]
  E [color: red, label: "E · Elevation of\\nprivilege: admin APIs"]
}
group Data zone [color: purple] {
  Orders DB [shape: cylinder, label: "D1 Orders DB"]
  Audit log [shape: cylinder, label: "D2 Audit log"]
  I [color: red, label: "I · Information\\ndisclosure: data leak"]
  T [color: red, label: "T · Tampering:\\nSQL injection"]
  R [color: red, label: "R · Repudiation:\\n“I never ordered”"]
}
STRIDE [shape: sticky, label: "STRIDE\\nS spoofing\\nT tampering\\nR repudiation\\nI information disclosure\\nD denial of service\\nE elevation of privilege"]

User > Web app: sign in, orders
Web app > Orders API: API calls
Orders API > Orders DB: SQL
Orders API > Audit log: events
User -- S: [color: red]
Web app -- D: [color: red]
Orders API -- E: [color: red]
Orders DB -- I, T: [color: red]
Audit log -- R: [color: red]
`;

/* ---------- star schema ---------- */

/** A table: a coloured header with its name, and a body listing its columns. */
export function dbTable(h: Kit, x: number, y: number, name: string, cols: string[], tint: Tint, w = 210): { els: XElement[]; body: XElement } {
  const head = h.shape('rectangle', x, y, w, 40, name, { bg: tint[1], stroke: tint[0], fontSize: 16, roundness: false });
  const body = h.shape('rectangle', x, y + 40, w, 16 + cols.length * 24, cols.join('\n'), { bg: '#ffffff', stroke: tint[0], fontSize: 14, roundness: false, textAlign: 'left', fontFamily: 'mono' });
  return { els: [head, body], body };
}

export const STAR_SCHEMA = `erd
// Star schema: a fact table joined to dimension tables
title Star schema: sales
subtitle A fact table of measurements in the middle, joined to dimension tables that describe them.

fact_sales [color: orange] {
  date_key int fk
  product_key int fk
  store_key int fk
  customer_key int fk
  quantity int
  revenue decimal
  discount decimal
}
dim_date [color: blue] {
  date_key int pk
  date date
  month int
  quarter int
  year int
}
dim_product [color: blue] {
  product_key int pk
  name string
  category string
  brand string
}
dim_store [color: blue] {
  store_key int pk
  city string
  region string
  size string
}
dim_customer [color: blue] {
  customer_key int pk
  segment string
  country string
  since date
}

dim_date.date_key < fact_sales.date_key
dim_product.product_key < fact_sales.product_key
dim_store.store_key < fact_sales.store_key
dim_customer.customer_key < fact_sales.customer_key
`;

/* ---------- Chen ER ---------- */


export const CHEN_ER = `// Entity–relationship diagram in Chen notation
title Entity–relationship diagram (Chen notation)
subtitle Entities are rectangles, relationships diamonds, attributes ovals; the numbers say how many of each can be related.
direction right
edges straight

Student [color: blue]
Course [color: blue]
Department [color: blue]
Section [color: blue, label: "Section\\n(weak entity)"]
Enrols in [shape: diamond, color: yellow]
Offers [shape: diamond, color: yellow]
Has [shape: diamond, color: yellow]
Student ID [shape: ellipse, color: green, label: "Student ID (key)"]
Name [shape: ellipse, color: green]
Phone [shape: ellipse, color: green, label: "Phone (many)"]
Age [shape: ellipse, color: green, label: "Age (derived)"]
Grade [shape: ellipse, color: green]
Course ID [shape: ellipse, color: green, label: "Course ID (key)"]
Course title [shape: ellipse, color: green, label: "Title"]
Section no. [shape: ellipse, color: green]

Student - Enrols in: M
Enrols in - Course: N
Department - Offers: 1
Offers - Course: N
Course - Has: 1
Has - Section: N
Student ID, Name, Phone, Age - Student: [color: green]
Grade - Enrols in: [color: green]
Course ID, Course title - Course: [color: green]
Section no. - Section: [color: green]
`;

/* ---------- data pipeline ---------- */

export const DATA_PIPELINE = `// Modern data pipeline: sources → ingest → lakehouse layers → use
title Modern data pipeline
subtitle Data moves from sources through raw, cleaned and business-ready layers, to the people and models that use it.
direction right

group Sources [color: gray] {
  App database [icon: database, color: gray]
  Event stream [icon: activity, color: gray]
  SaaS tools [icon: cloud, color: gray]
  Files [icon: file-spreadsheet, color: gray]
}
group Ingest [color: blue] {
  Change data capture [icon: refresh-cw, color: blue]
  Stream consumer [icon: radio, color: blue]
  Batch loader [icon: download, color: blue]
}
group Lakehouse [color: teal] {
  Raw [shape: cylinder, color: orange, label: "Raw (bronze)\\nas it arrived"]
  Cleaned [shape: cylinder, color: gray, label: "Cleaned (silver)\\ntyped, deduplicated"]
  Business [shape: cylinder, color: yellow, label: "Business (gold)\\nmetrics and models"]
}
group Use [color: green] {
  Dashboards [icon: chart-column, color: green]
  ML features [icon: brain, color: green]
  Reverse ETL to apps [icon: send, color: green]
  Ad-hoc SQL [icon: terminal, color: green]
}
Orchestration [color: purple, label: "Orchestration: schedules, retries, dependencies"]
Governance [color: teal, label: "Data quality checks · lineage · catalogue · access control"]

App database > Change data capture
Event stream > Stream consumer
SaaS tools, Files > Batch loader
Change data capture, Stream consumer, Batch loader > Raw
Raw > Cleaned: transform
Cleaned > Business: model
Business > Dashboards, ML features, Reverse ETL to apps, Ad-hoc SQL
`;
