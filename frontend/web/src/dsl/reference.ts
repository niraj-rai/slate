/** Short syntax reference for the diagram language (shown in the code panel and given to the AI). */
export const REFERENCE = `flowchart | sequence | erd | swimlane  (first line)
title My system
subtitle One line under the title
direction right | down | left | up
style clean | sketch
edges straight | elbow | curved

Node [icon: server, color: blue]
Node [shape: cylinder | diamond | ellipse | sticky]
Node [label: "Display text"]
Node [label: "Name\\nsecond line"]  \\n breaks a line
Node [shape: circle | start | end]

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
classDiagram, stateDiagram-v2, mindmap,
timeline, kanban, gantt, journey,
quadrantChart, requirementDiagram,
block-beta, architecture-beta) and it is
converted to editable shapes. Other Mermaid
types (pie, gitGraph, sankey, xychart…)
become an image.

C4: the C4-PlantUML macros, as in Mermaid's
C4Context / C4Container / C4Component /
C4Dynamic / C4Deployment (first line), or in
@startuml … @enduml (!include lines skipped).
Drawn as editable shapes, laid out top-down.
title Online shop
Person(alias, "Name", "Description")  also Person_Ext
System(alias, "Name", "Description")  System_Ext
  SystemDb SystemQueue (and _Ext)
Container(alias, "Name", "Tech", "Description")
  ContainerDb ContainerQueue (and _Ext)
Component(alias, "Name", "Tech", "Description")
  ComponentDb ComponentQueue (and _Ext)
Enterprise_Boundary / System_Boundary /
Container_Boundary / Boundary(alias, "Name", "type")
Deployment_Node / Node(alias, "Name", "type") {
  …elements and nested boundaries…
}
Rel(from, to, "Label", "Tech")  dashed arrow
BiRel  both ways   Rel_Back  points back
Rel_U / Rel_D / Rel_L / Rel_R  place the target
  above / below / left / right
RelIndex(1, from, to, "Label")  numbered step
LAYOUT_LEFT_RIGHT()  flows across
Define each alias before a Rel uses it.
Styling macros (UpdateElementStyle, AddRelTag,
SHOW_LEGEND()…) are accepted and ignored.`;
