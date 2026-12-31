import type { StyleDefaults, XElement } from '../types';
import { SAMPLE_CODE } from '../dsl/samples';
import { STICKY, mk } from './kit';
import { androidApp, androidLandscape, androidTablet, desktopApp, ipadDashboard, ipadForm, iphoneApp, iphoneLandscape, mobileFlow, uiKit, webLanding } from './mockups';
import { BPMN, DECISION_TREE, fishbone, funnel, NETWORK, PDCA, pyramid, raci, sipoc, stakeholderMap, USER_FLOW, valueStream, venn } from './business';
import { ACTIVITY, COMMUNICATION, COMPONENT, compositeStructure, DEPLOYMENT, INTERACTION_OVERVIEW, objectDiagram, PACKAGE, profile, timing, USE_CASE } from './uml';
import { ATTENTION, cnn, DIFFUSION, EMBEDDINGS, FINE_TUNING, MOE, neuralNetwork, RLHF, rlLoop, rnnLstm, transformer } from './ml';
import { affinity, bcgMatrix, businessModelCanvas, causalLoop, CONCEPT_MAP, decisionMatrix, empathyMap, FAULT_TREE, fiveForces, flywheel, impactEffort, OKR_TREE, PERT, pestle, SERVICE_BLUEPRINT, SITEMAP, STORY_MAP } from './strategy';
import { AGENT_LOOP, AGENT_MEMORY, EVAL_LOOP, geneticAlgorithm, GUARDRAILS, HUMAN_IN_THE_LOOP, NEURO_SYMBOLIC, neuroevolution, PLANNER_EXECUTOR, ROUTER_HANDOFF } from './agents';
import { AI_DEBATE, ALIGNMENT, capabilityLevels, COGNITIVE_ARCHITECTURE, CONSTITUTIONAL, interpretability, riskManagement, selfImprovement, swissCheese, takeoff } from './agi';
import { AB_TESTING, AGENT_DATA_FLOW, BATCH_ETL, BATCH_VS_REALTIME, CATALOG_LINEAGE, CDC, CRISP_DM, DATA_MESH, DATA_OBSERVABILITY, DATA_SPLIT, DRIFT_RETRAINING, EMBEDDING_PIPELINE, EXPERIMENT_TRACKING, FEATURE_ENGINEERING, FEATURE_STORE, KAPPA_ARCH, LABELING_LOOP, LAMBDA_ARCH, LLM_EVAL_PIPELINE, LLM_FINETUNE_DATA, MEDALLION, ML_LIFECYCLE, MLOPS_PLATFORM, MODERN_DATA_STACK, NOTEBOOK_TO_PROD, ORCHESTRATION_DAG, PII_GUARDRAILS, RAG_INGESTION, REVERSE_ETL, SNOWFLAKE_SCHEMA, STREAMING, SYNTHETIC_DATA } from './data';
import { AIOPS_AGENTS, ENTERPRISE_KG, GRAPH_RAG, INCIDENT_KG, ITOPS_KG, KNOWLEDGE_GRAPH, PREDICTIVE_KG, PRODUCT_KG } from './knowledge';
import { CHEN_ER, DATA_PIPELINE, DFD, KUBERNETES, STAR_SCHEMA, THREAT_MODEL, ZERO_TRUST } from './arch';
import { GANTT, JOURNEY, ROADMAP } from './planning-code';
import { t, type TKey } from '../i18n';
import type { GuideId } from '../help/guide';

/** Category ids (English); shown through `categoryLabel`. */
export type TemplateCategory =
  | 'AI & agents'
  | 'Machine learning'
  | 'AGI & AI safety'
  | 'Data engineering'
  | 'AI data engineering'
  | 'Data science & ML'
  | 'Software architecture'
  | 'Flowcharts'
  | 'UML & data'
  | 'Process & business'
  | 'Planning & strategy'
  | 'Brainstorming'
  | 'Agile'
  | 'Wireframes & mockups'
  | 'Presentations';

export interface Template {
  id: string;
  /** In the current language. */
  readonly name: string;
  category: TemplateCategory;
  /** In the current language. */
  readonly description: string;
  /** Diagram code (our language or Mermaid); generated with auto-layout. */
  code?: string;
  /** Whiteboard templates build elements directly in the current style. */
  build?: (style: StyleDefaults) => XElement[];
  tags?: string;
  /** The knowledge center's entry for this kind of diagram, so Explain can describe a board made from it. */
  guide?: GuideId;
}

type TemplateDef = Omit<Template, 'name' | 'description'> & { nameKey: TKey; descriptionKey: TKey };

export const CATEGORIES: TemplateCategory[] = ['AI & agents', 'Machine learning', 'AGI & AI safety', 'Data engineering', 'AI data engineering', 'Data science & ML', 'Software architecture', 'Flowcharts', 'UML & data', 'Process & business', 'Planning & strategy', 'Brainstorming', 'Agile', 'Wireframes & mockups', 'Presentations'];

const CATEGORY_KEYS: Record<TemplateCategory, TKey> = {
  'AI & agents': 'templates.catAI',
  'Machine learning': 'templates.catML',
  'AGI & AI safety': 'templates.catAGI',
  'Data engineering': 'templates.catDataEng',
  'AI data engineering': 'templates.catAIData',
  'Data science & ML': 'templates.catDataScience',
  'Software architecture': 'templates.catArchitecture',
  Flowcharts: 'templates.catFlowcharts',
  'UML & data': 'templates.catUml',
  'Process & business': 'templates.catProcess',
  Brainstorming: 'templates.catBrainstorming',
  'Planning & strategy': 'templates.catPlanning',
  Agile: 'templates.catAgile',
  'Wireframes & mockups': 'templates.catWireframes',
  Presentations: 'templates.catPresentations',
};

/** A category's name in the current language. */
export const categoryLabel = (c: TemplateCategory) => t(CATEGORY_KEYS[c]);

/* ---------- whiteboard templates ---------- */


function retrospective(style: StyleDefaults): XElement[] {
  const h = mk(style);
  const cols: [string, string, string[]][] = [
    ['What went well 😊', STICKY.green, ['Shipped on time', 'Great pairing sessions']],
    ['What could be better 🤔', STICKY.red, ['Too many meetings', 'Flaky CI pipeline']],
    ['Action items 🚀', STICKY.blue, ['Fix flaky tests — Sam', 'No-meeting Wednesdays']],
  ];
  const out: XElement[] = [h.text(0, -70, 'Sprint retrospective', 32)];
  cols.forEach(([name, color, items], i) => {
    const x = i * 360;
    out.push(h.frame(x, 0, 340, 520, name));
    items.forEach((t, j) => out.push(h.sticky(x + 20 + (j % 2) * 160, 30 + Math.floor(j / 2) * 150, t, color, 140, 120)));
  });
  return out;
}

function swot(style: StyleDefaults): XElement[] {
  const h = mk(style);
  const q: [string, string, string][] = [
    ['Strengths', '#ebfbee', 'Internal advantages'],
    ['Weaknesses', '#fff5f5', 'Internal limitations'],
    ['Opportunities', '#e7f5ff', 'External chances'],
    ['Threats', '#fff9db', 'External risks'],
  ];
  const out: XElement[] = [h.text(0, -70, 'SWOT analysis', 32)];
  q.forEach(([name, bg, hint], i) => {
    const x = (i % 2) * 470;
    const y = Math.floor(i / 2) * 370;
    out.push(h.frame(x, y, 450, 350, name, bg));
    out.push(h.text(x + 20, y + 20, hint, 16, '#868e96'));
    out.push(h.sticky(x + 20, y + 60, 'Add a point…', STICKY.yellow, 150, 110));
  });
  return out;
}

function eisenhower(style: StyleDefaults): XElement[] {
  const h = mk(style);
  const q: [string, string, string][] = [
    ['Do first', '#ffc9c9', 'Urgent & important'],
    ['Schedule', '#d0ebff', 'Important, not urgent'],
    ['Delegate', '#fff3bf', 'Urgent, not important'],
    ['Eliminate', '#f1f3f5', 'Neither'],
  ];
  const out: XElement[] = [h.text(0, -110, 'Eisenhower matrix', 32), h.text(170, -50, 'Urgent', 18, '#868e96'), h.text(560, -50, 'Not urgent', 18, '#868e96')];
  q.forEach(([name, bg, hint], i) => {
    const x = (i % 2) * 400;
    const y = Math.floor(i / 2) * 320;
    out.push(h.box(x, y, 380, 300, `${name}\n${hint}`, bg));
  });
  out.push(h.text(-140, 130, 'Important', 18, '#868e96'), h.text(-170, 450, 'Not important', 18, '#868e96'));
  return out;
}


function brainstorm(style: StyleDefaults): XElement[] {
  const h = mk(style);
  const colors = [STICKY.yellow, STICKY.orange, STICKY.green, STICKY.blue, STICKY.purple, STICKY.red];
  const out: XElement[] = [h.text(0, -80, 'How might we…?', 32), h.text(0, -36, 'Add one idea per sticky. Group similar ideas, then dot-vote.', 16, '#868e96')];
  for (let i = 0; i < 12; i++) out.push(h.sticky((i % 4) * 190, Math.floor(i / 4) * 160, i < 3 ? ['Idea…', 'Another idea…', 'Wild idea…'][i] : '', colors[i % colors.length], 170, 140));
  return out;
}

function journeyMap(style: StyleDefaults): XElement[] {
  const h = mk(style);
  const stages = ['Discover', 'Sign up', 'Onboard', 'Use', 'Renew'];
  const rows: [string, string][] = [
    ['Actions', STICKY.blue],
    ['Thoughts', STICKY.purple],
    ['Pain points', STICKY.red],
    ['Opportunities', STICKY.green],
  ];
  const out: XElement[] = [h.text(0, -90, 'Customer journey map', 32)];
  stages.forEach((s, i) => out.push(h.box(160 + i * 200, -30, 180, 50, s, '#e9ecef')));
  rows.forEach(([r, color], j) => {
    out.push(h.text(0, 60 + j * 150 + 50, r, 18, '#495057'));
    stages.forEach((_, i) => out.push(h.sticky(165 + i * 200, 40 + j * 150, '', color, 170, 130)));
  });
  return out;
}

function meetingNotes(style: StyleDefaults): XElement[] {
  const h = mk(style);
  return [
    h.frame(0, 0, 720, 620, 'Meeting notes'),
    h.text(30, 30, 'Weekly sync — date', 28),
    h.text(30, 90, 'Attendees', 20, '#1971c2'),
    h.text(30, 125, '• Alex  • Priya  • Sam', 16),
    h.text(30, 180, 'Agenda', 20, '#1971c2'),
    h.text(30, 215, '1. Updates\n2. Blockers\n3. Decisions', 16),
    h.text(30, 330, 'Decisions', 20, '#1971c2'),
    h.text(30, 365, '• ', 16),
    h.text(380, 180, 'Action items', 20, '#2f9e44'),
    h.sticky(380, 220, '☐ Owner — task — due date', STICKY.green, 300, 110),
    h.sticky(380, 350, '☐ Owner — task — due date', STICKY.green, 300, 110),
  ];
}

function slideDeck(style: StyleDefaults): XElement[] {
  const h = mk(style);
  const slides: [string, string, string][] = [
    ['1. Title', 'Project Phoenix', 'A faster way to ship diagrams'],
    ['2. Problem', 'The problem', '• Diagrams go stale\n• Tools are scattered\n• Hard to collaborate'],
    ['3. Solution', 'Our solution', '• Diagrams as code\n• One shared whiteboard\n• Present from frames'],
    ['4. Next steps', 'Next steps', '• Pilot with 3 teams\n• Collect feedback\n• Launch in Q3'],
  ];
  const out: XElement[] = [];
  slides.forEach(([name, title, body], i) => {
    const x = (i % 2) * 860;
    const y = Math.floor(i / 2) * 540;
    out.push(h.frame(x, y, 800, 450, name, '#ffffff'));
    out.push(h.text(x + 50, y + (i === 0 ? 150 : 50), title, i === 0 ? 56 : 40));
    out.push(h.text(x + 50, y + (i === 0 ? 240 : 140), body, i === 0 ? 24 : 26, i === 0 ? '#868e96' : '#1e1e1e'));
  });
  return out;
}

function leanCanvas(style: StyleDefaults): XElement[] {
  const h = mk(style);
  const cells: [string, number, number, number, number][] = [
    ['Problem', 0, 0, 240, 480],
    ['Solution', 240, 0, 240, 240],
    ['Key metrics', 240, 240, 240, 240],
    ['Unique value proposition', 480, 0, 240, 480],
    ['Unfair advantage', 720, 0, 240, 240],
    ['Channels', 720, 240, 240, 240],
    ['Customer segments', 960, 0, 240, 480],
    ['Cost structure', 0, 480, 600, 200],
    ['Revenue streams', 600, 480, 600, 200],
  ];
  return [h.text(0, -70, 'Lean canvas', 32), ...cells.map(([n, x, y, w, hh]) => h.frame(x, y, w - 10, hh - 10, n))];
}

/* ---------- Mermaid boards: placed by position (dsl/mermaid-boards.ts) ---------- */

const KANBAN = `kanban
  backlog[Backlog]
    b1[Research competitors]
    b2[Collect user feedback]
    b3[Draft pricing page]
  todo[To do]
    t1[Design onboarding flow]@{ assigned: 'Maya', priority: 'High' }
    t2[Set up analytics]
  doing[In progress]
    d1[Build sign-up API]@{ assigned: 'Sam', ticket: 'APP-42' }
    d2[Write e2e tests]
  done[Done]
    x1[Kick-off meeting]
    x2[Project brief]`;

const MIND_MAP = `mindmap
  root((Product launch))
    Marketing
      Launch campaign
      Press kit
    Engineering
      Release plan
      Monitoring
    Sales
      Pricing
      Demo script
    Support
      Help articles
      FAQ
    Design
      Landing page
      Brand assets
    Legal
      Terms
      Privacy review`;

const TIMELINE = `timeline
  title Project timeline
  section Plan
    Jan : Kick-off : Team formed, goals agreed
    Mar : Discovery : Interviews and prototypes
  section Build
    May : Alpha : First internal release
    Jul : Beta : Open to 100 customers
  section Launch
    Sep : Launch : Generally available
    Nov : Review : Metrics and next steps`;

/* ---------- extra code templates ---------- */

const MICROSERVICES = `// Microservices on Kubernetes
title Microservices platform
direction right

Users [icon: users]
Mobile [icon: smartphone]
group Kubernetes cluster [color: blue] {
  Ingress [icon: nginx]
  API Gateway [icon: webhook]
  User Service [icon: server]
  Catalog Service [icon: server]
  Order Service [icon: server]
  Notification Worker [icon: cog]
}
group Data [color: purple] {
  Users DB [icon: postgresql, shape: cylinder]
  Catalog DB [icon: mongodb, shape: cylinder]
  Orders DB [icon: postgresql, shape: cylinder]
  Cache [icon: redis, shape: cylinder]
  Events [icon: apachekafka]
}

Users, Mobile > Ingress > API Gateway
API Gateway > Order Service, Catalog Service, User Service
User Service > Users DB
Catalog Service > Catalog DB
Catalog Service > Cache
Order Service > Orders DB
Order Service --> Events: order events
Events --> Notification Worker
`;

const CICD = `// CI/CD pipeline
title Delivery pipeline
direction right

Developer [icon: user]
group Source [color: gray] {
  GitHub [icon: github]
}
group CI [color: blue] {
  Build [icon: githubactions]
  Unit tests [icon: test-tube]
  Security scan [icon: shield-check]
  Docker image [icon: docker]
}
group CD [color: green] {
  Staging [icon: kubernetes]
  Approval [shape: diamond]
  Production [icon: kubernetes]
}
Monitoring [icon: grafana]

Developer > GitHub: push / PR
GitHub > Build > Unit tests > Security scan > Docker image
Docker image > Staging > Approval
Approval > Production: approved
Production --> Monitoring
`;

const ORG_CHART = `// Org chart
direction down
style clean

CEO [icon: user, color: purple]
CTO [icon: user, color: blue]
CPO [icon: user, color: green]
CFO [icon: user, color: orange]
Platform team [icon: users]
Product team [icon: users]
Design team [icon: users]
Finance team [icon: users]

CEO > CTO, CPO, CFO
CTO > Platform team, Product team
CPO > Design team
CFO > Finance team
`;

const EVENT_DRIVEN = `// Event-driven architecture
title Event-driven order processing
direction right

Checkout [icon: shopping-cart]
group Event backbone [color: orange] {
  Event Bus [icon: apachekafka]
}
Inventory [icon: package]
Payments [icon: credit-card]
Shipping [icon: truck]
Email [icon: mail]
Analytics [icon: chart-bar]

Checkout > Event Bus: OrderPlaced
Event Bus > Inventory, Payments, Analytics
Payments --> Event Bus: PaymentCaptured
Event Bus > Shipping, Email
`;

/* ---------- AI & agents ---------- */

const RAG = `// Retrieval-augmented generation (RAG)
title RAG assistant over company docs
direction right

group Ingestion [color: gray] {
  Documents [icon: documents]
  Chunker [icon: scissors]
  Embedding model [icon: embeddings]
}
group Retrieval [color: blue] {
  Vector DB [icon: vector-db, shape: cylinder]
  Retriever [icon: retriever]
  Reranker [icon: reranker]
}
User [icon: user]
Chat app [icon: chat]
LLM [icon: claude, color: orange]
Guardrails [icon: guardrails]

Documents > Chunker > Embedding model > Vector DB: upsert
User > Chat app: question
Chat app > Retriever: query
Retriever <> Vector DB: similarity search
Retriever > Reranker: top-k
Reranker > LLM: context + question
LLM > Guardrails > Chat app: grounded answer
`;

const TOOL_AGENT = `// AI agent with tools (plan → act → observe loop)
title Tool-using AI agent
direction right

User [icon: user]
group Agent runtime [color: teal] {
  Agent [icon: agent]
  LLM [icon: llm]
  Memory [icon: memory]
  Guardrails [icon: guardrails]
}
group Tools [color: purple] {
  Web search [icon: web-search]
  Code sandbox [icon: code-interpreter]
  CRM API [icon: api]
  Email [icon: mail]
}
Vector DB [icon: vector-db, shape: cylinder]
Tracing [icon: observability]

User > Agent: goal
Agent <> LLM: reason / tool calls
Agent <> Memory
Memory > Vector DB: long-term
Agent > Web search, Code sandbox, CRM API, Email
Agent > Guardrails > User: result
Agent --> Tracing: spans
`;

const MULTI_AGENT = `// Multi-agent system with an orchestrator
title Multi-agent research assistant
direction down

User [icon: user]
Orchestrator [icon: orchestrator, color: blue]
group Specialist agents [color: teal] {
  Planner [icon: planner]
  Researcher [icon: web-search]
  Analyst [icon: chart-bar]
  Writer [icon: file-text]
  Critic [icon: evaluator]
}
Shared memory [icon: memory, shape: cylinder]
Human review [icon: hitl, color: orange]

User > Orchestrator: research brief
Orchestrator > Planner, Researcher, Analyst, Writer
Writer > Critic: draft
Critic --> Writer: feedback
Planner, Researcher, Analyst, Writer <> Shared memory
Orchestrator > Human review: final report
Human review > User
`;

const ANIMATED_AGENTS = `// Agentic AI platform, animated: requests travel as dots, agents pulse while they work.
// Present it (⌥⇧P): each group is a slide, and its parts appear one click at a time.
title Agentic AI platform
direction right

User [icon: user, color: blue, animate: pulse, speed: slow]
group Gateway [color: blue] {
  API gateway [icon: api, enter: fade, order: 1]
  Guardrails [icon: guardrails, color: red, animate: glow, enter: draw, order: 2]
}
group Agent runtime [color: teal] {
  Orchestrator [icon: orchestrator, color: blue, animate: pulse, enter: fade, order: 1]
  Planner [icon: planner, enter: slide, order: 2]
  Researcher [icon: web-search, enter: slide, order: 2]
  Coder [icon: code-interpreter, enter: slide, order: 2]
  Critic [icon: evaluator, color: orange, animate: blink, speed: slow, enter: slide, order: 3]
}
group Models and tools [color: purple] {
  LLM [icon: claude, animate: glow, enter: fade, order: 1]
  MCP tools [icon: mcp, enter: fade, order: 2]
  Vector DB [icon: vector-db, shape: cylinder, enter: draw, order: 3]
}
Agent loop [icon: cog, shape: circle, animate: spin, speed: slow]

User > API gateway: prompt [animate: dots]
API gateway > Guardrails: [animate: flow]
Guardrails > Orchestrator: safe request [animate: dots, speed: fast]
Orchestrator > Planner, Researcher, Coder: [animate: flow]
Planner > LLM: reasoning [animate: dots]
Researcher <> Vector DB: [animate: dots, speed: slow]
Coder > MCP tools: tool calls [animate: dots, speed: fast]
Orchestrator < Critic: approved [animate: flow, reverse: true, enter: draw, order: 3]
Coder > Critic: draft [animate: flow, enter: draw, order: 3]
Orchestrator - Agent loop: [animate: dots, speed: slow]
Orchestrator --> API gateway: answer [animate: dots]
`;

const MCP_ARCH = `// Model Context Protocol (MCP) architecture
title MCP: connecting an AI app to tools and data
direction right

User [icon: user]
group Host application [color: blue] {
  AI app [icon: bot-message-square]
  LLM [icon: claude]
  MCP client [icon: mcp]
}
group MCP servers [color: teal] {
  GitHub server [icon: github]
  Postgres server [icon: postgresql]
  Slack server [icon: slack]
  Files server [icon: folder-open]
}
Repos [icon: git-branch]
Database [icon: database, shape: cylinder]

User > AI app
AI app <> LLM
AI app > MCP client
MCP client > GitHub server, Postgres server, Slack server, Files server: JSON-RPC
GitHub server > Repos
Postgres server > Database
`;

const LLM_GATEWAY = `// LLM platform / AI gateway
title Enterprise LLM gateway
direction right

group Apps [color: gray] {
  Chat assistant [icon: chat]
  Support agent [icon: agent]
  Coding assistant [icon: assistant]
}
group AI gateway [color: blue] {
  Router [icon: router]
  Prompt cache [icon: cache]
  PII redaction [icon: guardrails]
  Rate limits [icon: gauge]
}
group Model providers [color: purple] {
  Claude [icon: claude]
  Gemini [icon: gemini]
  Self-hosted Llama [icon: llama]
}
Evals [icon: evals]
Observability [icon: observability]

Chat assistant, Support agent, Coding assistant > Router
Router > Prompt cache > PII redaction > Rate limits
Rate limits > Claude, Gemini, Self-hosted Llama
Router --> Observability: traces
Observability --> Evals
`;

const AGENT_SEQUENCE = `sequence
User [icon: user]
Agent [icon: agent]
LLM [icon: llm]
Tool [icon: tool]

User > Agent: task
Agent > LLM: prompt + tool definitions
LLM --> Agent: tool_use(search, query)
Agent > Tool: run search
Tool --> Agent: results
Agent > LLM: tool_result
LLM --> Agent: final answer
Agent --> User: answer + sources
`;

const MLOPS = `// ML / LLM ops lifecycle
title Model lifecycle
direction right

Raw data [icon: database, shape: cylinder]
Labeling [icon: tag]
Feature store [icon: layers]
Training [icon: training]
GPU cluster [icon: gpu]
Evaluation [icon: evals]
Model registry [icon: package]
Serving [icon: inference]
Monitoring [icon: observability]

Raw data > Labeling > Feature store > Training
Training <> GPU cluster
Training > Evaluation > Model registry > Serving > Monitoring
Monitoring --> Raw data: drift & feedback
`;

const USER_SIGNUP = `flowchart TD
  start([Visit sign-up page]) --> form[Fill in form]
  form --> valid{Valid email?}
  valid -- no --> err[Show error] --> form
  valid -- yes --> exists{Account exists?}
  exists -- yes --> login[Redirect to login]
  exists -- no --> create[Create account]
  create --> verify[Send verification email]
  verify --> done([Welcome screen])
`;

const TEMPLATE_DEFS: TemplateDef[] = [
  { id: 'animated-agents', nameKey: 'templates.animatedAgentsName', category: 'AI & agents', guide: 'architecture', descriptionKey: 'templates.animatedAgentsDesc', code: ANIMATED_AGENTS, tags: 'animation animated flow presentation builds agentic llm mcp' },
  { id: 'rag', nameKey: 'templates.ragName', category: 'AI & agents', guide: 'architecture', descriptionKey: 'templates.ragDesc', code: RAG, tags: 'retrieval llm embeddings vector chatbot' },
  { id: 'tool-agent', nameKey: 'templates.toolAgentName', category: 'AI & agents', guide: 'architecture', descriptionKey: 'templates.toolAgentDesc', code: TOOL_AGENT, tags: 'agentic react function calling' },
  { id: 'multi-agent', nameKey: 'templates.multiAgentName', category: 'AI & agents', guide: 'architecture', descriptionKey: 'templates.multiAgentDesc', code: MULTI_AGENT, tags: 'agents crew swarm orchestration' },
  { id: 'mcp', nameKey: 'templates.mcpName', category: 'AI & agents', guide: 'architecture', descriptionKey: 'templates.mcpDesc', code: MCP_ARCH, tags: 'model context protocol tools integrations' },
  { id: 'llm-gateway', nameKey: 'templates.llmGatewayName', category: 'AI & agents', guide: 'architecture', descriptionKey: 'templates.llmGatewayDesc', code: LLM_GATEWAY, tags: 'platform providers governance' },
  { id: 'agent-sequence', nameKey: 'templates.agentSequenceName', category: 'AI & agents', guide: 'sequence', descriptionKey: 'templates.agentSequenceDesc', code: AGENT_SEQUENCE, tags: 'tool use loop sequence' },
  { id: 'mlops', nameKey: 'templates.mlopsName', category: 'AI & agents', guide: 'architecture', descriptionKey: 'templates.mlopsDesc', code: MLOPS, tags: 'mlops training deployment' },
  { id: 'agent-loop', nameKey: 'templates.agentLoopName', category: 'AI & agents', guide: 'agent', descriptionKey: 'templates.agentLoopDesc', code: AGENT_LOOP, tags: 'agent loop react think act observe tools llm agentic' },
  { id: 'planner-executor', nameKey: 'templates.plannerExecutorName', category: 'AI & agents', guide: 'agent', descriptionKey: 'templates.plannerExecutorDesc', code: PLANNER_EXECUTOR, tags: 'planner executor plan and execute replan agentic' },
  { id: 'agent-memory', nameKey: 'templates.agentMemoryName', category: 'AI & agents', guide: 'agent', descriptionKey: 'templates.agentMemoryDesc', code: AGENT_MEMORY, tags: 'agent memory working episodic semantic procedural vector long-term' },
  { id: 'router-handoff', nameKey: 'templates.routerHandoffName', category: 'AI & agents', guide: 'agent', descriptionKey: 'templates.routerHandoffDesc', code: ROUTER_HANDOFF, tags: 'router triage handoff routing specialist agents escalation' },
  { id: 'human-in-the-loop', nameKey: 'templates.humanInTheLoopName', category: 'AI & agents', guide: 'agent', descriptionKey: 'templates.humanInTheLoopDesc', code: HUMAN_IN_THE_LOOP, tags: 'human in the loop hitl approval review oversight' },
  { id: 'eval-loop', nameKey: 'templates.evalLoopName', category: 'AI & agents', guide: 'agent', descriptionKey: 'templates.evalLoopDesc', code: EVAL_LOOP, tags: 'evaluator optimizer self critique reflection judge rubric evals' },
  { id: 'guardrails', nameKey: 'templates.guardrailsName', category: 'AI & agents', guide: 'agent', descriptionKey: 'templates.guardrailsDesc', code: GUARDRAILS, tags: 'guardrails safety filters prompt injection moderation policy' },
  { id: 'knowledge-graph', nameKey: 'templates.knowledgeGraphName', category: 'AI & agents', guide: 'architecture', descriptionKey: 'templates.knowledgeGraphDesc', code: KNOWLEDGE_GRAPH, tags: 'knowledge graph ontology entities relations triples semantic rdf neo4j' },
  { id: 'enterprise-knowledge-graph', nameKey: 'templates.enterpriseKgName', category: 'AI & agents', guide: 'architecture', descriptionKey: 'templates.enterpriseKgDesc', code: ENTERPRISE_KG, tags: 'enterprise knowledge graph ekg cmdb assets applications components owners contacts products documents' },
  { id: 'graph-rag', nameKey: 'templates.graphRagName', category: 'AI & agents', guide: 'architecture', descriptionKey: 'templates.graphRagDesc', code: GRAPH_RAG, tags: 'graphrag rag knowledge graph retrieval llm entity extraction vector citations' },
  { id: 'itops-knowledge-graph', nameKey: 'templates.itopsKgName', category: 'AI & agents', guide: 'architecture', descriptionKey: 'templates.itopsKgDesc', code: ITOPS_KG, tags: 'it operations itsm itil cmdb ci assets incidents changes problems runbooks knowledge articles on-call knowledge graph' },
  { id: 'product-knowledge-graph', nameKey: 'templates.productKgName', category: 'AI & agents', guide: 'architecture', descriptionKey: 'templates.productKgDesc', code: PRODUCT_KG, tags: 'product knowledge graph features versions releases docs faq support tickets customers' },
  { id: 'incident-knowledge-graph', nameKey: 'templates.incidentKgName', category: 'AI & agents', guide: 'architecture', descriptionKey: 'templates.incidentKgDesc', code: INCIDENT_KG, tags: 'production incident knowledge graph sre alerts root cause change runbook responders postmortem' },
  { id: 'aiops-agents', nameKey: 'templates.aiopsAgentsName', category: 'AI & agents', guide: 'agent', descriptionKey: 'templates.aiopsAgentsDesc', code: AIOPS_AGENTS, tags: 'agentic aiops incident agents detection correlation diagnosis remediation knowledge graph approval' },
  { id: 'predictive-remediation', nameKey: 'templates.predictiveRemediationName', category: 'AI & agents', guide: 'architecture', descriptionKey: 'templates.predictiveRemediationDesc', code: PREDICTIVE_KG, tags: 'predictive aiops prediction anomaly remediation self-healing automation runbook knowledge graph' },
  { id: 'neural-network', nameKey: 'templates.neuralNetworkName', category: 'Machine learning', guide: 'neural', descriptionKey: 'templates.neuralNetworkDesc', build: neuralNetwork, tags: 'neural network mlp perceptron layers neurons deep learning' },
  { id: 'cnn', nameKey: 'templates.cnnName', category: 'Machine learning', guide: 'neural', descriptionKey: 'templates.cnnDesc', build: cnn, tags: 'cnn convolutional neural network vision image classification' },
  { id: 'rnn-lstm', nameKey: 'templates.rnnLstmName', category: 'Machine learning', guide: 'neural', descriptionKey: 'templates.rnnLstmDesc', build: rnnLstm, tags: 'rnn lstm recurrent sequence gates' },
  { id: 'transformer', nameKey: 'templates.transformerName', category: 'Machine learning', guide: 'transformer', descriptionKey: 'templates.transformerDesc', build: transformer, tags: 'transformer encoder decoder attention llm gpt bert' },
  { id: 'attention', nameKey: 'templates.attentionName', category: 'Machine learning', guide: 'transformer', descriptionKey: 'templates.attentionDesc', code: ATTENTION, tags: 'attention self attention multi-head qkv softmax' },
  { id: 'moe', nameKey: 'templates.moeName', category: 'Machine learning', guide: 'neural', descriptionKey: 'templates.moeDesc', code: MOE, tags: 'mixture of experts moe router gating sparse' },
  { id: 'diffusion', nameKey: 'templates.diffusionName', category: 'Machine learning', guide: 'architecture', descriptionKey: 'templates.diffusionDesc', code: DIFFUSION, tags: 'diffusion image generation denoising u-net stable' },
  { id: 'fine-tuning', nameKey: 'templates.fineTuningName', category: 'Machine learning', guide: 'architecture', descriptionKey: 'templates.fineTuningDesc', code: FINE_TUNING, tags: 'fine-tuning sft lora training llm' },
  { id: 'embeddings', nameKey: 'templates.embeddingsName', category: 'Machine learning', guide: 'architecture', descriptionKey: 'templates.embeddingsDesc', code: EMBEDDINGS, tags: 'embeddings vector search semantic similarity ann' },
  { id: 'rl-loop', nameKey: 'templates.rlLoopName', category: 'Machine learning', guide: 'rl', descriptionKey: 'templates.rlLoopDesc', build: rlLoop, tags: 'reinforcement learning agent environment reward policy' },
  { id: 'rlhf', nameKey: 'templates.rlhfName', category: 'Machine learning', guide: 'rl', descriptionKey: 'templates.rlhfDesc', code: RLHF, tags: 'rlhf human feedback reward model ppo alignment' },
  { id: 'genetic-algorithm', nameKey: 'templates.geneticAlgorithmName', category: 'Machine learning', guide: 'genetic', descriptionKey: 'templates.geneticAlgorithmDesc', build: geneticAlgorithm, tags: 'genetic algorithm evolutionary population fitness crossover mutation selection' },
  { id: 'neuroevolution', nameKey: 'templates.neuroevolutionName', category: 'Machine learning', guide: 'genetic', descriptionKey: 'templates.neuroevolutionDesc', build: neuroevolution, tags: 'neuroevolution neat evolving neural networks topology species' },
  { id: 'neuro-symbolic', nameKey: 'templates.neuroSymbolicName', category: 'Machine learning', guide: 'architecture', descriptionKey: 'templates.neuroSymbolicDesc', code: NEURO_SYMBOLIC, tags: 'neuro-symbolic hybrid ai logic rules knowledge graph reasoning' },
  { id: 'cognitive-architecture', nameKey: 'templates.cognitiveArchitectureName', category: 'AGI & AI safety', guide: 'agent', descriptionKey: 'templates.cognitiveArchitectureDesc', code: COGNITIVE_ARCHITECTURE, tags: 'agi general intelligence cognitive architecture world model perception memory reasoning' },
  { id: 'self-improvement', nameKey: 'templates.selfImprovementName', category: 'AGI & AI safety', descriptionKey: 'templates.selfImprovementDesc', build: selfImprovement, tags: 'recursive self-improvement intelligence explosion agi asi singularity' },
  { id: 'capability-levels', nameKey: 'templates.capabilityLevelsName', category: 'AGI & AI safety', descriptionKey: 'templates.capabilityLevelsDesc', build: capabilityLevels, tags: 'agi asi narrow general superintelligence levels capability' },
  { id: 'takeoff', nameKey: 'templates.takeoffName', category: 'AGI & AI safety', descriptionKey: 'templates.takeoffDesc', build: takeoff, tags: 'takeoff slow fast agi asi scenarios timeline' },
  { id: 'alignment', nameKey: 'templates.alignmentName', category: 'AGI & AI safety', guide: 'safety', descriptionKey: 'templates.alignmentDesc', code: ALIGNMENT, tags: 'alignment outer inner robustness assurance reward hacking safety' },
  { id: 'ai-debate', nameKey: 'templates.aiDebateName', category: 'AGI & AI safety', guide: 'safety', descriptionKey: 'templates.aiDebateDesc', code: AI_DEBATE, tags: 'scalable oversight debate judge safety alignment' },
  { id: 'constitutional', nameKey: 'templates.constitutionalName', category: 'AGI & AI safety', guide: 'safety', descriptionKey: 'templates.constitutionalDesc', code: CONSTITUTIONAL, tags: 'constitutional ai principles rlaif self-critique feedback alignment' },
  { id: 'swiss-cheese', nameKey: 'templates.swissCheeseName', category: 'AGI & AI safety', guide: 'safety', descriptionKey: 'templates.swissCheeseDesc', build: swissCheese, tags: 'swiss cheese defence in depth safeguards layers safety' },
  { id: 'interpretability', nameKey: 'templates.interpretabilityName', category: 'AGI & AI safety', guide: 'safety', descriptionKey: 'templates.interpretabilityDesc', build: interpretability, tags: 'interpretability features circuits sparse autoencoder mechanistic activations' },
  { id: 'risk-management', nameKey: 'templates.riskManagementName', category: 'AGI & AI safety', guide: 'safety', descriptionKey: 'templates.riskManagementDesc', build: riskManagement, tags: 'ai risk management identify assess mitigate monitor govern matrix' },
  { id: 'batch-etl', nameKey: 'templates.batchEtlName', category: 'Data engineering', guide: 'architecture', descriptionKey: 'templates.batchEtlDesc', code: BATCH_ETL, tags: 'etl elt batch pipeline extract transform load warehouse airflow dbt' },
  { id: 'streaming-pipeline', nameKey: 'templates.streamingPipelineName', category: 'Data engineering', guide: 'architecture', descriptionKey: 'templates.streamingPipelineDesc', code: STREAMING, tags: 'streaming real-time kafka kinesis flink spark events stream processing animated' },
  { id: 'lambda-architecture', nameKey: 'templates.lambdaArchitectureName', category: 'Data engineering', guide: 'architecture', descriptionKey: 'templates.lambdaArchitectureDesc', code: LAMBDA_ARCH, tags: 'lambda architecture batch layer speed layer serving layer streaming' },
  { id: 'kappa-architecture', nameKey: 'templates.kappaArchitectureName', category: 'Data engineering', guide: 'architecture', descriptionKey: 'templates.kappaArchitectureDesc', code: KAPPA_ARCH, tags: 'kappa architecture streaming log replay kafka reprocessing' },
  { id: 'medallion', nameKey: 'templates.medallionName', category: 'Data engineering', guide: 'architecture', descriptionKey: 'templates.medallionDesc', code: MEDALLION, tags: 'medallion lakehouse bronze silver gold delta databricks iceberg layers' },
  { id: 'modern-data-stack', nameKey: 'templates.modernDataStackName', category: 'Data engineering', guide: 'architecture', descriptionKey: 'templates.modernDataStackDesc', code: MODERN_DATA_STACK, tags: 'modern data stack mds fivetran airbyte snowflake bigquery dbt bi warehouse' },
  { id: 'cdc', nameKey: 'templates.cdcName', category: 'Data engineering', guide: 'architecture', descriptionKey: 'templates.cdcDesc', code: CDC, tags: 'cdc change data capture debezium replication wal binlog kafka sync' },
  { id: 'data-mesh', nameKey: 'templates.dataMeshName', category: 'Data engineering', guide: 'architecture', descriptionKey: 'templates.dataMeshDesc', code: DATA_MESH, tags: 'data mesh domains data products self-serve platform federated governance' },
  { id: 'orchestration-dag', nameKey: 'templates.orchestrationDagName', category: 'Data engineering', guide: 'flowchart', descriptionKey: 'templates.orchestrationDagDesc', code: ORCHESTRATION_DAG, tags: 'orchestration dag airflow dagster prefect tasks scheduler workflow' },
  { id: 'data-observability', nameKey: 'templates.dataObservabilityName', category: 'Data engineering', guide: 'architecture', descriptionKey: 'templates.dataObservabilityDesc', code: DATA_OBSERVABILITY, tags: 'data quality observability freshness volume anomaly tests contracts monitoring' },
  { id: 'reverse-etl', nameKey: 'templates.reverseEtlName', category: 'Data engineering', guide: 'architecture', descriptionKey: 'templates.reverseEtlDesc', code: REVERSE_ETL, tags: 'reverse etl activation census hightouch warehouse crm sync' },
  { id: 'data-lineage', nameKey: 'templates.dataLineageName', category: 'Data engineering', guide: 'architecture', descriptionKey: 'templates.dataLineageDesc', code: CATALOG_LINEAGE, tags: 'data catalog lineage metadata discovery governance glossary owners' },
  { id: 'snowflake-schema', nameKey: 'templates.snowflakeSchemaName', category: 'Data engineering', guide: 'erd', descriptionKey: 'templates.snowflakeSchemaDesc', code: SNOWFLAKE_SCHEMA, tags: 'snowflake schema dimensional model fact dimension tables normalised warehouse' },
  { id: 'rag-ingestion', nameKey: 'templates.ragIngestionName', category: 'AI data engineering', guide: 'architecture', descriptionKey: 'templates.ragIngestionDesc', code: RAG_INGESTION, tags: 'rag ingestion indexing chunking parsing ocr embeddings vector hybrid search' },
  { id: 'embedding-pipeline', nameKey: 'templates.embeddingPipelineName', category: 'AI data engineering', guide: 'architecture', descriptionKey: 'templates.embeddingPipelineDesc', code: EMBEDDING_PIPELINE, tags: 'embedding pipeline vector database pinecone backfill ann hnsw semantic' },
  { id: 'feature-store', nameKey: 'templates.featureStoreName', category: 'AI data engineering', guide: 'architecture', descriptionKey: 'templates.featureStoreDesc', code: FEATURE_STORE, tags: 'feature store offline online feast point-in-time training serving features' },
  { id: 'llm-finetune-data', nameKey: 'templates.llmFinetuneDataName', category: 'AI data engineering', guide: 'architecture', descriptionKey: 'templates.llmFinetuneDataDesc', code: LLM_FINETUNE_DATA, tags: 'fine-tuning dataset llm sft data curation decontamination quality filter' },
  { id: 'labeling-loop', nameKey: 'templates.labelingLoopName', category: 'AI data engineering', guide: 'architecture', descriptionKey: 'templates.labelingLoopDesc', code: LABELING_LOOP, tags: 'labeling labelling annotation active learning annotators agreement human' },
  { id: 'synthetic-data', nameKey: 'templates.syntheticDataName', category: 'AI data engineering', guide: 'architecture', descriptionKey: 'templates.syntheticDataDesc', code: SYNTHETIC_DATA, tags: 'synthetic data generation llm generator judge privacy augmentation' },
  { id: 'llm-eval-pipeline', nameKey: 'templates.llmEvalPipelineName', category: 'AI data engineering', guide: 'architecture', descriptionKey: 'templates.llmEvalPipelineDesc', code: LLM_EVAL_PIPELINE, tags: 'llm evaluation evals judge golden set regression release gate' },
  { id: 'agent-data-flow', nameKey: 'templates.agentDataFlowName', category: 'AI data engineering', guide: 'architecture', descriptionKey: 'templates.agentDataFlowDesc', code: AGENT_DATA_FLOW, tags: 'agent memory context window episodic semantic traces tools data flow' },
  { id: 'pii-redaction', nameKey: 'templates.piiRedactionName', category: 'AI data engineering', guide: 'architecture', descriptionKey: 'templates.piiRedactionDesc', code: PII_GUARDRAILS, tags: 'pii redaction guardrails privacy masking tokenisation prompt injection gdpr' },
  { id: 'crisp-dm', nameKey: 'templates.crispDmName', category: 'Data science & ML', guide: 'flowchart', descriptionKey: 'templates.crispDmDesc', code: CRISP_DM, tags: 'crisp-dm data mining process phases methodology business understanding' },
  { id: 'ml-lifecycle', nameKey: 'templates.mlLifecycleName', category: 'Data science & ML', guide: 'architecture', descriptionKey: 'templates.mlLifecycleDesc', code: ML_LIFECYCLE, tags: 'machine learning lifecycle ml project phases train deploy monitor' },
  { id: 'feature-engineering', nameKey: 'templates.featureEngineeringName', category: 'Data science & ML', guide: 'architecture', descriptionKey: 'templates.featureEngineeringDesc', code: FEATURE_ENGINEERING, tags: 'feature engineering preprocessing encoding scaling imputation sklearn' },
  { id: 'data-split', nameKey: 'templates.dataSplitName', category: 'Data science & ML', guide: 'architecture', descriptionKey: 'templates.dataSplitDesc', code: DATA_SPLIT, tags: 'train validation test split k-fold cross-validation holdout' },
  { id: 'experiment-tracking', nameKey: 'templates.experimentTrackingName', category: 'Data science & ML', guide: 'architecture', descriptionKey: 'templates.experimentTrackingDesc', code: EXPERIMENT_TRACKING, tags: 'experiment tracking mlflow weights and biases runs metrics hyperparameters' },
  { id: 'mlops-platform', nameKey: 'templates.mlopsPlatformName', category: 'Data science & ML', guide: 'architecture', descriptionKey: 'templates.mlopsPlatformDesc', code: MLOPS_PLATFORM, tags: 'mlops model registry deployment canary rollout monitoring sagemaker vertex' },
  { id: 'ab-testing', nameKey: 'templates.abTestingName', category: 'Data science & ML', guide: 'flowchart', descriptionKey: 'templates.abTestingDesc', code: AB_TESTING, tags: 'a/b test ab testing experiment variant control significance statistics' },
  { id: 'drift-retraining', nameKey: 'templates.driftRetrainingName', category: 'Data science & ML', guide: 'architecture', descriptionKey: 'templates.driftRetrainingDesc', code: DRIFT_RETRAINING, tags: 'drift detection retraining model monitoring data drift concept drift psi' },
  { id: 'batch-vs-realtime', nameKey: 'templates.batchVsRealtimeName', category: 'Data science & ML', guide: 'architecture', descriptionKey: 'templates.batchVsRealtimeDesc', code: BATCH_VS_REALTIME, tags: 'batch inference real-time online serving latency predictions scoring' },
  { id: 'notebook-to-production', nameKey: 'templates.notebookToProductionName', category: 'Data science & ML', guide: 'swimlane', descriptionKey: 'templates.notebookToProductionDesc', code: NOTEBOOK_TO_PROD, tags: 'notebook jupyter production mlops packaging ci/cd swimlane' },
  { id: 'cloud-arch', nameKey: 'templates.cloudArchName', category: 'Software architecture', guide: 'architecture', descriptionKey: 'templates.cloudArchDesc', code: SAMPLE_CODE.architecture, tags: 'system design web' },
  { id: 'microservices', nameKey: 'templates.microservicesName', category: 'Software architecture', guide: 'architecture', descriptionKey: 'templates.microservicesDesc', code: MICROSERVICES, tags: 'k8s kubernetes services' },
  { id: 'aws', nameKey: 'templates.awsName', category: 'Software architecture', guide: 'architecture', descriptionKey: 'templates.awsDesc', code: SAMPLE_CODE.aws, tags: 'amazon lambda' },
  { id: 'azure', nameKey: 'templates.azureName', category: 'Software architecture', guide: 'architecture', descriptionKey: 'templates.azureDesc', code: SAMPLE_CODE.azure, tags: 'microsoft' },
  { id: 'gcp', nameKey: 'templates.gcpName', category: 'Software architecture', guide: 'architecture', descriptionKey: 'templates.gcpDesc', code: SAMPLE_CODE.gcp, tags: 'gcp google analytics' },
  { id: 'event-driven', nameKey: 'templates.eventDrivenName', category: 'Software architecture', guide: 'architecture', descriptionKey: 'templates.eventDrivenDesc', code: EVENT_DRIVEN, tags: 'kafka events pubsub' },
  { id: 'cicd', nameKey: 'templates.cicdName', category: 'Software architecture', guide: 'architecture', descriptionKey: 'templates.cicdDesc', code: CICD, tags: 'devops github actions deploy' },
  { id: 'c4-context', nameKey: 'templates.c4ContextName', category: 'Software architecture', guide: 'c4', descriptionKey: 'templates.c4ContextDesc', code: SAMPLE_CODE.c4Context, tags: 'c4 context system landscape people external systems' },
  { id: 'c4-container', nameKey: 'templates.c4ContainerName', category: 'Software architecture', guide: 'c4', descriptionKey: 'templates.c4ContainerDesc', code: SAMPLE_CODE.c4Container, tags: 'c4 containers apps databases services' },
  { id: 'c4-component', nameKey: 'templates.c4ComponentName', category: 'Software architecture', guide: 'c4', descriptionKey: 'templates.c4ComponentDesc', code: SAMPLE_CODE.c4Component, tags: 'c4 components controllers modules' },
  { id: 'kubernetes', nameKey: 'templates.kubernetesName', category: 'Software architecture', guide: 'architecture', descriptionKey: 'templates.kubernetesDesc', code: KUBERNETES, tags: 'kubernetes k8s cluster pods services ingress deployment helm' },
  { id: 'zero-trust', nameKey: 'templates.zeroTrustName', category: 'Software architecture', guide: 'architecture', descriptionKey: 'templates.zeroTrustDesc', code: ZERO_TRUST, tags: 'zero trust security identity access policy network' },
  { id: 'threat-model', nameKey: 'templates.threatModelName', category: 'Software architecture', guide: 'dfd', descriptionKey: 'templates.threatModelDesc', code: THREAT_MODEL, tags: 'threat model stride security trust boundary risks' },
  { id: 'data-pipeline', nameKey: 'templates.dataPipelineName', category: 'Data engineering', guide: 'architecture', descriptionKey: 'templates.dataPipelineDesc', code: DATA_PIPELINE, tags: 'data pipeline etl elt lakehouse medallion warehouse analytics' },
  { id: 'network', nameKey: 'templates.networkName', category: 'Software architecture', guide: 'network', descriptionKey: 'templates.networkDesc', code: NETWORK, tags: 'it infrastructure lan wifi firewall router switch' },
  { id: 'flowchart', nameKey: 'templates.flowchartName', category: 'Flowcharts', guide: 'flowchart', descriptionKey: 'templates.flowchartDesc', code: SAMPLE_CODE.flowchart, tags: 'process' },
  { id: 'signup-flow', nameKey: 'templates.signupFlowName', category: 'Flowcharts', guide: 'flowchart', descriptionKey: 'templates.signupFlowDesc', code: USER_SIGNUP, tags: 'mermaid ux flow' },
  { id: 'swimlane', nameKey: 'templates.swimlaneName', category: 'Flowcharts', guide: 'swimlane', descriptionKey: 'templates.swimlaneDesc', code: SAMPLE_CODE.swimlane, tags: 'lanes process teams roles handoff' },
  { id: 'cross-functional', nameKey: 'templates.crossFunctionalName', category: 'Flowcharts', guide: 'swimlane', descriptionKey: 'templates.crossFunctionalDesc', code: SAMPLE_CODE.crossFunctional, tags: 'swimlane lanes phases stages deployment flowchart' },
  { id: 'bpmn', nameKey: 'templates.bpmnName', category: 'Flowcharts', guide: 'bpmn', descriptionKey: 'templates.bpmnDesc', code: BPMN, tags: 'business process model notation events gateways pool lanes' },
  { id: 'decision-tree', nameKey: 'templates.decisionTreeName', category: 'Flowcharts', guide: 'decisiontree', descriptionKey: 'templates.decisionTreeDesc', code: DECISION_TREE, tags: 'decisions yes no branches' },
  { id: 'user-flow', nameKey: 'templates.userFlowName', category: 'Flowcharts', guide: 'flowchart', descriptionKey: 'templates.userFlowDesc', code: USER_FLOW, tags: 'ux screens app journey checkout' },
  { id: 'sequence', nameKey: 'templates.sequenceName', category: 'UML & data', guide: 'sequence', descriptionKey: 'templates.sequenceDesc', code: SAMPLE_CODE.sequence, tags: 'interaction api' },
  { id: 'erd', nameKey: 'templates.erdName', category: 'UML & data', guide: 'erd', descriptionKey: 'templates.erdDesc', code: SAMPLE_CODE.erd, tags: 'entity relationship sql' },
  { id: 'dfd', nameKey: 'templates.dfdName', category: 'UML & data', guide: 'dfd', descriptionKey: 'templates.dfdDesc', code: DFD, tags: 'data flow diagram dfd processes data stores external entities' },
  { id: 'star-schema', nameKey: 'templates.starSchemaName', category: 'Data engineering', guide: 'erd', descriptionKey: 'templates.starSchemaDesc', code: STAR_SCHEMA, tags: 'star schema data warehouse fact dimension tables analytics' },
  { id: 'chen-er', nameKey: 'templates.chenErName', category: 'UML & data', guide: 'erd', descriptionKey: 'templates.chenErDesc', code: CHEN_ER, tags: 'chen entity relationship er attributes cardinality database' },
  { id: 'class', nameKey: 'templates.className', category: 'UML & data', guide: 'class', descriptionKey: 'templates.classDesc', code: SAMPLE_CODE.mermaidClass, tags: 'uml oop mermaid' },
  { id: 'state', nameKey: 'templates.stateName', category: 'UML & data', guide: 'state', descriptionKey: 'templates.stateDesc', code: SAMPLE_CODE.mermaidState, tags: 'uml mermaid' },
  { id: 'activity', nameKey: 'templates.activityName', category: 'UML & data', guide: 'activity', descriptionKey: 'templates.activityDesc', code: ACTIVITY, tags: 'uml activity workflow fork join parallel' },
  { id: 'usecase', nameKey: 'templates.usecaseName', category: 'UML & data', guide: 'usecase', descriptionKey: 'templates.usecaseDesc', code: USE_CASE, tags: 'uml use case actors goals requirements' },
  { id: 'component', nameKey: 'templates.componentName', category: 'UML & data', guide: 'component', descriptionKey: 'templates.componentDesc', code: COMPONENT, tags: 'uml component interfaces modules' },
  { id: 'deployment', nameKey: 'templates.deploymentName', category: 'UML & data', guide: 'deployment', descriptionKey: 'templates.deploymentDesc', code: DEPLOYMENT, tags: 'uml deployment nodes servers devices artifacts infrastructure' },
  { id: 'object', nameKey: 'templates.objectName', category: 'UML & data', guide: 'object', descriptionKey: 'templates.objectDesc', build: objectDiagram, tags: 'uml object instances snapshot' },
  { id: 'package', nameKey: 'templates.packageName', category: 'UML & data', guide: 'package', descriptionKey: 'templates.packageDesc', code: PACKAGE, tags: 'uml package namespaces modules dependencies' },
  { id: 'timing', nameKey: 'templates.timingName', category: 'UML & data', guide: 'timing', descriptionKey: 'templates.timingDesc', build: timing, tags: 'uml timing states time waveform' },
  { id: 'communication', nameKey: 'templates.communicationName', category: 'UML & data', guide: 'communication', descriptionKey: 'templates.communicationDesc', code: COMMUNICATION, tags: 'uml communication collaboration numbered messages' },
  { id: 'interaction-overview', nameKey: 'templates.interactionOverviewName', category: 'UML & data', guide: 'interaction', descriptionKey: 'templates.interactionOverviewDesc', code: INTERACTION_OVERVIEW, tags: 'uml interaction overview frames ref sd' },
  { id: 'composite-structure', nameKey: 'templates.compositeStructureName', category: 'UML & data', guide: 'composite', descriptionKey: 'templates.compositeStructureDesc', build: compositeStructure, tags: 'uml composite structure parts ports' },
  { id: 'profile', nameKey: 'templates.profileName', category: 'UML & data', guide: 'profile', descriptionKey: 'templates.profileDesc', build: profile, tags: 'uml profile stereotypes metaclass extension' },
  { id: 'fishbone', nameKey: 'templates.fishboneName', category: 'Process & business', guide: 'fishbone', descriptionKey: 'templates.fishboneDesc', build: fishbone, tags: 'ishikawa cause effect root cause quality' },
  { id: 'value-stream', nameKey: 'templates.valueStreamName', category: 'Process & business', guide: 'valuestream', descriptionKey: 'templates.valueStreamDesc', build: valueStream, tags: 'vsm lean manufacturing lead time' },
  { id: 'sipoc', nameKey: 'templates.sipocName', category: 'Process & business', guide: 'sipoc', descriptionKey: 'templates.sipocDesc', build: sipoc, tags: 'six sigma suppliers inputs outputs customers' },
  { id: 'raci', nameKey: 'templates.raciName', category: 'Process & business', guide: 'raci', descriptionKey: 'templates.raciDesc', build: raci, tags: 'responsibility matrix roles responsible accountable consulted informed' },
  { id: 'pdca', nameKey: 'templates.pdcaName', category: 'Process & business', guide: 'pdca', descriptionKey: 'templates.pdcaDesc', code: PDCA, tags: 'plan do check act deming cycle continuous improvement' },
  { id: 'funnel', nameKey: 'templates.funnelName', category: 'Process & business', guide: 'funnel', descriptionKey: 'templates.funnelDesc', build: funnel, tags: 'sales marketing conversion' },
  { id: 'business-model-canvas', nameKey: 'templates.businessModelCanvasName', category: 'Process & business', descriptionKey: 'templates.businessModelCanvasDesc', build: businessModelCanvas, tags: 'bmc business model canvas value proposition partners revenue costs strategy' },
  { id: 'flywheel', nameKey: 'templates.flywheelName', category: 'Process & business', descriptionKey: 'templates.flywheelDesc', build: flywheel, tags: 'flywheel growth loop cycle momentum marketing' },
  { id: 'service-blueprint', nameKey: 'templates.serviceBlueprintName', category: 'Process & business', guide: 'journey', descriptionKey: 'templates.serviceBlueprintDesc', code: SERVICE_BLUEPRINT, tags: 'service blueprint frontstage backstage line of visibility customer experience cx' },
  { id: 'fault-tree', nameKey: 'templates.faultTreeName', category: 'Process & business', guide: 'faulttree', descriptionKey: 'templates.faultTreeDesc', code: FAULT_TREE, tags: 'fault tree analysis fta and or gate reliability risk failure root cause' },
  { id: 'causal-loop', nameKey: 'templates.causalLoopName', category: 'Process & business', guide: 'causalloop', descriptionKey: 'templates.causalLoopDesc', build: causalLoop, tags: 'causal loop diagram cld systems thinking feedback reinforcing balancing' },
  { id: 'org', nameKey: 'templates.orgName', category: 'Process & business', guide: 'org', descriptionKey: 'templates.orgDesc', code: ORG_CHART, tags: 'organization hierarchy' },
  { id: 'roadmap', nameKey: 'templates.roadmapName', category: 'Planning & strategy', guide: 'roadmap', descriptionKey: 'templates.roadmapDesc', code: ROADMAP, tags: 'timeline quarters gantt plan' },
  { id: 'gantt', nameKey: 'templates.ganttName', category: 'Planning & strategy', guide: 'gantt', descriptionKey: 'templates.ganttDesc', code: GANTT, tags: 'gantt schedule project plan timeline tasks dependencies milestone' },
  { id: 'pert', nameKey: 'templates.pertName', category: 'Planning & strategy', descriptionKey: 'templates.pertDesc', code: PERT, tags: 'pert cpm critical path network schedule project slack float' },
  { id: 'okr-tree', nameKey: 'templates.okrTreeName', category: 'Planning & strategy', descriptionKey: 'templates.okrTreeDesc', code: OKR_TREE, tags: 'okr objectives key results goals tree initiatives' },
  { id: 'timeline', nameKey: 'templates.timelineName', category: 'Planning & strategy', guide: 'timeline', descriptionKey: 'templates.timelineDesc', code: TIMELINE, tags: 'milestones schedule dates' },
  { id: 'journey', nameKey: 'templates.journeyName', category: 'Planning & strategy', guide: 'journey', descriptionKey: 'templates.journeyDesc', build: journeyMap, tags: 'ux user research' },
  { id: 'journey-scores', nameKey: 'templates.journeyScoresName', category: 'Planning & strategy', guide: 'journey', descriptionKey: 'templates.journeyScoresDesc', code: JOURNEY, tags: 'ux user journey customer experience cx scores feelings mermaid' },
  { id: 'swot', nameKey: 'templates.swotName', category: 'Planning & strategy', guide: 'swot', descriptionKey: 'templates.swotDesc', build: swot, tags: 'strategy' },
  { id: 'eisenhower', nameKey: 'templates.eisenhowerName', category: 'Planning & strategy', guide: 'matrix', descriptionKey: 'templates.eisenhowerDesc', build: eisenhower, tags: 'priority 2x2' },
  { id: 'lean', nameKey: 'templates.leanName', category: 'Planning & strategy', guide: 'lean', descriptionKey: 'templates.leanDesc', build: leanCanvas, tags: 'startup business model' },
  { id: 'pyramid', nameKey: 'templates.pyramidName', category: 'Planning & strategy', guide: 'pyramid', descriptionKey: 'templates.pyramidDesc', build: pyramid, tags: 'hierarchy levels vision' },
  { id: 'venn', nameKey: 'templates.vennName', category: 'Planning & strategy', guide: 'venn', descriptionKey: 'templates.vennDesc', build: venn, tags: 'overlap sets comparison circles' },
  { id: 'stakeholder', nameKey: 'templates.stakeholderName', category: 'Planning & strategy', guide: 'matrix', descriptionKey: 'templates.stakeholderDesc', build: stakeholderMap, tags: 'power interest grid 2x2' },
  { id: 'impact-effort', nameKey: 'templates.impactEffortName', category: 'Planning & strategy', guide: 'matrix', descriptionKey: 'templates.impactEffortDesc', build: impactEffort, tags: 'impact effort priority matrix quick wins 2x2 prioritisation' },
  { id: 'bcg', nameKey: 'templates.bcgName', category: 'Planning & strategy', guide: 'matrix', descriptionKey: 'templates.bcgDesc', build: bcgMatrix, tags: 'bcg boston growth share matrix portfolio stars cash cows dogs' },
  { id: 'pestle', nameKey: 'templates.pestleName', category: 'Planning & strategy', descriptionKey: 'templates.pestleDesc', build: pestle, tags: 'pestle pest pestel political economic social technological legal environmental' },
  { id: 'five-forces', nameKey: 'templates.fiveForcesName', category: 'Planning & strategy', descriptionKey: 'templates.fiveForcesDesc', build: fiveForces, tags: 'porter five forces competition rivalry suppliers buyers substitutes entrants strategy' },
  { id: 'decision-matrix', nameKey: 'templates.decisionMatrixName', category: 'Planning & strategy', descriptionKey: 'templates.decisionMatrixDesc', build: decisionMatrix, tags: 'decision matrix weighted scoring criteria options pugh' },
  { id: 'brainstorm', nameKey: 'templates.brainstormName', category: 'Brainstorming', guide: 'brainstorm', descriptionKey: 'templates.brainstormDesc', build: brainstorm, tags: 'ideas stickies' },
  { id: 'affinity', nameKey: 'templates.affinityName', category: 'Brainstorming', guide: 'brainstorm', descriptionKey: 'templates.affinityDesc', build: affinity, tags: 'affinity diagram kj method clustering research synthesis stickies' },
  { id: 'empathy-map', nameKey: 'templates.empathyMapName', category: 'Brainstorming', descriptionKey: 'templates.empathyMapDesc', build: empathyMap, tags: 'empathy map persona says thinks does feels ux research' },
  { id: 'concept-map', nameKey: 'templates.conceptMapName', category: 'Brainstorming', descriptionKey: 'templates.conceptMapDesc', code: CONCEPT_MAP, tags: 'concept map knowledge linking words education' },
  { id: 'mindmap', nameKey: 'templates.mindmapName', category: 'Brainstorming', guide: 'mindmap', descriptionKey: 'templates.mindmapDesc', code: MIND_MAP, tags: 'ideas tree' },
  { id: 'kanban', nameKey: 'templates.kanbanName', category: 'Agile', guide: 'kanban', descriptionKey: 'templates.kanbanDesc', code: KANBAN, tags: 'tasks board scrum' },
  { id: 'retro', nameKey: 'templates.retroName', category: 'Agile', guide: 'retro', descriptionKey: 'templates.retroDesc', build: retrospective, tags: 'scrum retro team' },
  { id: 'story-map', nameKey: 'templates.storyMapName', category: 'Agile', descriptionKey: 'templates.storyMapDesc', code: STORY_MAP, tags: 'user story map backbone releases mvp agile backlog' },
  { id: 'meeting', nameKey: 'templates.meetingName', category: 'Agile', descriptionKey: 'templates.meetingDesc', build: meetingNotes, tags: 'agenda minutes' },
  { id: 'iphone-app', nameKey: 'templates.iphoneAppName', category: 'Wireframes & mockups', guide: 'wireframe', descriptionKey: 'templates.iphoneAppDesc', build: iphoneApp, tags: 'iphone ios mobile phone login sign in screen wireframe' },
  { id: 'mobile-flow', nameKey: 'templates.mobileFlowName', category: 'Wireframes & mockups', guide: 'wireframe', descriptionKey: 'templates.mobileFlowDesc', build: mobileFlow, tags: 'iphone ios screens prototype navigation wireframe' },
  { id: 'iphone-landscape', nameKey: 'templates.iphoneLandscapeName', category: 'Wireframes & mockups', guide: 'wireframe', descriptionKey: 'templates.iphoneLandscapeDesc', build: iphoneLandscape, tags: 'iphone ios landscape video player wireframe' },
  { id: 'android-app', nameKey: 'templates.androidAppName', category: 'Wireframes & mockups', guide: 'wireframe', descriptionKey: 'templates.androidAppDesc', build: androidApp, tags: 'android phone material list fab bottom navigation wireframe' },
  { id: 'android-landscape', nameKey: 'templates.androidLandscapeName', category: 'Wireframes & mockups', guide: 'wireframe', descriptionKey: 'templates.androidLandscapeDesc', build: androidLandscape, tags: 'android phone landscape chat two pane wireframe' },
  { id: 'ipad-dashboard', nameKey: 'templates.ipadDashboardName', category: 'Wireframes & mockups', guide: 'wireframe', descriptionKey: 'templates.ipadDashboardDesc', build: ipadDashboard, tags: 'ipad tablet landscape dashboard sidebar charts wireframe' },
  { id: 'ipad-form', nameKey: 'templates.ipadFormName', category: 'Wireframes & mockups', guide: 'wireframe', descriptionKey: 'templates.ipadFormDesc', build: ipadForm, tags: 'ipad tablet portrait form keyboard wireframe' },
  { id: 'android-tablet', nameKey: 'templates.androidTabletName', category: 'Wireframes & mockups', guide: 'wireframe', descriptionKey: 'templates.androidTabletDesc', build: androidTablet, tags: 'android tablet landscape email list detail wireframe' },
  { id: 'web-landing', nameKey: 'templates.webLandingName', category: 'Wireframes & mockups', guide: 'wireframe', descriptionKey: 'templates.webLandingDesc', build: webLanding, tags: 'website browser landing page hero wireframe' },
  { id: 'desktop-app', nameKey: 'templates.desktopAppName', category: 'Wireframes & mockups', guide: 'wireframe', descriptionKey: 'templates.desktopAppDesc', build: desktopApp, tags: 'desktop application window mac windows sidebar wireframe' },
  { id: 'ui-kit', nameKey: 'templates.uiKitName', category: 'Wireframes & mockups', guide: 'wireframe', descriptionKey: 'templates.uiKitDesc', build: uiKit, tags: 'components widgets buttons inputs toggles controls wireframe' },
  { id: 'sitemap', nameKey: 'templates.sitemapName', category: 'Wireframes & mockups', descriptionKey: 'templates.sitemapDesc', code: SITEMAP, tags: 'sitemap site map information architecture ia pages navigation' },
  { id: 'deck', nameKey: 'templates.deckName', category: 'Presentations', descriptionKey: 'templates.deckDesc', build: slideDeck, tags: 'slides present frames pitch' },
];

/** The gallery's templates; `name` and `description` are read in the current language. */
export const TEMPLATES: Template[] = TEMPLATE_DEFS.map((d) => ({
  ...d,
  get name() {
    return t(d.nameKey);
  },
  get description() {
    return t(d.descriptionKey);
  },
}));
