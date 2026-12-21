/**
 * Help's Diagram code tab: the diagram language, one section per kind of diagram, then the parts every
 * kind shares. Each section has a short description, an example that draws without errors (see
 * syntax.test.ts) and a few lines of syntax with what each does. The syntax itself is never
 * translated; its text is `help.syn.<id>.*`.
 *
 * To add a kind of diagram: add a section here and its `help.syn.<id>.name`, `.desc` and row keys in
 * every locale.
 */
import type { TKey } from '../i18n';
import type { GuideId } from './guide';

export interface SyntaxSection {
  id: string;
  group: 'types' | 'mermaid' | 'shared';
  /** What the example looks like in the code panel. */
  code: string;
  /** Lines of syntax and what each does (`help.syn.<id>.<key>`). */
  rows: [syntax: string, key: string][];
  /** The Diagram guide's entry for this kind, if it has one. */
  guide?: GuideId;
  /** The example is drawn as a picture, not as shapes you can edit. */
  picture?: boolean;
}

export const SYNTAX: SyntaxSection[] = [
  {
    id: 'flowchart',
    group: 'types',
    guide: 'flowchart',
    code: `flowchart
direction down
// one step per line; [options] change its shape and colour
Start [shape: start]
Check order
In stock? [shape: diamond, color: orange]
Ship it [color: green]
Refund [color: red]
End [shape: end]

Start > Check order > In stock?
In stock? > Ship it: yes
In stock? > Refund: no
Ship it, Refund > End`,
    rows: [
      ['A > B', 'arrow'],
      ['A > B: label', 'label'],
      ['A > B > C', 'chain'],
      ['A > B, C', 'fan'],
      ['A <> B', 'both'],
      ['A - B', 'line'],
      ['A --> B', 'dashed'],
      ['[shape: diamond]', 'shape'],
    ],
  },
  {
    id: 'architecture',
    group: 'types',
    guide: 'architecture',
    code: `// no first line: the architecture style
title Web app
direction right

Browser [icon: app-window]
group Backend [color: green] {
  API [icon: server]
  Worker [icon: cog]
}
Database [icon: postgresql, shape: cylinder]

Browser > API: HTTPS
API > Database
API --> Worker: jobs`,
    rows: [
      ['Name [icon: server]', 'icon'],
      ['group Name { … }', 'group'],
      ['[label: "Shown text"]', 'labelAttr'],
      ['A --> B: async', 'async'],
    ],
  },
  {
    id: 'cloud',
    group: 'types',
    guide: 'architecture',
    code: `title Serverless API
direction right

group AWS [icon: aws, color: orange] {
  Gateway [icon: aws-api-gateway]
  Function [icon: aws-lambda]
  Table [icon: aws-dynamodb]
  Files [icon: aws-s3]
}

Gateway > Function
Function > Table
Function > Files`,
    rows: [
      ['aws-lambda  aws-s3  aws-dynamodb', 'aws'],
      ['azure-functions  azure-aks  azure-sql', 'azure'],
      ['gcp-run  gcp-bigquery  gcp-pubsub', 'gcp'],
      ['[icon: aws]', 'provider'],
    ],
  },
  {
    id: 'sequence',
    group: 'types',
    guide: 'sequence',
    code: `sequence

Browser [icon: app-window]
API [icon: server]
DB [icon: database]

Browser > API: POST /login
API > DB: find user
DB --> API: user row
API --> Browser: 200 OK
Browser > Browser: save token`,
    rows: [
      ['A > B: message', 'call'],
      ['B --> A: reply', 'reply'],
      ['A > A: note', 'self'],
      ['Name [icon: server]', 'participant'],
    ],
  },
  {
    id: 'erd',
    group: 'types',
    guide: 'erd',
    code: `erd

users [color: blue] {
  id uuid pk
  email string
}
orders [color: green] {
  id uuid pk
  user_id uuid fk
  total decimal
}

users.id < orders.user_id`,
    rows: [
      ['table { id uuid pk }', 'table'],
      ['field type pk | fk', 'field'],
      ['a.id < b.a_id', 'oneMany'],
      ['a.id - b.a_id', 'oneOne'],
    ],
  },
  {
    id: 'swimlane',
    group: 'types',
    guide: 'swimlane',
    code: `swimlane
direction right
phases Plan, Build

lane Sales [color: blue] {
  Quote [phase: Plan]
}
lane Studio [color: green] {
  Design [phase: Plan]
  Make [phase: Build]
}

Quote > Design > Make`,
    rows: [
      ['lane Name { … }', 'lane'],
      ['phases A, B, C', 'phases'],
      ['Step [phase: A]', 'phase'],
    ],
  },
  {
    id: 'class',
    group: 'mermaid',
    guide: 'class',
    code: `classDiagram
  class Animal {
    +String name
    +move() void
  }
  Animal <|-- Dog
  Dog *-- Collar : has
  Dog o-- Toy`,
    rows: [
      ['A <|-- B', 'inherit'],
      ['A *-- B', 'compose'],
      ['A o-- B', 'aggregate'],
      ['A ..> B', 'depend'],
    ],
  },
  {
    id: 'state',
    group: 'mermaid',
    guide: 'state',
    code: `stateDiagram-v2
  [*] --> Draft
  Draft --> Review : submit
  Review --> Draft : changes
  Review --> Published : approve
  Published --> [*]`,
    rows: [
      ['[*] --> A', 'start'],
      ['A --> B : event', 'transition'],
      ['A --> [*]', 'end'],
    ],
  },
  {
    id: 'mindmap',
    group: 'mermaid',
    guide: 'mindmap',
    code: `mindmap
  root((Launch))
    Marketing
      Campaign
      Press kit
    Product
      Release plan`,
    rows: [
      ['root((Idea))', 'root'],
      ['indent', 'indent'],
    ],
  },
  {
    id: 'timeline',
    group: 'mermaid',
    guide: 'timeline',
    code: `timeline
  title Project
  section Plan
    Jan : Kick-off
    Mar : Prototype
  section Ship
    Jun : Beta : 100 customers
    Sep : Launch`,
    rows: [
      ['section Name', 'section'],
      ['When : Event : Event', 'event'],
    ],
  },
  {
    id: 'kanban',
    group: 'mermaid',
    guide: 'kanban',
    code: `kanban
  todo[To do]
    t1[Design onboarding]
  doing[In progress]
    d1[Build sign-up]@{ assigned: 'Sam' }
  done[Done]
    x1[Project brief]`,
    rows: [
      ['col[Column]', 'column'],
      ['  id[Card]', 'card'],
      ["@{ assigned: 'Sam' }", 'meta'],
    ],
  },
  {
    id: 'gantt',
    group: 'mermaid',
    guide: 'gantt',
    code: `gantt
  title Launch plan
  dateFormat YYYY-MM-DD
  section Build
    Design   :done, design, 2027-03-01, 5d
    Develop  :crit, dev, after design, 2w
  section Ship
    Test     :test, after dev, 1w
    Release  :milestone, after test, 0d`,
    rows: [
      ['dateFormat YYYY-MM-DD', 'format'],
      ['Task :id, 2027-03-01, 5d', 'task'],
      ['Task :after id, 1w', 'after'],
      ['Task :milestone, 2027-04-01, 0d', 'milestone'],
      ['done · active · crit', 'tags'],
    ],
  },
  {
    id: 'journey',
    group: 'mermaid',
    guide: 'journey',
    code: `journey
  title Buying a coffee
  section Order
    Queue: 2: Me
    Order: 4: Me, Barista
  section Enjoy
    Drink: 5: Me`,
    rows: [
      ['section Name', 'section'],
      ['Task: 5: Me, Sam', 'task'],
    ],
  },
  {
    id: 'quadrant',
    group: 'mermaid',
    guide: 'matrix',
    code: `quadrantChart
  x-axis Low effort --> High effort
  y-axis Low value --> High value
  quadrant-1 Plan
  quadrant-2 Do now
  quadrant-3 Later
  quadrant-4 Skip
  Dark mode: [0.25, 0.8]
  Offline: [0.8, 0.65]`,
    rows: [
      ['x-axis Low --> High', 'axis'],
      ['quadrant-1 Name', 'quadrant'],
      ['Point: [0.3, 0.6]', 'point'],
    ],
  },
  {
    id: 'requirement',
    group: 'mermaid',
    code: `requirementDiagram
  requirement fast_search {
    id: 1
    text: Results in under a second.
    risk: medium
    verifymethod: test
  }
  element search_api {
    type: service
  }
  search_api - satisfies -> fast_search`,
    rows: [
      ['requirement name { … }', 'requirement'],
      ['element name { … }', 'element'],
      ['a - satisfies -> b', 'relation'],
    ],
  },
  {
    id: 'block',
    group: 'mermaid',
    code: `block-beta
  columns 3
  web["Web"] api["API"]:2
  block:data:3
    db[("Database")] cache(("Cache"))
  end
  web --> api
  api --> data`,
    rows: [
      ['columns 3', 'columns'],
      ['a["Label"]:2', 'wide'],
      ['block:id … end', 'nested'],
      ['a --> b', 'arrow'],
    ],
  },
  {
    id: 'archbeta',
    group: 'mermaid',
    guide: 'architecture',
    code: `architecture-beta
  group api(cloud)[API]
  service web(internet)[Web] in api
  service app(server)[App] in api
  service db(database)[Database] in api
  web:R --> L:app
  app:R --> L:db`,
    rows: [
      ['group id(cloud)[Name]', 'group'],
      ['service id(server)[Name] in group', 'service'],
      ['a:R --> L:b', 'edge'],
      ['junction id', 'junction'],
    ],
  },
  {
    id: 'c4',
    group: 'mermaid',
    guide: 'c4',
    code: `C4Container
  title Online shop
  Person(customer, "Customer", "Buys things")
  System_Boundary(shop, "Shop") {
    Container(web, "Web app", "React", "Catalogue and checkout")
    ContainerDb(db, "Database", "Postgres")
  }
  System_Ext(pay, "Payments", "Takes cards")
  Rel(customer, web, "Uses", "HTTPS")
  Rel_D(web, db, "Reads and writes", "SQL")
  Rel_R(web, pay, "Charges cards")`,
    rows: [
      ['Person(alias, "Name", "Description")', 'person'],
      ['System · System_Ext · SystemDb · SystemQueue', 'system'],
      ['Container(alias, "Name", "Tech", "Description")', 'container'],
      ['Component · ComponentDb · ComponentQueue_Ext', 'component'],
      ['System_Boundary(alias, "Name") { … }', 'boundary'],
      ['Rel(from, to, "Label", "Tech")', 'rel'],
      ['Rel_U · Rel_D · Rel_L · Rel_R · BiRel · Rel_Back', 'direction'],
      ['@startuml … @enduml', 'plantuml'],
    ],
  },
  {
    id: 'mermaid',
    group: 'mermaid',
    code: `flowchart LR
  %% Mermaid: converted to editable shapes
  user([User]) --> web[Web app]
  web -->|REST| api{{API}}
  api --> db[(Postgres)]`,
    rows: [
      ['flowchart LR · graph TD', 'flow'],
      ['sequenceDiagram · erDiagram', 'more'],
      ['pie · gitGraph · sankey · xychart', 'picture'],
    ],
  },
  {
    id: 'settings',
    group: 'shared',
    code: `title Checkout
direction right
style sketch
edges curved

Cart > Pay > Done`,
    rows: [
      ['title Text', 'title'],
      ['direction right | down | left | up', 'direction'],
      ['style clean | sketch', 'style'],
      ['edges straight | elbow | curved', 'edges'],
      ['// comment', 'comment'],
    ],
  },
  {
    id: 'animation',
    group: 'shared',
    code: `direction right
Client [icon: laptop, animate: pulse]
Server [icon: server, enter: fade]
Client > Server: [animate: flow]
Server --> Client: [animate: dots]`,
    rows: [
      ['Node [animate: pulse | glow | blink | spin]', 'node'],
      ['A > B: [animate: flow | dots]', 'edge'],
      ['animate auto', 'auto'],
      ['speed: slow | fast   reverse: true', 'speed'],
      ['Node [enter: fade | draw | slide]', 'enter'],
    ],
  },
  {
    id: 'legend',
    group: 'shared',
    code: `direction right
Web [color: blue]
Queue [shape: cylinder, color: orange]
Web --> Queue
legend [title: Key] {
  Service [shape: rectangle, color: blue]: Runs our code
  Queue [shape: cylinder, color: orange]: Holds work for later
  Async [line: dashed, arrow: yes]: Happens later
}`,
    rows: [
      ['legend auto', 'auto'],
      ['legend [title: Key] { … }', 'block'],
      ['Name [shape: diamond, color: red]: meaning', 'item'],
      ['Name [line: dashed, arrow: yes]', 'line'],
      ['Name [icon: bell]   Name [color: red]', 'icon'],
      ['[layout: horizontal, detail: compact, box: off]', 'layout'],
    ],
  },
  {
    id: 'colors',
    group: 'shared',
    code: `direction right
Idea [color: yellow]
Build [color: blue]
Test [color: purple]
Ship [color: #16a34a]
Idea > Build > Test > Ship: [color: green]`,
    rows: [
      ['blue green red orange yellow', 'named'],
      ['purple pink teal gray', 'named2'],
      ['[color: #16a34a]', 'hex'],
    ],
  },
  {
    id: 'icons',
    group: 'shared',
    code: `direction right
User [icon: user]
App [icon: react]
Cache [icon: redis]
Store [icon: postgresql]
User > App > Cache > Store`,
    rows: [
      ['[icon: server]', 'lucide'],
      ['[icon: docker]', 'brand'],
      ['[icon: aws-s3]', 'cloud'],
    ],
  },
];

export const SYNTAX_GROUPS: { id: SyntaxSection['group']; label: TKey }[] = [
  { id: 'types', label: 'help.synGroupTypes' },
  { id: 'mermaid', label: 'help.synGroupMermaid' },
  { id: 'shared', label: 'help.synGroupShared' },
];

/** A section's own text: `help.syn.<id>.<part>` (name, desc, or a row's key). */
export const synKey = (id: string, part: string) => `help.syn.${id}.${part}` as TKey;
