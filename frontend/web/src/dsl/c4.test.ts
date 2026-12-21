import { beforeAll, describe, expect, it } from 'vitest';
import { c4Problems, parseC4 } from './c4';
import { isC4, isMermaid } from './mermaid-detect';
import { convertMermaid } from './mermaid';
import { generateFromCode } from './generate';
import { loadIcons } from '../icons/registry';
import { kindOfCode } from '../parts/detect';

beforeAll(() => loadIcons(), 60_000);

const label = (code: string, alias: string) => parseC4(code).diagram.nodes.get(alias)?.attrs.label;

describe('C4 detection', () => {
  it('knows Mermaid C4 headers and C4-PlantUML', () => {
    for (const h of ['C4Context', 'C4Container', 'C4Component', 'C4Dynamic', 'C4Deployment']) expect(isC4(`${h}\n  Person(a, "A")`)).toBe(true);
    expect(isC4('@startuml\n!include <C4/C4_Container>\nPerson(a, "A")\n@enduml')).toBe(true);
    expect(isMermaid('@startuml\nPerson(a, "A")\n@enduml')).toBe(true);
    expect(isC4('@startuml\nAlice -> Bob: hi\n@enduml')).toBe(false);
    expect(isC4('flowchart LR\n  A --> B')).toBe(false);
    expect(isC4('User > API')).toBe(false);
  });

  it('gives C4 code the C4 parts', () => {
    expect(kindOfCode('C4Container\n  Person(a, "A")')).toBe('c4');
    expect(kindOfCode('@startuml\nSystem(a, "A")\n@enduml')).toBe('c4');
  });
});

describe('C4 elements', () => {
  it('draws people and systems, with external variants', () => {
    const code = `C4Context
  Person(customer, "Customer", "Buys books")
  Person_Ext(guest, "Guest")
  System(shop, "Shop", "Sells books")
  System_Ext(pay, "Payments")
  SystemDb(sdb, "Archive")
  SystemQueue_Ext(sq, "Bus")`;
    const { diagram, problems } = parseC4(code);
    expect(problems).toEqual([]);
    expect(diagram.nodes.get('customer')?.attrs).toMatchObject({ label: 'Customer\n[Person]\nBuys books', color: 'blue', icon: 'user' });
    expect(diagram.nodes.get('guest')?.attrs).toMatchObject({ label: 'Guest\n[External Person]', color: 'gray', icon: 'user' });
    expect(diagram.nodes.get('shop')?.attrs).toMatchObject({ label: 'Shop\n[Software System]\nSells books', color: 'blue' });
    expect(diagram.nodes.get('pay')?.attrs).toMatchObject({ label: 'Payments\n[External System]', color: 'gray' });
    expect(diagram.nodes.get('sdb')?.attrs.shape).toBe('cylinder');
    expect(diagram.nodes.get('sq')?.attrs).toMatchObject({ icon: 'queue', color: 'gray' });
  });

  it('draws containers and components with their technology, db and queue variants', () => {
    const code = `C4Component
  Container(api, "API", "Go", "Serves JSON")
  ContainerDb(db, "Database", "Postgres")
  ContainerQueue(q, "Jobs", "SQS")
  ContainerDb_Ext(xdb, "Their DB")
  Component(ctl, "Controller", "Go", "Routes")
  ComponentDb(cdb, "Cache", "Redis")
  ComponentQueue_Ext(cq, "Outbox")
  Container_Ext(ext, "CRM")`;
    const { diagram, problems } = parseC4(code);
    expect(problems).toEqual([]);
    expect(diagram.nodes.get('api')?.attrs).toMatchObject({ label: 'API\n[Container: Go]\nServes JSON', color: 'teal' });
    expect(diagram.nodes.get('db')?.attrs).toMatchObject({ label: 'Database\n[Container: Postgres]', shape: 'cylinder' });
    expect(diagram.nodes.get('q')?.attrs.icon).toBe('queue');
    expect(diagram.nodes.get('xdb')?.attrs).toMatchObject({ shape: 'cylinder', color: 'gray' });
    expect(diagram.nodes.get('ctl')?.attrs).toMatchObject({ label: 'Controller\n[Component: Go]\nRoutes', color: 'purple' });
    expect(diagram.nodes.get('cdb')?.attrs.shape).toBe('cylinder');
    expect(diagram.nodes.get('cq')?.attrs).toMatchObject({ icon: 'queue', color: 'gray' });
    expect(diagram.nodes.get('ext')?.attrs.label).toBe('CRM\n[External Container]');
  });

  it('reads named arguments, \\n and markup, and wraps long descriptions', () => {
    const code = `C4Container
  Container(api, $label="API", $techn="Go", $descr="Line one\\nLine two", $tags="v1")
  System(s, "<b>Shop</b>", "A long description of the system that needs more than one line to read")`;
    expect(label(code, 'api')).toBe('API\n[Container: Go]\nLine one\nLine two');
    const shop = label(code, 's')!.split('\n');
    expect(shop[0]).toBe('Shop');
    expect(shop.length).toBeGreaterThan(3);
    expect(Math.max(...shop.slice(2).map((l) => l.length))).toBeLessThanOrEqual(30);
  });
});

describe('C4 boundaries', () => {
  it('nests boundaries and deployment nodes', () => {
    const code = `C4Deployment
  Enterprise_Boundary(ent, "Bookshop Ltd") {
    System_Boundary(sys, "Shop") {
      Container_Boundary(apiB, "API") {
        Component(c, "Controller")
      }
      Container(web, "Web app")
    }
    Boundary(b, "Ops", "team")
    {
      Person(op, "Operator")
    }
  }
  Deployment_Node(dc, "Data centre", "AWS") {
    Node(k8s, "Cluster", "EKS") {
      Node_L(pod, "Pod") {
        Container(svc, "Service")
      }
    }
    Deployment_Node_R(rds, "RDS") {
      ContainerDb(db, "DB")
    }
  }`;
    const { diagram, problems } = parseC4(code);
    expect(problems).toEqual([]);
    const g = diagram.groups;
    expect(g.get('ent')).toMatchObject({ attrs: { label: 'Bookshop Ltd [Enterprise]' }, parent: undefined });
    expect(g.get('sys')).toMatchObject({ attrs: { label: 'Shop [Software System]' }, parent: 'ent' });
    expect(g.get('apiB')).toMatchObject({ attrs: { label: 'API [Container]' }, parent: 'sys' });
    expect(g.get('b')).toMatchObject({ attrs: { label: 'Ops [team]' }, parent: 'ent' });
    expect(g.get('dc')?.attrs.label).toBe('Data centre [AWS]');
    expect(g.get('k8s')?.parent).toBe('dc');
    expect(g.get('pod')).toMatchObject({ attrs: { label: 'Pod [Deployment Node]' }, parent: 'k8s' });
    expect(diagram.nodes.get('c')?.parent).toBe('apiB');
    expect(diagram.nodes.get('web')?.parent).toBe('sys');
    expect(diagram.nodes.get('op')?.parent).toBe('b');
    expect(diagram.nodes.get('svc')?.parent).toBe('pod');
    expect(diagram.nodes.get('db')?.parent).toBe('rds');
  });

  it('reports braces that do not balance', () => {
    expect(c4Problems('C4Context\nSystem_Boundary(s, "S") {\n  System(a, "A")').map((p) => p.message)).toEqual([expect.stringContaining('never closed')]);
    expect(c4Problems('C4Context\nSystem(a, "A")\n}')[0]).toMatchObject({ line: 3, severity: 'error' });
  });
});

describe('C4 relationships', () => {
  const ELEMENTS = `C4Context
  Person(a, "A")
  System(b, "B")
`;
  const edge = (rel: string, head = ELEMENTS) => parseC4(`${head}  ${rel}`).diagram.edges[0];

  it('labels relationships with what they do and how, dashed', () => {
    expect(edge('Rel(a, b, "Uses", "HTTPS")')).toMatchObject({ from: 'a', to: 'b', label: 'Uses\n[HTTPS]', dashed: true, startHead: 'none', endHead: 'triangle' });
    expect(edge('Rel(a, b, "Uses")').label).toBe('Uses');
    expect(edge('Rel(a, b)').label).toBeUndefined();
    expect(edge('Rel(a, b, $label="Calls", $techn="gRPC")').label).toBe('Calls\n[gRPC]');
  });

  it('draws BiRel with two heads and Rel_Back pointing back', () => {
    expect(edge('BiRel(a, b, "Syncs")')).toMatchObject({ from: 'a', to: 'b', startHead: 'triangle', endHead: 'triangle' });
    expect(edge('Rel_Back(a, b, "Notifies")')).toMatchObject({ from: 'b', to: 'a', startHead: 'none', endHead: 'triangle' });
  });

  it('steers the layout with Rel_U/D/L/R', () => {
    expect(edge('Rel_D(a, b)')).toMatchObject({ from: 'a', to: 'b', endHead: 'triangle' });
    expect(edge('Rel_Down(a, b)').sideBySide).toBeUndefined();
    // up in a top-down layout: laid out b above a, still pointing at b
    expect(edge('Rel_U(a, b)')).toMatchObject({ from: 'b', to: 'a', startHead: 'triangle', endHead: 'none' });
    expect(edge('Rel_Up(a, b)')).toMatchObject({ from: 'b', to: 'a' });
    // left and right sit side by side
    expect(edge('Rel_L(a, b)').sideBySide).toBe(true);
    expect(edge('Rel_R(a, b)').sideBySide).toBe(true);
    expect(edge('Rel_Neighbor(a, b)').sideBySide).toBe(true);
    // across a left-to-right layout, right runs forward and down sits side by side
    const lr = `${ELEMENTS}  LAYOUT_LEFT_RIGHT()\n`;
    expect(edge('Rel_R(a, b)', lr)).toMatchObject({ from: 'a', to: 'b' });
    expect(edge('Rel_L(a, b)', lr)).toMatchObject({ from: 'b', to: 'a', startHead: 'triangle' });
    expect(edge('Rel_D(a, b)', lr).sideBySide).toBe(true);
  });

  it('numbers RelIndex steps', () => {
    expect(edge('RelIndex(1, a, b, "Asks", "JSON")').label).toBe('1: Asks\n[JSON]');
  });

  it('may connect to a boundary', () => {
    const d = parseC4('C4Container\nPerson(u, "User")\nSystem_Boundary(s, "Shop") {\n  Container(w, "Web")\n}\nRel(u, s, "Uses")').diagram;
    expect(d.edges).toHaveLength(1);
    expect(d.errors).toEqual([]);
  });
});

describe('C4 settings and styling', () => {
  it('reads title and direction, and ignores styling macros', () => {
    const code = `C4Context
  title System context for "the shop"
  UpdateLayoutConfig($c4ShapeInRow="3", $c4BoundaryInRow="1")
  Person(a, "A")
  System(b, "B")
  Rel(a, b, "Uses")
  UpdateElementStyle(a, $fontColor="red", $bgColor="grey")
  UpdateRelStyle(a, b, $textColor="blue", $offsetX="5")
  AddElementTag("v1", $bgColor="#d73027")
  AddRelTag("async", $lineStyle = DashedLine())
  SHOW_LEGEND()
  Lay_R(a, b)`;
    const { diagram, problems } = parseC4(code);
    expect(problems).toEqual([]);
    expect(diagram.title).toBe('System context for "the shop"');
    expect(diagram.direction).toBe('down');
    expect(diagram.nodes.size).toBe(2);
    expect(diagram.edges).toHaveLength(1);
  });
});

describe('C4-PlantUML', () => {
  const PLANTUML = `@startuml Bookshop
!include https://raw.githubusercontent.com/plantuml-stdlib/C4-PlantUML/master/C4_Container.puml
!include <C4/C4_Component>
!define DEVICONS https://example.com/devicons
' a comment
/' a block
   comment '/
skinparam wrapWidth 200
skinparam rectangle {
  BackgroundColor white
}
LAYOUT_LEFT_RIGHT()
LAYOUT_WITH_LEGEND()
title Bookshop containers

Person(customer, "Customer", "Buys books")
System_Boundary(shop, "Bookshop") {
  Container(web, "Web app", "React", "Catalogue and checkout")
  ContainerDb(db, "Database", "Postgres")
}
Rel(customer, web, "Uses", "HTTPS")
Rel(web, db, "Reads and writes",
    "SQL")
SHOW_LEGEND()
@enduml`;

  it('skips the wrapper, includes, comments and skinparams', () => {
    const { diagram, problems } = parseC4(PLANTUML);
    expect(problems).toEqual([]);
    expect(diagram.title).toBe('Bookshop containers');
    expect(diagram.direction).toBe('right');
    expect([...diagram.nodes.keys()]).toEqual(['customer', 'web', 'db']);
    expect(diagram.groups.get('shop')?.attrs.label).toBe('Bookshop [Software System]');
    // a macro whose arguments run onto the next line
    expect(diagram.edges.map((e) => e.label)).toEqual(['Uses\n[HTTPS]', 'Reads and writes\n[SQL]']);
  });

  it('converts through the Mermaid import without fetching anything', async () => {
    const res = await convertMermaid(PLANTUML);
    expect(res.kind).toBe('diagram');
  });

  it('draws editable shapes, frames and arrows, not an image', async () => {
    const res = await generateFromCode(PLANTUML);
    expect(res.errors).toEqual([]);
    const types = res.elements.map((e) => e.type);
    expect(types).not.toContain('image');
    const frames = res.elements.filter((e) => e.type === 'frame');
    expect(frames).toHaveLength(1);
    expect(frames[0].strokeStyle).toBe('dashed');
    expect(types.filter((x) => x === 'arrow')).toHaveLength(2);
    const db = res.elements.find((e) => e.meta?.node === 'db')!;
    expect(db.type).toBe('cylinder');
    // the text fits: name, kind and description each have room
    const web = res.elements.find((e) => e.meta?.node === 'web')!;
    expect(web.height).toBeGreaterThanOrEqual(80);
  });

  it('lays out left to right in the direction of the relationships', async () => {
    const res = await generateFromCode(PLANTUML);
    const at = (n: string) => res.elements.find((e) => e.meta?.node === n)!;
    expect(at('customer').x).toBeLessThan(at('web').x);
    expect(at('web').x).toBeLessThan(at('db').x);
  });
});

describe('C4 layout direction', () => {
  it('puts a Rel_U target above and a Rel_D target below', async () => {
    const res = await generateFromCode(`C4Context
  System(mid, "Middle")
  System(top, "Top")
  System(bottom, "Bottom")
  Rel_U(mid, top, "Up")
  Rel_D(mid, bottom, "Down")`);
    const at = (n: string) => res.elements.find((e) => e.meta?.node === n)!;
    expect(at('top').y).toBeLessThan(at('mid').y);
    expect(at('bottom').y).toBeGreaterThan(at('mid').y);
    // the up arrow still points at its target
    const up = res.elements.find((e) => e.type === 'arrow' && e.text === 'Up')!;
    expect(up.startArrowhead).not.toBe('none');
    expect(up.endArrowhead).toBe('none');
  });

  it('puts Rel_R targets on the same row', async () => {
    const res = await generateFromCode(`C4Context
  System(a, "A")
  System(b, "B")
  Rel_R(a, b, "Next to")`);
    const at = (n: string) => res.elements.find((e) => e.meta?.node === n)!;
    expect(Math.abs(at('a').y - at('b').y)).toBeLessThan(5);
  });
});

describe('C4 lint', () => {
  it('names an unknown macro and suggests the closest one', () => {
    const [p] = c4Problems('C4Context\nPerson(a, "A")\nContainr(b, "B")');
    expect(p).toMatchObject({ line: 3, severity: 'warning', fix: 'Container', word: 'Containr' });
    expect(p.message).toContain('Containr');
    expect(p.message).toContain('Container');
    const code = 'C4Context\nPerson(a, "A")\nContainr(b, "B")';
    expect(code.slice(p.from, p.to)).toBe('Containr');
    expect(c4Problems('C4Context\nperson(a, "A")')[0].fix).toBe('Person');
    expect(c4Problems('C4Context\nFrobnicate(a)')[0]).toMatchObject({ severity: 'warning', fix: undefined });
  });

  it('warns when an alias is used before it is defined', () => {
    const code = 'C4Context\nPerson(a, "A")\nRel(a, b, "Uses")\nSystem(b, "B")';
    const [p] = c4Problems(code);
    expect(p).toMatchObject({ line: 3, severity: 'warning' });
    expect(p.message).toContain('“b”');
    expect(p.message).toContain('line 4');
    expect(code.slice(p.from, p.to)).toBe('b');
    // still drawn
    expect(parseC4(code).diagram.edges).toHaveLength(1);
  });

  it('errors on an alias that is never defined, a duplicate, and a missing alias', () => {
    expect(c4Problems('C4Context\nPerson(a, "A")\nRel(a, nobody)')[0]).toMatchObject({ severity: 'error', word: 'nobody' });
    expect(c4Problems('C4Context\nPerson(a, "A")\nSystem(a, "B")')[0]).toMatchObject({ severity: 'error', line: 3 });
    expect(c4Problems('C4Context\nPerson(a)')[0]).toMatchObject({ severity: 'error', word: 'Person' });
    expect(c4Problems('C4Context\nRel(a)')[0]).toMatchObject({ severity: 'error', word: 'Rel' });
    expect(c4Problems('C4Context\nthis is not C4')[0]).toMatchObject({ severity: 'error', line: 2 });
    expect(parseC4('C4Context\nPerson(a, "A")\nRel(a, nobody)').diagram.errors).toHaveLength(1);
  });
});
