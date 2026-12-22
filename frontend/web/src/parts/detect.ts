import type { XElement } from '../types';
import { findPart, type PartSetId } from './sets';
import { diagramCode, diagramIds, diagramOf, likeness } from '../dsl/diagrams';
import { isC4 } from '../dsl/mermaid-detect';
import { TEMPLATES } from '../templates/templates';
import { GUIDE } from '../help/guide';

/*
 * Which kind of diagram a board is, so the parts panel can offer that kind's parts. In order:
 *  1. the template the board (or the selection) was made from, which templates leave on their
 *     elements (`meta.template`), or whose code a diagram's code matches;
 *  2. the kind of a diagram's code (our language's first line, or Mermaid's diagram type);
 *  3. the parts placed from the panel (`meta.part`);
 *  4. what's on the board: crow's feet make an ERD, stickies in columns a kanban board, and so on.
 * With a selection of another kind than the whole board (a board can hold several diagrams), the
 * selection's kind wins.
 */

export type DetectedFrom = 'template' | 'code' | 'parts' | 'content' | 'none';
export interface Detection {
  set: PartSetId;
  from: DetectedFrom;
}

/** The part set for each template of the gallery and each guide of the knowledge center. */
export const TEMPLATE_SETS: Record<string, PartSetId> = {
  // AI & agents, software architecture
  'animated-agents': 'architecture',
  rag: 'architecture',
  'tool-agent': 'architecture',
  'multi-agent': 'architecture',
  mcp: 'architecture',
  'llm-gateway': 'architecture',
  'agent-sequence': 'sequence',
  mlops: 'architecture',
  agent: 'agent',
  'agent-loop': 'agent',
  'planner-executor': 'agent',
  'agent-memory': 'agent',
  'router-handoff': 'agent',
  'human-in-the-loop': 'agent',
  'eval-loop': 'agent',
  guardrails: 'agent',
  'knowledge-graph': 'architecture',
  'enterprise-knowledge-graph': 'architecture',
  'graph-rag': 'architecture',
  'itops-knowledge-graph': 'architecture',
  'product-knowledge-graph': 'architecture',
  'incident-knowledge-graph': 'architecture',
  'aiops-agents': 'agent',
  'predictive-remediation': 'architecture',
  'neural-network': 'neural',
  neural: 'neural',
  cnn: 'neural',
  'rnn-lstm': 'neural',
  transformer: 'neural',
  attention: 'neural',
  moe: 'neural',
  diffusion: 'architecture',
  'fine-tuning': 'architecture',
  embeddings: 'architecture',
  'rl-loop': 'architecture',
  rl: 'architecture',
  rlhf: 'architecture',
  genetic: 'flowchart',
  'genetic-algorithm': 'flowchart',
  neuroevolution: 'neural',
  'neuro-symbolic': 'neural',
  'cognitive-architecture': 'agent',
  'self-improvement': 'flowchart',
  'capability-levels': 'architecture',
  takeoff: 'architecture',
  safety: 'flowchart',
  alignment: 'flowchart',
  'ai-debate': 'agent',
  constitutional: 'flowchart',
  'swiss-cheese': 'flowchart',
  interpretability: 'neural',
  'risk-management': 'flowchart',
  c4: 'c4',
  'c4-context': 'c4',
  'c4-container': 'c4',
  'c4-component': 'c4',
  kubernetes: 'architecture',
  'zero-trust': 'architecture',
  'threat-model': 'flowchart',
  'data-pipeline': 'architecture',
  dfd: 'flowchart',
  'star-schema': 'erd',
  // data engineering, AI data and data science
  'batch-etl': 'architecture',
  'streaming-pipeline': 'architecture',
  'lambda-architecture': 'architecture',
  'kappa-architecture': 'architecture',
  medallion: 'architecture',
  'modern-data-stack': 'architecture',
  cdc: 'architecture',
  'data-mesh': 'architecture',
  'orchestration-dag': 'flowchart',
  'data-observability': 'architecture',
  'reverse-etl': 'architecture',
  'data-lineage': 'architecture',
  'snowflake-schema': 'erd',
  'rag-ingestion': 'architecture',
  'embedding-pipeline': 'architecture',
  'feature-store': 'architecture',
  'llm-finetune-data': 'architecture',
  'labeling-loop': 'architecture',
  'synthetic-data': 'architecture',
  'llm-eval-pipeline': 'architecture',
  'agent-data-flow': 'architecture',
  'pii-redaction': 'architecture',
  'crisp-dm': 'flowchart',
  'ml-lifecycle': 'architecture',
  'feature-engineering': 'architecture',
  'data-split': 'architecture',
  'experiment-tracking': 'architecture',
  'mlops-platform': 'architecture',
  'ab-testing': 'flowchart',
  'drift-retraining': 'architecture',
  'batch-vs-realtime': 'architecture',
  'notebook-to-production': 'swimlane',
  'chen-er': 'erd',
  'cloud-arch': 'architecture',
  microservices: 'architecture',
  aws: 'architecture',
  azure: 'architecture',
  gcp: 'architecture',
  'event-driven': 'architecture',
  cicd: 'architecture',
  network: 'architecture',
  architecture: 'architecture',
  // flowcharts
  flowchart: 'flowchart',
  activity: 'flowchart',
  'signup-flow': 'flowchart',
  'decision-tree': 'flowchart',
  'user-flow': 'flowchart',
  swimlane: 'swimlane',
  'cross-functional': 'swimlane',
  bpmn: 'bpmn',
  // UML and data
  sequence: 'sequence',
  erd: 'erd',
  class: 'class',
  state: 'state',
  usecase: 'usecase',
  component: 'component',
  deployment: 'deployment',
  object: 'class',
  package: 'package',
  timing: 'sequence',
  communication: 'class',
  'interaction-overview': 'flowchart',
  interaction: 'flowchart',
  'composite-structure': 'class',
  composite: 'class',
  profile: 'class',
  // process and business
  fishbone: 'business',
  'value-stream': 'business',
  sipoc: 'business',
  raci: 'business',
  pdca: 'business',
  funnel: 'business',
  org: 'org',
  // planning and strategy
  roadmap: 'planning',
  timeline: 'planning',
  journey: 'planning',
  'journey-scores': 'planning',
  swot: 'planning',
  eisenhower: 'planning',
  lean: 'planning',
  pyramid: 'planning',
  venn: 'planning',
  stakeholder: 'planning',
  gantt: 'planning',
  pert: 'planning',
  'okr-tree': 'org',
  'impact-effort': 'planning',
  bcg: 'planning',
  pestle: 'planning',
  'five-forces': 'planning',
  'decision-matrix': 'planning',
  'business-model-canvas': 'planning',
  flywheel: 'business',
  'service-blueprint': 'business',
  'fault-tree': 'flowchart',
  'causal-loop': 'brainstorm',
  affinity: 'brainstorm',
  'empathy-map': 'brainstorm',
  'concept-map': 'brainstorm',
  'story-map': 'kanban',
  sitemap: 'org',
  // ideas, agile
  brainstorm: 'brainstorm',
  meeting: 'brainstorm',
  mindmap: 'mindmap',
  kanban: 'kanban',
  retro: 'kanban',
  // wireframes and mockups
  'iphone-app': 'mobile',
  'mobile-flow': 'mobile',
  'iphone-landscape': 'mobile',
  'android-app': 'mobile',
  'android-landscape': 'mobile',
  'ipad-dashboard': 'mobile',
  'ipad-form': 'mobile',
  'android-tablet': 'mobile',
  'web-landing': 'wireframe',
  'desktop-app': 'wireframe',
  'ui-kit': 'wireframe',
  deck: 'slides',
  // the knowledge center's kinds that aren't a template's id
  decisiontree: 'flowchart',
  valuestream: 'business',
  matrix: 'planning',
  faulttree: 'flowchart',
  causalloop: 'brainstorm',
  wireframe: 'wireframe',
};

/** Diagram code of the templates and the guides' examples, to recognise a copy of one. */
let known: [string, string][] | null = null;
const knownCode = () =>
  (known ??= [
    ...TEMPLATES.filter((tpl) => tpl.code).map((tpl): [string, string] => [tpl.id, tpl.code!]),
    ...GUIDE.flatMap((g): [string, string][] => ('code' in g.example ? [[g.id, g.example.code]] : [])),
  ]);

/** The first meaningful line of diagram code, lower case. */
function firstLine(code: string): string {
  const lines = code.split('\n');
  let i = 0;
  if (lines[0]?.trim() === '---') {
    i = 1;
    while (i < lines.length && lines[i].trim() !== '---') i++;
    i++;
  }
  for (; i < lines.length; i++) {
    const l = lines[i].trim();
    if (!l || l.startsWith('%%') || l.startsWith('//') || l.startsWith('#')) continue;
    return l.toLowerCase();
  }
  return '';
}

/** The kind of diagram some diagram code draws: Mermaid's diagram types and our language's. */
export function kindOfCode(code: string): PartSetId | undefined {
  if (!code.trim()) return undefined;
  const first = firstLine(code);
  const word = first.split(/[\s:{[]/)[0];
  // Mermaid
  if (word === 'sequencediagram') return 'sequence';
  if (word === 'erdiagram') return 'erd';
  if (word.startsWith('classdiagram')) return 'class';
  if (word.startsWith('statediagram')) return 'state';
  if (word === 'mindmap') return 'mindmap';
  if (word === 'kanban') return 'kanban';
  // C4: Mermaid's C4 diagrams, or C4-PlantUML
  if (isC4(code)) return 'c4';
  if (word.startsWith('architecture')) return 'architecture';
  if (['gantt', 'timeline', 'journey', 'quadrantchart'].includes(word)) return 'planning';
  // our language
  if (word === 'sequence' || word === 'sequence-diagram') return 'sequence';
  if (word === 'erd' || word === 'entity-relationship') return 'erd';
  if (['swimlane', 'swimlanes', 'lanes', 'cross-functional'].includes(word)) return 'swimlane';
  // a flowchart (ours or Mermaid's) mostly of icons is an architecture diagram
  const nodes = code.split('\n').filter((l) => /\[[^\]]*\b\w+\s*:/.test(l) || /^\s*[\w ]+\s*$/.test(l));
  const icons = code.split('\n').filter((l) => /\[[^\]]*\bicon\s*:/.test(l)).length;
  const decisions = /shape\s*:\s*(diamond|rhombus)|\{[^}]*\}/i.test(code) && !/\bgroup\b/.test(code);
  if (icons >= 2 && icons >= nodes.length * 0.4 && !decisions) return 'architecture';
  return 'flowchart';
}

/** The template or guide whose code this is (nearly), if any. */
function knownCodeSet(code: string): PartSetId | undefined {
  let best: string | undefined;
  let score = 0.6;
  for (const [id, other] of knownCode()) {
    const s = likeness(code, other);
    if (s >= score) {
      best = id;
      score = s;
    }
  }
  return best ? TEMPLATE_SETS[best] : undefined;
}

/** The value with the most weight, if any has more than `min`. */
function top<K>(votes: Map<K, number>, min = 0): K | undefined {
  let best: K | undefined;
  let n = min;
  for (const [k, v] of votes)
    if (v > n) {
      best = k;
      n = v;
    }
  return best;
}

const add = <K>(m: Map<K, number>, k: K | undefined, n = 1) => k !== undefined && m.set(k, (m.get(k) ?? 0) + n);

const inside = (e: XElement, f: XElement) => e.x >= f.x - 1 && e.y >= f.y - 1 && e.x + e.width <= f.x + f.width + 1 && e.y + e.height <= f.y + f.height + 1;

/** A vertical dashed line at least 120 tall: a sequence diagram's lifeline. */
export function isLifeline(e: XElement): boolean {
  if ((e.type !== 'line' && e.type !== 'arrow') || e.strokeStyle === 'solid' || (e.points?.length ?? 0) !== 2) return false;
  const [a, b] = e.points!;
  return Math.abs(a[0] - b[0]) < 2 && Math.abs(a[1] - b[1]) >= 120 && (e.endArrowhead ?? 'none') === 'none';
}

/** Guesses the kind from the shapes alone. */
function fromContent(els: XElement[]): PartSetId | undefined {
  const score = new Map<PartSetId, number>();
  const frames = els.filter((e) => e.type === 'frame');
  const stickies = els.filter((e) => e.type === 'sticky');
  const framed = new Set<string>();
  let columns = 0;
  for (const f of frames) {
    const held = stickies.filter((s) => inside(s, f));
    held.forEach((s) => framed.add(s.id));
    if (held.length) columns++;
  }
  if (columns >= 2) add(score, 'kanban', 4 * columns);
  const loose = stickies.length - framed.size;
  if (loose >= 3) add(score, 'brainstorm', loose);
  // wide frames of a screen's shape, not holding stickies: slides
  const slides = frames.filter((f) => f.width >= 400 && Math.abs(f.width / f.height - 16 / 9) < 0.25).length;
  if (slides && !columns) add(score, 'slides', 3 * slides);
  let lifelines = 0;
  for (const e of els) {
    if (e.type === 'icon') {
      const set = e.icon?.id.split(':')[0];
      if (set === 'aws' || set === 'azure' || set === 'gcp') add(score, 'architecture', 3);
      else if (/battery|wifi|signal/.test(e.icon?.id ?? '')) add(score, 'mobile', 3);
      else add(score, 'architecture', 0.5);
    }
    if (e.type === 'arrow' || e.type === 'line') {
      const heads = [e.startArrowhead, e.endArrowhead];
      if (heads.includes('crowfoot')) add(score, 'erd', 4);
      if (heads.includes('triangle-outline') || heads.includes('diamond') || heads.includes('diamond-outline')) add(score, 'class', 3);
      if (isLifeline(e)) lifelines++;
      else if (e.routing === 'curved' && heads.every((h) => !h || h === 'none')) add(score, 'mindmap', 1.5);
      else if (e.routing === 'elbow' && heads.every((h) => !h || h === 'none')) add(score, 'org', 1.5);
      else if (e.startBinding || e.endBinding) add(score, 'flowchart', 0.5);
    }
    if (e.type === 'diamond') add(score, 'flowchart', 2);
    if (e.type === 'cylinder') add(score, 'architecture', 1);
  }
  if (lifelines >= 2) add(score, 'sequence', 3 * lifelines);
  // lanes: two or more wide rows stacked on the same left edge
  const rows = els.filter((e) => e.type === 'rectangle' && e.width >= 500 && e.width >= e.height * 3);
  const byLeft = new Map<number, number>();
  rows.forEach((r) => add(byLeft, Math.round(r.x / 10)));
  if ((top(byLeft) !== undefined && byLeft.get(top(byLeft)!)! >= 2)) add(score, 'swimlane', 5);
  return top(score, 1.9);
}

/** Works out the kind of diagram of a set of elements, or nothing to go on. */
function detectIn(els: XElement[], boardCode: string): Detection | undefined {
  if (!els.length) return undefined;
  // 1. templates: left on build templates' elements, or recognised by a diagram's code
  const templates = new Map<PartSetId, number>();
  for (const e of els) if (typeof e.meta?.template === 'string') add(templates, TEMPLATE_SETS[e.meta.template]);
  const codes = new Map<PartSetId, number>();
  const ids = diagramIds(els);
  for (const id of ids) {
    const code = diagramCode(els, id, boardCode);
    if (!code) continue;
    const weight = els.filter((e) => diagramOf(e) === id).length;
    const known = knownCodeSet(code);
    if (known) add(templates, known, weight);
    else add(codes, kindOfCode(code), weight);
  }
  const tpl = top(templates);
  if (tpl) return { set: tpl, from: 'template' };
  // 2. a diagram's code
  const code = top(codes);
  if (code) return { set: code, from: 'code' };
  // 3. parts placed from the panel
  const parts = new Map<PartSetId, number>();
  for (const e of els) if (typeof e.meta?.part === 'string') add(parts, findPart(e.meta.part)?.set.id);
  const part = top(parts);
  if (part) return { set: part, from: 'parts' };
  // 4. what's there
  const content = fromContent(els);
  return content ? { set: content, from: 'content' } : undefined;
}

/**
 * The kind of diagram to offer parts for: the selection's, else the board's, else a flowchart
 * (`from: 'none'`). `boardCode` is the board's own code, for boards from before per-diagram code.
 */
export function detectDiagramType(elements: XElement[], boardCode = '', selectedIds: string[] = []): Detection {
  const board = detectIn(elements, boardCode);
  if (selectedIds.length) {
    const sel = new Set(selectedIds);
    const picked = elements.filter((e) => sel.has(e.id));
    // a selected element of a diagram stands for the whole diagram, whose anchor holds its code
    const diagrams = new Set(picked.map(diagramOf).filter(Boolean));
    const scope = elements.filter((e) => sel.has(e.id) || diagrams.has(diagramOf(e)));
    const found = detectIn(scope, boardCode);
    // the selection decides when it's of another kind than the board as a whole
    if (found && found.set !== board?.set) return found;
  }
  // the board's own code alone (the code panel's text, with nothing drawn from it) doesn't count
  return board ?? { set: 'flowchart', from: 'none' };
}
