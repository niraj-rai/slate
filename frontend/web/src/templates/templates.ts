import type { StyleDefaults, XElement } from '../types';
import { SAMPLE_CODE } from '../dsl/samples';
import { STICKY, mk } from './kit';
import { androidApp, androidLandscape, androidTablet, desktopApp, ipadDashboard, ipadForm, iphoneApp, iphoneLandscape, mobileFlow, uiKit, webLanding } from './mockups';
import { BPMN, DECISION_TREE, NETWORK, USER_FLOW, fishbone, funnel, pdca, pyramid, raci, sipoc, stakeholderMap, timeline, valueStream, venn } from './business';
import { t, type TKey } from '../i18n';

/** Category ids (English); shown through `categoryLabel`. */
export type TemplateCategory =
  | 'AI & agents'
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
}

type TemplateDef = Omit<Template, 'name' | 'description'> & { nameKey: TKey; descriptionKey: TKey };

export const CATEGORIES: TemplateCategory[] = ['AI & agents', 'Software architecture', 'Flowcharts', 'UML & data', 'Process & business', 'Planning & strategy', 'Brainstorming', 'Agile', 'Wireframes & mockups', 'Presentations'];

const CATEGORY_KEYS: Record<TemplateCategory, TKey> = {
  'AI & agents': 'templates.catAI',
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

function kanban(style: StyleDefaults): XElement[] {
  const h = mk(style);
  const cols: [string, string, string[]][] = [
    ['Backlog', STICKY.gray, ['Research competitors', 'Collect user feedback', 'Draft pricing page']],
    ['To do', STICKY.yellow, ['Design onboarding flow', 'Set up analytics']],
    ['In progress', STICKY.blue, ['Build sign-up API', 'Write e2e tests']],
    ['Done', STICKY.green, ['Kick-off meeting', 'Project brief']],
  ];
  const out: XElement[] = [h.text(0, -70, 'Project board', 32)];
  cols.forEach(([name, color, items], i) => {
    const x = i * 240;
    out.push(h.frame(x, 0, 220, 640, name));
    items.forEach((t, j) => out.push(h.sticky(x + 20, 30 + j * 150, t, color, 180, 130)));
  });
  return out;
}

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

function mindMap(style: StyleDefaults): XElement[] {
  const h = mk(style);
  const center = h.box(-110, -50, 220, 100, 'Product launch', '#e5dbff', 'ellipse', '#6741d9');
  const branches: [string, string][] = [
    ['Marketing', '#d0ebff'],
    ['Engineering', '#d3f9d8'],
    ['Sales', '#ffd8a8'],
    ['Support', '#ffc9c9'],
    ['Design', '#fff3bf'],
    ['Legal', '#f1f3f5'],
  ];
  const out: XElement[] = [center];
  branches.forEach(([name, bg], i) => {
    const a = (i / branches.length) * Math.PI * 2 - Math.PI / 2;
    const cx = Math.cos(a) * 360;
    const cy = Math.sin(a) * 240;
    const node = h.box(cx - 80, cy - 32, 160, 64, name, bg);
    out.push(node, h.link(center, node, 'none'));
    // two leaves per branch, pushed further out
    [-0.28, 0.28].forEach((d, k) => {
      const la = a + d;
      const leaf = h.text(Math.cos(la) * 560 - 50, Math.sin(la) * 370 - 12, ['Idea', 'Task'][k], 16, '#495057');
      out.push(leaf, h.link(node, leaf, 'none', '#adb5bd'));
    });
  });
  return out;
}

function brainstorm(style: StyleDefaults): XElement[] {
  const h = mk(style);
  const colors = [STICKY.yellow, STICKY.orange, STICKY.green, STICKY.blue, STICKY.purple, STICKY.red];
  const out: XElement[] = [h.text(0, -80, 'How might we…?', 32), h.text(0, -36, 'Add one idea per sticky. Group similar ideas, then dot-vote.', 16, '#868e96')];
  for (let i = 0; i < 12; i++) out.push(h.sticky((i % 4) * 190, Math.floor(i / 4) * 160, i < 3 ? ['Idea…', 'Another idea…', 'Wild idea…'][i] : '', colors[i % colors.length], 170, 140));
  return out;
}

function roadmap(style: StyleDefaults): XElement[] {
  const h = mk(style);
  const out: XElement[] = [h.text(0, -120, 'Product roadmap 2027', 32), h.line([[0, 0], [1240, 0]], '#495057', 'arrow', 3)];
  const quarters: [string, string, string[]][] = [
    ['Q1', STICKY.blue, ['Public beta', 'SSO login']],
    ['Q2', STICKY.green, ['Mobile app', 'Team workspaces']],
    ['Q3', STICKY.orange, ['Integrations', 'Usage analytics']],
    ['Q4', STICKY.purple, ['Enterprise plan', 'Self-hosting']],
  ];
  quarters.forEach(([q, color, items], i) => {
    const x = i * 300 + 40;
    out.push(h.box(x + 100, -18, 36, 36, '', '#495057', 'diamond', '#495057'));
    out.push(h.text(x + 100, -70, q, 24));
    items.forEach((t, j) => out.push(h.sticky(x + 25 + 0, 50 + j * 150, t, color, 190, 130)));
  });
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
API Gateway > User Service, Catalog Service, Order Service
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
Coder > Critic: draft [animate: flow, enter: draw, order: 3]
Orchestrator < Critic: approved [animate: flow, reverse: true, enter: draw, order: 3]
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
  Coding copilot [icon: copilot]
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

Chat assistant, Support agent, Coding copilot > Router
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
  { id: 'animated-agents', nameKey: 'templates.animatedAgentsName', category: 'AI & agents', descriptionKey: 'templates.animatedAgentsDesc', code: ANIMATED_AGENTS, tags: 'animation animated flow presentation builds agentic llm mcp' },
  { id: 'rag', nameKey: 'templates.ragName', category: 'AI & agents', descriptionKey: 'templates.ragDesc', code: RAG, tags: 'retrieval llm embeddings vector chatbot' },
  { id: 'tool-agent', nameKey: 'templates.toolAgentName', category: 'AI & agents', descriptionKey: 'templates.toolAgentDesc', code: TOOL_AGENT, tags: 'agentic react function calling' },
  { id: 'multi-agent', nameKey: 'templates.multiAgentName', category: 'AI & agents', descriptionKey: 'templates.multiAgentDesc', code: MULTI_AGENT, tags: 'agents crew swarm orchestration' },
  { id: 'mcp', nameKey: 'templates.mcpName', category: 'AI & agents', descriptionKey: 'templates.mcpDesc', code: MCP_ARCH, tags: 'model context protocol tools integrations' },
  { id: 'llm-gateway', nameKey: 'templates.llmGatewayName', category: 'AI & agents', descriptionKey: 'templates.llmGatewayDesc', code: LLM_GATEWAY, tags: 'platform providers governance' },
  { id: 'agent-sequence', nameKey: 'templates.agentSequenceName', category: 'AI & agents', descriptionKey: 'templates.agentSequenceDesc', code: AGENT_SEQUENCE, tags: 'tool use loop sequence' },
  { id: 'mlops', nameKey: 'templates.mlopsName', category: 'AI & agents', descriptionKey: 'templates.mlopsDesc', code: MLOPS, tags: 'mlops training deployment' },
  { id: 'cloud-arch', nameKey: 'templates.cloudArchName', category: 'Software architecture', descriptionKey: 'templates.cloudArchDesc', code: SAMPLE_CODE.architecture, tags: 'system design web' },
  { id: 'microservices', nameKey: 'templates.microservicesName', category: 'Software architecture', descriptionKey: 'templates.microservicesDesc', code: MICROSERVICES, tags: 'k8s kubernetes services' },
  { id: 'aws', nameKey: 'templates.awsName', category: 'Software architecture', descriptionKey: 'templates.awsDesc', code: SAMPLE_CODE.aws, tags: 'amazon lambda' },
  { id: 'azure', nameKey: 'templates.azureName', category: 'Software architecture', descriptionKey: 'templates.azureDesc', code: SAMPLE_CODE.azure, tags: 'microsoft' },
  { id: 'gcp', nameKey: 'templates.gcpName', category: 'Software architecture', descriptionKey: 'templates.gcpDesc', code: SAMPLE_CODE.gcp, tags: 'gcp google analytics' },
  { id: 'event-driven', nameKey: 'templates.eventDrivenName', category: 'Software architecture', descriptionKey: 'templates.eventDrivenDesc', code: EVENT_DRIVEN, tags: 'kafka events pubsub' },
  { id: 'cicd', nameKey: 'templates.cicdName', category: 'Software architecture', descriptionKey: 'templates.cicdDesc', code: CICD, tags: 'devops github actions deploy' },
  { id: 'network', nameKey: 'templates.networkName', category: 'Software architecture', descriptionKey: 'templates.networkDesc', code: NETWORK, tags: 'it infrastructure lan wifi firewall router switch' },
  { id: 'flowchart', nameKey: 'templates.flowchartName', category: 'Flowcharts', descriptionKey: 'templates.flowchartDesc', code: SAMPLE_CODE.flowchart, tags: 'process' },
  { id: 'signup-flow', nameKey: 'templates.signupFlowName', category: 'Flowcharts', descriptionKey: 'templates.signupFlowDesc', code: USER_SIGNUP, tags: 'mermaid ux flow' },
  { id: 'swimlane', nameKey: 'templates.swimlaneName', category: 'Flowcharts', descriptionKey: 'templates.swimlaneDesc', code: SAMPLE_CODE.swimlane, tags: 'lanes process teams roles handoff' },
  { id: 'cross-functional', nameKey: 'templates.crossFunctionalName', category: 'Flowcharts', descriptionKey: 'templates.crossFunctionalDesc', code: SAMPLE_CODE.crossFunctional, tags: 'swimlane lanes phases stages deployment flowchart' },
  { id: 'bpmn', nameKey: 'templates.bpmnName', category: 'Flowcharts', descriptionKey: 'templates.bpmnDesc', code: BPMN, tags: 'business process model notation events gateways pool lanes' },
  { id: 'decision-tree', nameKey: 'templates.decisionTreeName', category: 'Flowcharts', descriptionKey: 'templates.decisionTreeDesc', code: DECISION_TREE, tags: 'decisions yes no branches' },
  { id: 'user-flow', nameKey: 'templates.userFlowName', category: 'Flowcharts', descriptionKey: 'templates.userFlowDesc', code: USER_FLOW, tags: 'ux screens app journey checkout' },
  { id: 'sequence', nameKey: 'templates.sequenceName', category: 'UML & data', descriptionKey: 'templates.sequenceDesc', code: SAMPLE_CODE.sequence, tags: 'interaction api' },
  { id: 'erd', nameKey: 'templates.erdName', category: 'UML & data', descriptionKey: 'templates.erdDesc', code: SAMPLE_CODE.erd, tags: 'entity relationship sql' },
  { id: 'class', nameKey: 'templates.className', category: 'UML & data', descriptionKey: 'templates.classDesc', code: SAMPLE_CODE.mermaidClass, tags: 'uml oop mermaid' },
  { id: 'state', nameKey: 'templates.stateName', category: 'UML & data', descriptionKey: 'templates.stateDesc', code: SAMPLE_CODE.mermaidState, tags: 'uml mermaid' },
  { id: 'fishbone', nameKey: 'templates.fishboneName', category: 'Process & business', descriptionKey: 'templates.fishboneDesc', build: fishbone, tags: 'ishikawa cause effect root cause quality' },
  { id: 'value-stream', nameKey: 'templates.valueStreamName', category: 'Process & business', descriptionKey: 'templates.valueStreamDesc', build: valueStream, tags: 'vsm lean manufacturing lead time' },
  { id: 'sipoc', nameKey: 'templates.sipocName', category: 'Process & business', descriptionKey: 'templates.sipocDesc', build: sipoc, tags: 'six sigma suppliers inputs outputs customers' },
  { id: 'raci', nameKey: 'templates.raciName', category: 'Process & business', descriptionKey: 'templates.raciDesc', build: raci, tags: 'responsibility matrix roles responsible accountable consulted informed' },
  { id: 'pdca', nameKey: 'templates.pdcaName', category: 'Process & business', descriptionKey: 'templates.pdcaDesc', build: pdca, tags: 'plan do check act deming cycle continuous improvement' },
  { id: 'funnel', nameKey: 'templates.funnelName', category: 'Process & business', descriptionKey: 'templates.funnelDesc', build: funnel, tags: 'sales marketing conversion' },
  { id: 'org', nameKey: 'templates.orgName', category: 'Process & business', descriptionKey: 'templates.orgDesc', code: ORG_CHART, tags: 'organization hierarchy' },
  { id: 'roadmap', nameKey: 'templates.roadmapName', category: 'Planning & strategy', descriptionKey: 'templates.roadmapDesc', build: roadmap, tags: 'timeline quarters' },
  { id: 'timeline', nameKey: 'templates.timelineName', category: 'Planning & strategy', descriptionKey: 'templates.timelineDesc', build: timeline, tags: 'milestones schedule dates' },
  { id: 'journey', nameKey: 'templates.journeyName', category: 'Planning & strategy', descriptionKey: 'templates.journeyDesc', build: journeyMap, tags: 'ux user research' },
  { id: 'swot', nameKey: 'templates.swotName', category: 'Planning & strategy', descriptionKey: 'templates.swotDesc', build: swot, tags: 'strategy' },
  { id: 'eisenhower', nameKey: 'templates.eisenhowerName', category: 'Planning & strategy', descriptionKey: 'templates.eisenhowerDesc', build: eisenhower, tags: 'priority 2x2' },
  { id: 'lean', nameKey: 'templates.leanName', category: 'Planning & strategy', descriptionKey: 'templates.leanDesc', build: leanCanvas, tags: 'startup business model' },
  { id: 'pyramid', nameKey: 'templates.pyramidName', category: 'Planning & strategy', descriptionKey: 'templates.pyramidDesc', build: pyramid, tags: 'hierarchy levels vision' },
  { id: 'venn', nameKey: 'templates.vennName', category: 'Planning & strategy', descriptionKey: 'templates.vennDesc', build: venn, tags: 'overlap sets comparison circles' },
  { id: 'stakeholder', nameKey: 'templates.stakeholderName', category: 'Planning & strategy', descriptionKey: 'templates.stakeholderDesc', build: stakeholderMap, tags: 'power interest grid 2x2' },
  { id: 'brainstorm', nameKey: 'templates.brainstormName', category: 'Brainstorming', descriptionKey: 'templates.brainstormDesc', build: brainstorm, tags: 'ideas stickies' },
  { id: 'mindmap', nameKey: 'templates.mindmapName', category: 'Brainstorming', descriptionKey: 'templates.mindmapDesc', build: mindMap, tags: 'ideas tree' },
  { id: 'kanban', nameKey: 'templates.kanbanName', category: 'Agile', descriptionKey: 'templates.kanbanDesc', build: kanban, tags: 'tasks board scrum' },
  { id: 'retro', nameKey: 'templates.retroName', category: 'Agile', descriptionKey: 'templates.retroDesc', build: retrospective, tags: 'scrum retro team' },
  { id: 'meeting', nameKey: 'templates.meetingName', category: 'Agile', descriptionKey: 'templates.meetingDesc', build: meetingNotes, tags: 'agenda minutes' },
  { id: 'iphone-app', nameKey: 'templates.iphoneAppName', category: 'Wireframes & mockups', descriptionKey: 'templates.iphoneAppDesc', build: iphoneApp, tags: 'iphone ios mobile phone login sign in screen wireframe' },
  { id: 'mobile-flow', nameKey: 'templates.mobileFlowName', category: 'Wireframes & mockups', descriptionKey: 'templates.mobileFlowDesc', build: mobileFlow, tags: 'iphone ios screens prototype navigation wireframe' },
  { id: 'iphone-landscape', nameKey: 'templates.iphoneLandscapeName', category: 'Wireframes & mockups', descriptionKey: 'templates.iphoneLandscapeDesc', build: iphoneLandscape, tags: 'iphone ios landscape video player wireframe' },
  { id: 'android-app', nameKey: 'templates.androidAppName', category: 'Wireframes & mockups', descriptionKey: 'templates.androidAppDesc', build: androidApp, tags: 'android phone material list fab bottom navigation wireframe' },
  { id: 'android-landscape', nameKey: 'templates.androidLandscapeName', category: 'Wireframes & mockups', descriptionKey: 'templates.androidLandscapeDesc', build: androidLandscape, tags: 'android phone landscape chat two pane wireframe' },
  { id: 'ipad-dashboard', nameKey: 'templates.ipadDashboardName', category: 'Wireframes & mockups', descriptionKey: 'templates.ipadDashboardDesc', build: ipadDashboard, tags: 'ipad tablet landscape dashboard sidebar charts wireframe' },
  { id: 'ipad-form', nameKey: 'templates.ipadFormName', category: 'Wireframes & mockups', descriptionKey: 'templates.ipadFormDesc', build: ipadForm, tags: 'ipad tablet portrait form keyboard wireframe' },
  { id: 'android-tablet', nameKey: 'templates.androidTabletName', category: 'Wireframes & mockups', descriptionKey: 'templates.androidTabletDesc', build: androidTablet, tags: 'android tablet landscape email list detail wireframe' },
  { id: 'web-landing', nameKey: 'templates.webLandingName', category: 'Wireframes & mockups', descriptionKey: 'templates.webLandingDesc', build: webLanding, tags: 'website browser landing page hero wireframe' },
  { id: 'desktop-app', nameKey: 'templates.desktopAppName', category: 'Wireframes & mockups', descriptionKey: 'templates.desktopAppDesc', build: desktopApp, tags: 'desktop application window mac windows sidebar wireframe' },
  { id: 'ui-kit', nameKey: 'templates.uiKitName', category: 'Wireframes & mockups', descriptionKey: 'templates.uiKitDesc', build: uiKit, tags: 'components widgets buttons inputs toggles controls wireframe' },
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
