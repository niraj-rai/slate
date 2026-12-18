/** Short syntax reference for the diagram language (shown in the code panel and given to the AI). */
export const REFERENCE = `flowchart | sequence | erd | swimlane  (first line)
title My system
direction right | down | left | up
style clean | sketch
edges straight | elbow | curved

Node [icon: server, color: blue]
Node [shape: cylinder | diamond | ellipse | sticky]
Node [label: "Display text"]

group Backend [color: green] {
  Service A [icon: docker]
}

A > B            arrow
A < B            reverse
A <> B           both ways
A - B            line
A -- B / A --> B dashed
A > B, C: label  fan-out with label
A > B: label [color: red]  coloured edge
A > B > C        chain

animation:
Node [animate: pulse | glow | blink | spin]
A > B: [animate: flow | dots]  moving edge
animate auto     every arrow and line moves
  speed: slow | fast   reverse: true
Node [enter: fade | draw | slide]  appears
  on a click when presenting (order: 2)

erd: table [color: blue] { id uuid pk }
     users.id < orders.user_id  (1 to many)

legend: what colours, shapes and lines mean
legend auto      made from the diagram
legend [title: Key, layout: horizontal] {
  Service [shape: rectangle, color: blue]: what it is
  Async [line: dashed, arrow: yes]
  Alert [icon: bell, color: red]
  Critical [color: red]      colour swatch
}  (detail: compact, box: off, position: bottom)

swimlane: lane Sales [color: green] { Quote }
          phases Plan, Build, Ship   (optional)
          Quote [phase: Plan]  direction right | down

colors: blue green red orange yellow
        purple pink teal gray  or #hex
icons:  any Lucide name (server, database,
        cloud, lock…) or brand slug
        (docker, postgresql, react, redis…)
cloud:  aws-lambda  aws-s3  aws-dynamodb …
        azure-functions  azure-aks  azure-sql …
        gcp-run  gcp-bigquery  gcp-pubsub …
        aws / azure / gcp  → provider logo

MERMAID: paste Mermaid code (flowchart LR,
graph TD, sequenceDiagram, erDiagram,
classDiagram, stateDiagram-v2) and it is
converted to editable shapes. Other Mermaid
types (gantt, pie, mindmap…) become an image.`;
