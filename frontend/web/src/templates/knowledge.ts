/*
 * Knowledge graphs: a generic graph with its ontology, an enterprise graph, GraphRAG, and graphs for
 * IT operations, products, production incidents, agentic AIOps and predictive remediation.
 * Each is diagram code: entities are boxes, relations are labelled arrows, written in reading order.
 */

/* ---------- knowledge graph ---------- */

export const KNOWLEDGE_GRAPH = `// Knowledge graph: entities joined by named relations, typed by an ontology
title Knowledge graph
subtitle Entities joined by named relations. The ontology says which kinds of entity and relation exist.
direction right

Person class [shape: ellipse, color: purple, label: "Person\\n(class)"]
Organization class [shape: ellipse, color: purple, label: "Organization\\n(class)"]
Product class [shape: ellipse, color: purple, label: "Product\\n(class)"]
City class [shape: ellipse, color: purple, label: "City\\n(class)"]
Maria [icon: user, color: blue, label: "Maria Lopez\\nrole: engineer"]
Acme [icon: building-2, color: blue, label: "Acme Corp\\nfounded: 2009"]
Acme Group [icon: building, color: blue]
Widget [icon: package, color: blue, label: "Widget X\\nversion: 3.2"]
Berlin [icon: map-pin, color: blue, label: "Berlin\\npopulation: 3.7 M"]
Note [shape: sticky, label: "Every solid arrow is a triple: subject → relation → object. Maria → works for → Acme Corp."]

Person class <-- Maria: is a [color: purple]
Maria > Acme: works for
Organization class <-- Acme: is a [color: purple]
Acme > Acme Group: subsidiary of
Acme > Widget: makes
Acme > Berlin: located in
Widget --> Product class: is a [color: purple]
Berlin --> City class: is a [color: purple]

legend [title: Key] {
  Class [shape: ellipse, color: purple]: a kind of thing, from the ontology
  Entity [color: blue]: one real thing, with its properties
  Type [line: dashed, arrow: yes, color: purple]: is a
}
`;

/* ---------- enterprise knowledge graph ---------- */

export const ENTERPRISE_KG = `// Enterprise knowledge graph: people, systems, assets, products and documents in one graph
title Enterprise knowledge graph
subtitle One graph of who owns what, what runs where, and where the knowledge about it is written down.
direction right

group People [color: orange] {
  Team [icon: users, color: orange, label: "Team\\nPayments squad"]
  Owner [icon: user, color: orange, label: "Owner\\nPriya Shah"]
  Contact [icon: phone, color: orange, label: "On-call contact\\nphone · Slack · email"]
}
group Products [color: purple] {
  Product [icon: package, color: purple, label: "Product\\nOnline checkout"]
  Customer [icon: users, color: purple, label: "Customer segment\\nretail merchants"]
}
group Applications [color: blue] {
  Application [icon: app-window, color: blue, label: "Application\\nPayments platform"]
  Service [icon: server, color: blue, label: "Service\\nPayments API"]
  Component [icon: puzzle, color: blue, label: "Component\\nfraud scorer"]
}
group CMDB [color: teal] {
  CI [icon: database, color: teal, label: "Configuration item\\npay-db-01"]
  Asset [icon: hard-drive, color: teal, label: "Asset\\nrack server · lease to 2027"]
  Location [icon: map-pin, color: teal, label: "Location\\nFrankfurt DC"]
}
group Knowledge [color: green] {
  Runbook [icon: book-open, color: green, label: "Runbook\\nfail over the database"]
  Article [icon: file-text, color: green, label: "Knowledge article\\nrefund errors"]
  Policy [icon: shield, color: green, label: "Policy\\nPCI DSS"]
}

Team > Owner: led by
Owner > Contact: reached at
Team > Application: owns
Customer > Product: buys
Product > Application: built on
Application > Service: consists of
Service > Component: contains
Component > CI: runs on
CI > Asset: hosted on
Asset > Location: sits in
Runbook > CI: fixes
Article > Service: explains
Policy > Application: governs
`;

/* ---------- GraphRAG ---------- */

export const GRAPH_RAG = `// GraphRAG: retrieval-augmented generation over a knowledge graph
title GraphRAG: answers from a knowledge graph
subtitle 1 connect sources · 2 chunk · 3 extract · 4 resolve · 5 embed · then retrieve with the right strategy, answer with citations, and evaluate every change.
direction right

group Knowledge and data sources [color: gray] {
  Docs [icon: book-open, label: "Docs and wikis\\nConfluence · SharePoint"]
  Tickets [icon: ticket, label: "Tickets\\nincidents · changes · requests"]
  CMDB [icon: database, label: "CMDB and asset inventory"]
  Product data [icon: package, label: "Product catalogue\\nand release notes"]
  Code [icon: git-branch, label: "Code, APIs and\\nservice catalogue"]
  Chat [icon: messages-square, label: "Chat and email\\nthreads"]
}
group Ingest steps [color: purple] {
  Connect [icon: plug, label: "1 Connect and sync\\nconnectors · change feeds"]
  Chunk [icon: scissors, label: "2 Clean and chunk\\nstrip noise · keep sections"]
  Extract [icon: sparkles, color: purple, label: "3 Extract\\nLLM: entities + relations"]
  Resolve [icon: merge, color: purple, label: "4 Resolve entities\\nmerge duplicates\\nmap to the ontology"]
  Embed [icon: binary, label: "5 Embed\\nchunks and entities"]
}
Ontology [shape: sticky, label: "Ontology: Service, Component, CI, Incident, Change, Runbook, Person, Product… and the relations allowed between them."]
group Stores [color: blue] {
  Graph DB [shape: cylinder, color: blue, icon: network, label: "Graph store\\nentities · relations"]
  Summaries [shape: cylinder, color: blue, label: "Community\\nsummaries"]
  Vector index [shape: cylinder, color: blue, label: "Vector index\\nchunks · entities"]
}
User [icon: user]
Planner [icon: route, color: yellow, label: "Query planner\\npicks a strategy"]
group Retrieval strategies [color: yellow] {
  Global [icon: globe, label: "Global search\\ncommunity summaries"]
  Local [icon: git-fork, label: "Local search\\nentity + 1–2 hop neighbours"]
  Text to query [icon: code, label: "Text to Cypher / SPARQL\\nexact facts and counts"]
  Hybrid [icon: search, label: "Hybrid\\nvector + keyword + graph"]
}
group Answer [color: green] {
  Context [icon: layers, label: "Context builder\\nrerank · subgraph + passages"]
  LLM [icon: claude, color: orange]
  Cited answer [icon: message-square-quote, color: green, label: "Answer\\nwith citations"]
}
group Evaluation pipeline [color: red] {
  Golden set [icon: list-checks, color: red, label: "Golden Q&A set\\nreal questions + expected facts"]
  Run eval [icon: play, color: red, label: "Run the pipeline\\non every change\\n+ sampled live answers"]
  Metrics [icon: gauge, color: red, label: "Metrics\\nrecall@k · context precision\\nfaithfulness · citation accuracy\\nextraction precision"]
  Judge [icon: scale, color: red, label: "LLM judge +\\nhuman review"]
  Gate [shape: diamond, color: yellow, label: "Better than\\nbaseline?"]
  Release [icon: rocket, color: green]
  Tune [icon: sliders-horizontal, color: red, label: "Tune steps 2–4\\nprompts · ontology · chunking\\nand the strategies"]
}

Docs > Connect
Tickets > Connect
CMDB > Connect
Product data > Connect
Code > Connect
Chat > Connect
Connect > Chunk > Extract > Resolve
Chunk > Embed
Resolve > Graph DB: upsert
Embed > Vector index: upsert
Graph DB > Summaries: cluster + summarise
User > Planner: question
Planner > Global, Local, Text to query, Hybrid
Summaries > Global
Graph DB > Local: traverse
Graph DB > Text to query: query
Vector index > Hybrid: similar
Global > Context
Local > Context
Text to query > Context
Hybrid > Context
Context > LLM > Cited answer
Golden set > Run eval > Metrics > Judge > Gate
Gate > Release: yes
Gate > Tune: no
`;

/* ---------- IT operations knowledge graph ---------- */

export const ITOPS_KG = `// IT operations knowledge graph: the CMDB joined to incidents, changes, problems, runbooks and people
title IT operations knowledge graph
subtitle The service map from the CMDB, linked to the tickets, fixes and people around it.
direction right

group Service map [color: blue] {
  Business service [icon: briefcase, color: blue, label: "Business service\\nonline banking"]
  Application [icon: app-window, color: blue, label: "Application\\nmobile banking app"]
  Component [icon: puzzle, color: blue, label: "Component\\nlogin service"]
  CI [icon: server, color: teal, label: "Configuration item\\nk8s cluster prod-eu"]
  Asset [icon: hard-drive, color: teal, label: "Asset\\nnode pool · vendor contract"]
}
group Tickets [color: red] {
  Incident [icon: siren, color: red, label: "Incident\\nINC-4821 logins fail"]
  Change [icon: git-pull-request, color: orange, label: "Change\\nCHG-1190 TLS cert rotation"]
  Problem [icon: bug, color: red, label: "Problem\\nPRB-77 expired certificates"]
}
group Knowledge [color: green] {
  Runbook [icon: book-open, color: green, label: "Runbook\\nrenew and reload certs"]
  Article [icon: file-text, color: green, label: "Knowledge article\\nKB-305 login errors"]
}
group People [color: orange] {
  Owner team [icon: users, color: orange, label: "Owner team\\nIdentity platform"]
  On-call [icon: phone, color: orange, label: "On-call\\nprimary · secondary · pager"]
}

Business service > Application: supported by
Application > Component: made of
Component > CI: runs on
CI > Asset: uses
Incident > Component: affects
Change > CI: modified
Incident --> Change: caused by? [color: orange]
Problem > Incident: root cause of
Runbook > Problem: fixes
Article > Problem: workaround for
Owner team > Application: owns
Owner team > On-call: escalate to
`;

/* ---------- product knowledge graph ---------- */

export const PRODUCT_KG = `// Product knowledge graph: products, features, releases, docs, support and customers
title Product knowledge graph
subtitle What each product can do, in which version, where it is documented, and what customers ask about it.
direction right

group Customers [color: blue] {
  Customer [icon: building-2, color: blue, label: "Customer\\nNorthwind Ltd"]
  Ticket [icon: ticket, color: blue, label: "Support ticket\\nrestore timed out"]
}
group Catalogue [color: purple] {
  Product [icon: package, color: purple, label: "Product\\nCloud Backup"]
  Plan [icon: tag, color: purple, label: "Plan\\nBusiness tier"]
  Feature [icon: sparkles, color: purple, label: "Feature\\nPoint-in-time restore"]
  Release [icon: git-branch, color: purple, label: "Version\\n4.2 · March"]
}
group Knowledge [color: green] {
  Docs [icon: book-open, color: green, label: "Docs page\\nRestore a snapshot"]
  FAQ [icon: circle-help, color: green, label: "FAQ\\nHow far back can I restore?"]
  Known issue [icon: triangle-alert, color: red, label: "Known issue\\nslow restores over 1 TB"]
}
Expert [icon: user, color: orange, label: "Product expert\\nsupport contact"]

Customer > Plan: subscribes to
Customer > Ticket: raised
Expert > Product: knows
Product > Plan: sold as
Plan > Feature: includes
Ticket > Feature: about
Feature > Release: shipped in
Feature > Docs: documented in
Feature > FAQ: asked about in
Release > Known issue: has
`;

/* ---------- production incident knowledge graph ---------- */

export const INCIDENT_KG = `// Production incident knowledge graph: one incident and everything connected to it
title Production incident knowledge graph
subtitle Alerts, affected services, recent changes, cause, fix and people, all joined to the incident.
direction right

group Signals [color: yellow] {
  Latency alert [icon: bell, color: yellow, label: "Alert\\np99 latency over 2 s"]
  Error alert [icon: bell, color: yellow, label: "Alert\\n5xx rate 8%"]
}
group Responders [color: orange] {
  Commander [icon: user, color: orange, label: "Incident commander\\nAlex Kim"]
  On-call SRE [icon: phone, color: orange, label: "On-call SRE\\npager · #inc-9012"]
}
Incident [icon: siren, color: red, label: "Incident INC-9012\\nSEV-1 · checkout failing"]
group Cause and fix [color: red] {
  Root cause [icon: search-check, color: red, label: "Root cause\\nconnection pool too small"]
  Deploy [icon: git-commit-horizontal, color: orange, label: "Change\\ndeploy payments v2.3.1\\n4 min before the alerts"]
  Runbook [icon: book-open, color: green, label: "Runbook\\nroll back a deploy"]
  Postmortem [icon: file-text, color: green, label: "Postmortem\\nand action items"]
}
group Blast radius [color: blue] {
  Checkout [icon: shopping-cart, color: blue, label: "Service\\nCheckout"]
  Customers [icon: users, color: gray, label: "Customers\\n~12% of orders"]
  Payments [icon: credit-card, color: blue, label: "Service\\nPayments API"]
  Database [shape: cylinder, color: blue, label: "Database\\npay-db (primary)"]
}

Latency alert > Incident: triggered
Error alert > Incident: triggered
Commander > Incident: leads
On-call SRE > Incident: responds to
Incident > Checkout: impacts
Checkout > Customers: serves
Checkout > Payments: depends on
Payments > Database: reads / writes
Incident > Root cause: caused by
Root cause > Deploy: introduced by
Deploy > Payments: changed
Incident > Runbook: mitigated by
Incident > Postmortem: documented in
`;

/* ---------- agentic AIOps incident graph ---------- */

export const AIOPS_AGENTS = `// Agentic AIOps: agents detect, correlate, diagnose and fix incidents, reading and writing a shared knowledge graph
title Agentic AIOps incident response
subtitle Specialist agents share one knowledge graph; a person approves any change to production, and an evaluation pipeline gates every agent change.
direction right

group Telemetry [color: gray] {
  Metrics [icon: chart-line]
  Logs [icon: scroll-text]
  Traces [icon: waypoints]
  Events [icon: calendar-clock, label: "Change events"]
}
Knowledge graph [shape: cylinder, color: blue, icon: network, label: "Knowledge graph\\ntopology · changes\\npast incidents · runbooks"]
group Agents [color: purple] {
  Detect [icon: bot, color: purple, label: "Detection agent\\nfinds anomalies"]
  Correlate [icon: bot, color: purple, label: "Correlation agent\\ngroups alerts into one incident"]
  Comms [icon: bot, color: purple, label: "Comms agent\\nstatus page + Slack"]
  Diagnose [icon: bot, color: purple, label: "Diagnosis agent\\nranks likely root causes"]
  Remediate [icon: bot, color: purple, label: "Remediation agent\\nproposes a fix"]
}
Approve? [shape: diamond, color: yellow, label: "Human approves?"]
Automation [icon: play, color: green, label: "Automation\\nrun the runbook"]
On-call [icon: user, color: orange, label: "On-call engineer"]
Verify [icon: circle-check, color: green, label: "Verify\\nsignals back to normal"]
group Evaluation pipeline [color: red] {
  Replay set [icon: list-checks, color: red, label: "Replay set\\npast incidents with known\\ncause and fix"]
  Eval run [icon: play, color: red, label: "Replay through the agents\\nafter each prompt, model\\nor tool change\\n+ shadow mode on live incidents"]
  Scores [icon: gauge, color: red, label: "Metrics\\nroot-cause accuracy\\ntime to detect · false alerts\\nfix success · safety"]
  Review [icon: scale, color: red, label: "LLM judge +\\nSRE review"]
  Gate [shape: diamond, color: yellow, label: "Better than\\nbaseline?"]
  Promote [icon: rocket, color: green, label: "Promote agents"]
  Tune [icon: sliders-horizontal, color: red, label: "Tune prompts, tools\\nand autonomy limits"]
}

Metrics > Detect
Logs > Detect
Traces > Detect
Events > Correlate
Knowledge graph <> Correlate: topology
Knowledge graph <> Diagnose: similar incidents
Knowledge graph <> Remediate: runbooks
Detect > Correlate: alerts
Correlate --> Comms: updates
Correlate > Diagnose: incident
Diagnose > Remediate: likely cause
Remediate > Approve?: plan + risk
Approve? > Automation: yes
Approve? > On-call: no: hand over
Automation > Verify
Knowledge graph <-- Verify: outcome [color: green]
Replay set > Eval run > Scores > Review > Gate
Gate > Promote: yes
Gate > Tune: no
`;

/* ---------- predictive and remediation knowledge graph ---------- */

export const PREDICTIVE_KG = `// Predictive remediation: signals become a predicted failure, a fix, and an outcome that teaches the graph
title Predictive remediation knowledge graph
subtitle Fix it before it breaks: every prediction, action and outcome is written back so the next one is better.
direction right

group Signals [color: gray] {
  Trend [icon: trending-up, label: "Metric trend\\ndisk 2%/hour"]
  Log pattern [icon: scroll-text, label: "Log pattern\\nretry storms"]
  Capacity [icon: gauge, label: "Capacity\\nheadroom 9%"]
}
Anomaly [icon: activity, color: yellow, label: "Anomaly\\ndisk filling on db-03"]
Prediction [icon: crystal-ball, color: orange, label: "Predicted failure\\ndisk full in 6 h · 87%"]
Impact [icon: network, color: blue, label: "Impact from the graph\\norders DB → checkout"]
Recommendation [icon: lightbulb, color: purple, label: "Recommended fix\\nrotate logs + expand volume"]
Safe? [shape: diamond, color: yellow, label: "Low risk and\\ntested before?"]
Auto [icon: play, color: green, label: "Automation\\nrunbook runs itself"]
Change [icon: git-pull-request, color: orange, label: "Change request\\nengineer approves"]
Outcome [icon: circle-check, color: green, label: "Outcome\\nfailure avoided?"]
Knowledge graph [shape: cylinder, color: blue, icon: database, label: "Knowledge graph\\nCIs · history · runbooks · outcomes"]

Trend > Anomaly
Log pattern > Anomaly
Capacity > Anomaly
Anomaly > Prediction: model
Prediction > Impact
Impact > Recommendation
Recommendation > Safe?
Safe? > Auto: yes
Safe? > Change: no
Auto > Outcome
Change > Outcome
Knowledge graph --> Impact: dependencies
Knowledge graph --> Recommendation: runbooks that worked
Outcome > Knowledge graph: learn [color: green]
`;
