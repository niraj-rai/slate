import { C4_SAMPLES } from './c4-samples';

export const SAMPLE_CODE = {
  architecture: `// Architecture diagram — edit me and press Apply (or enable Auto)
title Online Store
direction right

User [icon: user, color: blue]
Web App [icon: react, color: blue]

group Edge [color: gray] {
  CDN [icon: cloudflare]
  API Gateway [icon: webhook]
}

group Services [color: green] {
  Auth Service [icon: lock]
  Orders Service [icon: server]
  Payments [icon: stripe]
}

group Data [color: purple] {
  Postgres [icon: postgresql, shape: cylinder]
  Redis [icon: redis, shape: cylinder]
  Kafka [icon: apachekafka]
}

User > Web App: HTTPS
Web App > CDN
CDN > API Gateway
API Gateway > Orders Service, Auth Service
Orders Service > Payments: charge
Orders Service <> Postgres: SQL
Auth Service > Redis: sessions
Orders Service --> Kafka: order.created
`,
  flowchart: `// Flowchart
flowchart
direction down

Start [shape: ellipse, color: green]
Receive request
Valid? [shape: diamond, color: orange]
Process order [icon: cog]
Return error [color: red]
Done [shape: ellipse, color: green]

Start > Receive request > Valid?
Valid? > Process order: yes
Valid? > Return error: no
Process order > Done
Return error > Done
`,
  sequence: `// Sequence diagram
sequence

Browser [icon: app-window]
API [icon: server]
Auth [icon: lock]
DB [icon: database]

Browser > API: POST /login
API > Auth: verify(credentials)
Auth > DB: SELECT user
DB --> Auth: user row
Auth --> API: JWT
API --> Browser: 200 OK + token
Browser > Browser: store token
`,
  erd: `// Entity relationship diagram
erd

users [icon: user, color: blue] {
  id uuid pk
  email string
  name string
  created_at timestamp
}

orders [icon: shopping-cart, color: green] {
  id uuid pk
  user_id uuid fk
  total decimal
  status string
}

order_items [color: orange] {
  id uuid pk
  order_id uuid fk
  product_id uuid fk
  qty int
}

products [icon: package, color: purple] {
  id uuid pk
  name string
  price decimal
}

users.id < orders.user_id
orders.id < order_items.order_id
products.id < order_items.product_id
`,
  swimlane: `swimlane
// Swimlane diagram: each lane is a team, steps follow the arrows
title Order fulfilment
direction right

lane Customer [color: blue] {
  Place order [shape: oval]
  Receive parcel [shape: oval]
}
lane Sales [color: green] {
  Check order
  In stock? [shape: diamond]
  Back-order
}
lane Warehouse [color: orange] {
  Pick and pack
  Ship
}
lane Finance [color: purple] {
  Send invoice
}

Place order > Check order > In stock?
In stock? > Pick and pack: yes
In stock? > Back-order: no
Back-order --> Check order: restocked
Pick and pack > Ship > Receive parcel
Ship > Send invoice
`,
  crossFunctional: `swimlane
// Cross-functional flowchart: lanes for teams, phases for stages
title Feature delivery
direction right
phases Discover, Build, Release

lane Product [color: purple] {
  Customer request [shape: oval, phase: Discover]
  Write spec [phase: Discover]
  Accept feature [phase: Release]
}
lane Design [color: pink] {
  Prototype [phase: Discover]
  Design review [shape: diamond, phase: Build]
}
lane Engineering [color: blue] {
  Implement [phase: Build]
  Code review [phase: Build]
  Deploy [phase: Release]
}
lane QA [color: green] {
  Test [phase: Build]
  Done [shape: end, phase: Release]
}

Customer request > Write spec > Prototype > Design review
Design review > Implement: approved
Design review --> Prototype: changes
Implement > Code review > Test > Deploy > Accept feature > Done
`,
  aws: `// AWS serverless architecture
title Serverless Orders on AWS
direction right

User [icon: user]
group AWS Cloud [color: orange] {
  CloudFront [icon: aws-cloudfront]
  API Gateway [icon: aws-api-gateway]
  Cognito [icon: aws-cognito]
  Orders Function [icon: aws-lambda]
  Orders Table [icon: aws-dynamodb]
  Events [icon: aws-eventbridge]
  Notify Queue [icon: aws-sqs]
  Assets Bucket [icon: aws-s3]
}

User > CloudFront > API Gateway
CloudFront > Assets Bucket
API Gateway > Cognito: authorize
API Gateway > Orders Function
Orders Function <> Orders Table
Orders Function --> Events: order.created
Events > Notify Queue
`,
  azure: `// Azure web application
title Web App on Azure
direction right

User [icon: user]
group Azure [color: blue] {
  Front Door [icon: azure-frontdoor]
  App Service [icon: azure-appservice]
  Functions [icon: azure-functions]
  Service Bus [icon: azure-servicebus]
  SQL Database [icon: azure-sql]
  Cosmos DB [icon: azure-cosmos]
  Key Vault [icon: azure-keyvault]
}

User > Front Door > App Service
App Service > SQL Database
App Service > Key Vault: secrets
App Service --> Service Bus: jobs
Service Bus > Functions
Functions > Cosmos DB
`,
  gcp: `// Google Cloud data pipeline
title Analytics on Google Cloud
direction right

App [icon: smartphone]
group Google Cloud [color: blue] {
  Load Balancer [icon: gcp-lb]
  Cloud Run [icon: gcp-run]
  Pub/Sub [icon: gcp-pubsub]
  Dataflow [icon: gcp-dataflow]
  BigQuery [icon: gcp-bigquery]
  Cloud SQL [icon: gcp-sql]
  Cloud Storage [icon: gcp-gcs]
}

App > Load Balancer > Cloud Run
Cloud Run > Cloud SQL
Cloud Run --> Pub/Sub: events
Pub/Sub > Dataflow > BigQuery
Dataflow > Cloud Storage: archive
`,
  ...C4_SAMPLES,
  mermaidFlow: `flowchart LR
  %% Mermaid flowchart — converted into editable shapes
  user([User]) --> web[Web app]
  web --> api{{API Gateway}}
  api -->|auth| auth[Auth service]
  api --> orders[Orders service]
  subgraph data [Data layer]
    db[(Postgres)]
    cache[(Redis)]
  end
  orders --> db
  orders -.-> cache
`,
  mermaidSequence: `sequenceDiagram
  actor U as User
  participant W as Web
  participant A as API
  participant D as DB
  U->>W: Click "Buy"
  W->>A: POST /orders
  A->>D: INSERT order
  D-->>A: ok
  A--)W: 201 Created
  W-->>U: Show confirmation
`,
  mermaidClass: `classDiagram
  class Animal {
    +String name
    +int age
    +makeSound() void
  }
  class Dog {
    +fetch() void
  }
  class Cat {
    +scratch() void
  }
  Animal <|-- Dog
  Animal <|-- Cat
  Dog *-- Collar : has
  Cat o-- Toy
`,
  mermaidState: `stateDiagram-v2
  [*] --> Draft
  Draft --> Review : submit
  Review --> Draft : changes requested
  Review --> Published : approve
  Published --> Archived : archive
  Archived --> [*]
`,
  mermaidGantt: `gantt
  title Website relaunch
  dateFormat YYYY-MM-DD
  section Design
    Research       :done, research, 2027-03-01, 1w
    Wireframes     :active, wires, after research, 1w
  section Build
    Back end       :crit, back, after wires, 3w
    Front end      :front, after wires, 2w
  section Launch
    Testing        :test, after back front, 1w
    Go live        :milestone, after test, 0d
`,
  mermaidJourney: `journey
  title Buying a coffee
  section Order
    Find a café: 3: Me
    Queue: 2: Me
    Order: 4: Me, Barista
  section Enjoy
    Find a seat: 3: Me
    Drink: 5: Me
`,
  mermaidArchitecture: `architecture-beta
  group api(cloud)[Shop API]
  service web(internet)[Web] in api
  service app(server)[App] in api
  service db(database)[Orders] in api
  service files(disk)[Files]
  web:R --> L:app
  app:R --> L:db
  app:B --> T:files
`,
};

export type SampleKey = keyof typeof SAMPLE_CODE;
