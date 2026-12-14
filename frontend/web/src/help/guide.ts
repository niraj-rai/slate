/**
 * The knowledge center's content: the common kinds of diagram, what each is for, how to read it and
 * what its symbols mean, with an example the app draws itself. Fixed text in every language, so it
 * costs nothing and works offline; Copilot is only for the open questions (see askCopilot.ts).
 */
import type { TKey } from '../i18n';
import { SAMPLE_CODE } from '../dsl/samples';
import { ACTIVITY, COMPONENT, USE_CASE } from '../templates/uml';

export type GuideId =
  | 'flowchart'
  | 'activity'
  | 'swimlane'
  | 'bpmn'
  | 'sequence'
  | 'class'
  | 'state'
  | 'usecase'
  | 'component'
  | 'erd'
  | 'architecture'
  | 'mindmap'
  | 'org'
  | 'deployment'
  | 'object'
  | 'package'
  | 'timing'
  | 'communication'
  | 'interaction'
  | 'composite'
  | 'profile'
  | 'neural'
  | 'transformer'
  | 'rl'
  | 'agent'
  | 'genetic'
  | 'safety'
  | 'c4'
  | 'dfd'
  | 'faulttree'
  | 'causalloop'
  | 'decisiontree'
  | 'valuestream'
  | 'sipoc'
  | 'pdca'
  | 'network'
  | 'timeline'
  | 'roadmap'
  | 'gantt'
  | 'kanban'
  | 'journey'
  | 'retro'
  | 'swot'
  | 'fishbone'
  | 'matrix'
  | 'raci'
  | 'lean'
  | 'funnel'
  | 'pyramid'
  | 'venn'
  | 'brainstorm'
  | 'wireframe';

/** The little picture beside a notation (ui/NotationSymbol.tsx draws each). */
export type SymbolKind =
  | 'terminal'
  | 'rect'
  | 'rounded'
  | 'diamond'
  | 'diamond-x'
  | 'diamond-plus'
  | 'parallelogram'
  | 'cylinder'
  | 'arrow'
  | 'arrow-dashed'
  | 'arrow-open'
  | 'arrow-both'
  | 'line'
  | 'line-dotted'
  | 'participant'
  | 'lifeline'
  | 'activation'
  | 'self'
  | 'fragment'
  | 'class'
  | 'inherit'
  | 'realize'
  | 'compose'
  | 'aggregate'
  | 'dot'
  | 'bullseye'
  | 'circle-thin'
  | 'circle-thick'
  | 'bar'
  | 'actor'
  | 'oval'
  | 'boundary'
  | 'component'
  | 'lollipop'
  | 'socket'
  | 'group'
  | 'lane'
  | 'phase'
  | 'table'
  | 'er-one'
  | 'er-many'
  | 'er-zero-one'
  | 'er-zero-many'
  | 'icon-box'
  | 'centre'
  | 'branch'
  | 'node'
  | 'artifact'
  | 'object'
  | 'package'
  | 'timing'
  | 'port'
  | 'frame-ref'
  | 'extension'
  | 'neuron'
  | 'layer'
  | 'genes'
  | 'sticky'
  | 'card'
  | 'column'
  | 'milestone'
  | 'timebar'
  | 'quadrant'
  | 'grid'
  | 'spine'
  | 'funnel'
  | 'pyramid'
  | 'venn'
  | 'cycle'
  | 'genes'
  | 'person'
  | 'datastore'
  | 'and-gate'
  | 'or-gate'
  | 'link-plus'
  | 'link-minus'
  | 'delay'
  | 'device'
  | 'router';

export interface Notation {
  /** The notation's key under `kc.<type>.`: its name, and `<key>Desc` its meaning. */
  key: string;
  symbol: SymbolKind;
  /** Common in this kind of diagram, but not something the diagram code draws. */
  notDrawn?: boolean;
}

export interface GuideEntry {
  id: GuideId;
  group: 'process' | 'uml' | 'data' | 'architecture' | 'ai' | 'planning' | 'business' | 'ideas';
  /**
   * The example: diagram code, a template of the gallery's (by id), or Mermaid code that is drawn as
   * a picture (shown as code, to open in the code panel).
   */
  example: { code: string } | { template: string } | { picture: string };
  notations: Notation[];
  /** Words people search with, in English (the translated name is searched too). */
  tags: string;
}

/*
 * Every entry has text under `kc.<id>.`: name, purpose, read (how to read it), make (how to make one)
 * and each notation's key and `<key>Desc`. A new type is one entry here plus that text in every locale.
 */

const GANTT = `gantt
  title Website relaunch
  dateFormat YYYY-MM-DD
  section Design
    Research      :done, r, 2026-01-05, 10d
    Wireframes    :active, w, after r, 8d
  section Build
    Pages         :f, after w, 15d
    Launch        :milestone, after f, 0d`;

export const GUIDE: GuideEntry[] = [
  {
    id: 'flowchart',
    group: 'process',
    example: { code: SAMPLE_CODE.flowchart },
    tags: 'process decision flow diagram',
    notations: [
      { key: 'terminal', symbol: 'terminal' },
      { key: 'step', symbol: 'rect' },
      { key: 'decision', symbol: 'diamond' },
      { key: 'io', symbol: 'parallelogram', notDrawn: true },
      { key: 'store', symbol: 'cylinder' },
      { key: 'flow', symbol: 'arrow' },
      { key: 'alt', symbol: 'arrow-dashed' },
    ],
  },
  {
    id: 'activity',
    group: 'uml',
    example: { code: ACTIVITY },
    tags: 'uml workflow fork join parallel',
    notations: [
      { key: 'initial', symbol: 'dot' },
      { key: 'action', symbol: 'rounded' },
      { key: 'decision', symbol: 'diamond' },
      { key: 'fork', symbol: 'bar' },
      { key: 'final', symbol: 'bullseye' },
    ],
  },
  {
    id: 'swimlane',
    group: 'process',
    example: { code: SAMPLE_CODE.crossFunctional },
    tags: 'cross functional lanes phases handoff teams roles',
    notations: [
      { key: 'lane', symbol: 'lane' },
      { key: 'phase', symbol: 'phase' },
      { key: 'step', symbol: 'rect' },
      { key: 'handoff', symbol: 'arrow' },
    ],
  },
  {
    id: 'bpmn',
    group: 'process',
    example: { template: 'bpmn' },
    tags: 'business process model notation gateway event pool',
    notations: [
      { key: 'start', symbol: 'circle-thin' },
      { key: 'end', symbol: 'circle-thick' },
      { key: 'task', symbol: 'rounded' },
      { key: 'xor', symbol: 'diamond-x' },
      { key: 'and', symbol: 'diamond-plus' },
      { key: 'flow', symbol: 'arrow' },
      { key: 'message', symbol: 'arrow-dashed' },
    ],
  },
  {
    id: 'sequence',
    group: 'uml',
    example: { code: SAMPLE_CODE.mermaidSequence },
    tags: 'uml interaction messages lifeline sync async',
    notations: [
      { key: 'participant', symbol: 'participant' },
      { key: 'lifeline', symbol: 'lifeline' },
      { key: 'activation', symbol: 'activation', notDrawn: true },
      { key: 'sync', symbol: 'arrow' },
      { key: 'async', symbol: 'arrow-open' },
      { key: 'reply', symbol: 'arrow-dashed' },
      { key: 'self', symbol: 'self' },
      { key: 'fragment', symbol: 'fragment' },
    ],
  },
  {
    id: 'class',
    group: 'uml',
    example: { code: SAMPLE_CODE.mermaidClass },
    tags: 'uml oop object inheritance composition',
    notations: [
      { key: 'box', symbol: 'class' },
      { key: 'inherit', symbol: 'inherit' },
      { key: 'realize', symbol: 'realize' },
      { key: 'compose', symbol: 'compose' },
      { key: 'aggregate', symbol: 'aggregate' },
      { key: 'assoc', symbol: 'line' },
      { key: 'depend', symbol: 'arrow-dashed' },
    ],
  },
  {
    id: 'state',
    group: 'uml',
    example: { code: SAMPLE_CODE.mermaidState },
    tags: 'uml state machine transition event lifecycle',
    notations: [
      { key: 'initial', symbol: 'dot' },
      { key: 'state', symbol: 'rounded' },
      { key: 'transition', symbol: 'arrow' },
      { key: 'self', symbol: 'self' },
      { key: 'final', symbol: 'bullseye' },
    ],
  },
  {
    id: 'usecase',
    group: 'uml',
    example: { code: USE_CASE },
    tags: 'uml use case actor requirements',
    notations: [
      { key: 'actor', symbol: 'actor' },
      { key: 'case', symbol: 'oval' },
      { key: 'boundary', symbol: 'boundary' },
      { key: 'assoc', symbol: 'line' },
      { key: 'include', symbol: 'arrow-dashed' },
      { key: 'extend', symbol: 'arrow-dashed' },
    ],
  },
  {
    id: 'component',
    group: 'uml',
    example: { code: COMPONENT },
    tags: 'uml component interface module dependency',
    notations: [
      { key: 'component', symbol: 'component' },
      { key: 'provided', symbol: 'lollipop', notDrawn: true },
      { key: 'required', symbol: 'socket', notDrawn: true },
      { key: 'depend', symbol: 'arrow-dashed' },
      { key: 'package', symbol: 'group' },
    ],
  },
  {
    id: 'erd',
    group: 'data',
    example: { code: SAMPLE_CODE.erd },
    tags: 'entity relationship database sql crow foot cardinality',
    notations: [
      { key: 'entity', symbol: 'table' },
      { key: 'one', symbol: 'er-one' },
      { key: 'many', symbol: 'er-many' },
      { key: 'zeroOne', symbol: 'er-zero-one', notDrawn: true },
      { key: 'zeroMany', symbol: 'er-zero-many', notDrawn: true },
      { key: 'dashed', symbol: 'line-dotted' },
    ],
  },
  {
    id: 'architecture',
    group: 'architecture',
    example: { code: SAMPLE_CODE.architecture },
    tags: 'system design cloud aws azure gcp services infrastructure',
    notations: [
      { key: 'component', symbol: 'icon-box' },
      { key: 'store', symbol: 'cylinder' },
      { key: 'group', symbol: 'group' },
      { key: 'call', symbol: 'arrow' },
      { key: 'async', symbol: 'arrow-dashed' },
      { key: 'twoWay', symbol: 'arrow-both' },
    ],
  },
  {
    id: 'mindmap',
    group: 'ideas',
    example: { template: 'mindmap' },
    tags: 'mind map ideas brainstorm tree',
    notations: [
      { key: 'centre', symbol: 'centre' },
      { key: 'branch', symbol: 'branch' },
      { key: 'leaf', symbol: 'line' },
    ],
  },
  {
    id: 'org',
    group: 'ideas',
    example: { template: 'org' },
    tags: 'organisation organization hierarchy reporting team',
    notations: [
      { key: 'role', symbol: 'rect' },
      { key: 'reports', symbol: 'line' },
      { key: 'dotted', symbol: 'line-dotted', notDrawn: true },
    ],
  },  {
    id: 'deployment',
    group: 'uml',
    example: { template: 'deployment' },
    tags: 'uml deployment nodes servers devices artifacts infrastructure hardware',
    notations: [
      { key: 'node', symbol: 'node' },
      { key: 'environment', symbol: 'rect' },
      { key: 'artifact', symbol: 'artifact' },
      { key: 'path', symbol: 'line' },
    ],
  },
  {
    id: 'object',
    group: 'uml',
    example: { template: 'object' },
    tags: 'uml object instance snapshot values links',
    notations: [
      { key: 'object', symbol: 'object' },
      { key: 'slot', symbol: 'class' },
      { key: 'link', symbol: 'line' },
    ],
  },
  {
    id: 'package',
    group: 'uml',
    example: { template: 'package' },
    tags: 'uml package namespace modules dependencies import',
    notations: [
      { key: 'package', symbol: 'package' },
      { key: 'nested', symbol: 'group' },
      { key: 'import', symbol: 'arrow-dashed' },
    ],
  },
  {
    id: 'timing',
    group: 'uml',
    example: { template: 'timing' },
    tags: 'uml timing states over time waveform real time constraint',
    notations: [
      { key: 'lifeline', symbol: 'rect' },
      { key: 'state', symbol: 'timing' },
      { key: 'message', symbol: 'arrow-dashed' },
      { key: 'constraint', symbol: 'line' },
    ],
  },
  {
    id: 'communication',
    group: 'uml',
    example: { template: 'communication' },
    tags: 'uml communication collaboration objects numbered messages',
    notations: [
      { key: 'object', symbol: 'object' },
      { key: 'link', symbol: 'line' },
      { key: 'message', symbol: 'arrow' },
    ],
  },
  {
    id: 'interaction',
    group: 'uml',
    example: { template: 'interaction-overview' },
    tags: 'uml interaction overview frames ref sd activity sequence',
    notations: [
      { key: 'frame', symbol: 'fragment' },
      { key: 'ref', symbol: 'frame-ref' },
      { key: 'decision', symbol: 'diamond' },
      { key: 'flow', symbol: 'arrow' },
    ],
  },
  {
    id: 'composite',
    group: 'uml',
    example: { template: 'composite-structure' },
    tags: 'uml composite structure parts ports connectors internal',
    notations: [
      { key: 'part', symbol: 'rect' },
      { key: 'port', symbol: 'port' },
      { key: 'connector', symbol: 'line' },
    ],
  },
  {
    id: 'profile',
    group: 'uml',
    example: { template: 'profile' },
    tags: 'uml profile stereotype metaclass extension tagged values',
    notations: [
      { key: 'stereotype', symbol: 'class' },
      { key: 'metaclass', symbol: 'rect' },
      { key: 'extension', symbol: 'extension' },
    ],
  },
  {
    id: 'neural',
    group: 'ai',
    example: { template: 'neural-network' },
    tags: 'neural network deep learning layers neurons perceptron mlp cnn rnn weights',
    notations: [
      { key: 'neuron', symbol: 'neuron' },
      { key: 'layer', symbol: 'layer' },
      { key: 'weight', symbol: 'line' },
      { key: 'flow', symbol: 'arrow' },
    ],
  },
  {
    id: 'transformer',
    group: 'ai',
    example: { template: 'transformer' },
    tags: 'transformer attention encoder decoder llm gpt bert self-attention',
    notations: [
      { key: 'embedding', symbol: 'rounded' },
      { key: 'attention', symbol: 'rounded' },
      { key: 'norm', symbol: 'rect' },
      { key: 'residual', symbol: 'arrow-dashed' },
      { key: 'stack', symbol: 'group' },
    ],
  },
  {
    id: 'rl',
    group: 'ai',
    example: { template: 'rl-loop' },
    tags: 'reinforcement learning agent environment reward policy rlhf loop',
    notations: [
      { key: 'agent', symbol: 'rounded' },
      { key: 'environment', symbol: 'rect' },
      { key: 'action', symbol: 'arrow' },
      { key: 'reward', symbol: 'arrow-dashed' },
      { key: 'loop', symbol: 'cycle' },
    ],
  },
  {
    id: 'agent',
    group: 'ai',
    example: { template: 'agent-loop' },
    tags: 'ai agent agentic loop react tools llm planner memory router handoff guardrails human in the loop',
    notations: [
      { key: 'goal', symbol: 'rect' },
      { key: 'model', symbol: 'rounded' },
      { key: 'tool', symbol: 'rect' },
      { key: 'decision', symbol: 'diamond' },
      { key: 'memory', symbol: 'cylinder' },
      { key: 'loop', symbol: 'cycle' },
      { key: 'handoff', symbol: 'arrow-dashed' },
    ],
  },
  {
    id: 'genetic',
    group: 'ai',
    example: { template: 'genetic-algorithm' },
    tags: 'genetic algorithm evolutionary evolution population fitness selection crossover mutation neuroevolution neat',
    notations: [
      { key: 'population', symbol: 'rect' },
      { key: 'fitness', symbol: 'rounded' },
      { key: 'selection', symbol: 'diamond' },
      { key: 'chromosome', symbol: 'genes' },
      { key: 'generation', symbol: 'cycle' },
    ],
  },
  {
    id: 'safety',
    group: 'ai',
    example: { template: 'alignment' },
    tags: 'ai safety alignment oversight interpretability defence in depth swiss cheese risk constitutional debate agi asi',
    notations: [
      { key: 'goal', symbol: 'rounded' },
      { key: 'failure', symbol: 'rounded' },
      { key: 'safeguard', symbol: 'rect' },
      { key: 'check', symbol: 'diamond' },
      { key: 'oversight', symbol: 'actor' },
      { key: 'feedback', symbol: 'arrow-dashed' },
    ],
  },
  {
    id: 'c4',
    group: 'architecture',
    example: { template: 'c4-container' },
    tags: 'c4 model context container component software architecture system landscape simon brown',
    notations: [
      { key: 'person', symbol: 'person' },
      { key: 'system', symbol: 'rounded' },
      { key: 'container', symbol: 'rounded' },
      { key: 'external', symbol: 'rect' },
      { key: 'boundary', symbol: 'group' },
      { key: 'relationship', symbol: 'arrow-dashed' },
    ],
  },
  {
    id: 'dfd',
    group: 'architecture',
    example: { template: 'dfd' },
    tags: 'data flow diagram dfd process data store external entity threat model stride trust boundary',
    notations: [
      { key: 'external', symbol: 'rect' },
      { key: 'process', symbol: 'circle-thin' },
      { key: 'store', symbol: 'datastore' },
      { key: 'flow', symbol: 'arrow' },
      { key: 'boundary', symbol: 'line-dotted' },
    ],
  },
  {
    id: 'decisiontree',
    group: 'process',
    example: { template: 'decision-tree' },
    tags: 'decision tree yes no branches choice outcome',
    notations: [
      { key: 'question', symbol: 'diamond' },
      { key: 'answer', symbol: 'arrow' },
      { key: 'outcome', symbol: 'rounded' },
    ],
  },
  {
    id: 'valuestream',
    group: 'process',
    example: { template: 'value-stream' },
    tags: 'value stream map vsm lean lead time waste',
    notations: [
      { key: 'process', symbol: 'rect' },
      { key: 'inventory', symbol: 'pyramid' },
      { key: 'flow', symbol: 'arrow' },
      { key: 'timeline', symbol: 'timebar' },
    ],
  },
  {
    id: 'sipoc',
    group: 'process',
    example: { template: 'sipoc' },
    tags: 'sipoc six sigma suppliers inputs process outputs customers',
    notations: [
      { key: 'column', symbol: 'column' },
      { key: 'item', symbol: 'card' },
    ],
  },
  {
    id: 'pdca',
    group: 'process',
    example: { template: 'pdca' },
    tags: 'pdca plan do check act deming cycle improvement loop',
    notations: [
      { key: 'stage', symbol: 'rounded' },
      { key: 'cycle', symbol: 'cycle' },
    ],
  },
  {
    id: 'network',
    group: 'architecture',
    example: { template: 'network' },
    tags: 'network it infrastructure lan wifi firewall router switch topology',
    notations: [
      { key: 'device', symbol: 'router' },
      { key: 'zone', symbol: 'group' },
      { key: 'link', symbol: 'line' },
    ],
  },
  {
    id: 'timeline',
    group: 'planning',
    example: { template: 'timeline' },
    tags: 'timeline milestones history dates events chronology mermaid',
    notations: [
      { key: 'axis', symbol: 'line' },
      { key: 'event', symbol: 'milestone' },
      { key: 'section', symbol: 'phase' },
    ],
  },
  {
    id: 'roadmap',
    group: 'planning',
    example: { template: 'roadmap' },
    tags: 'roadmap product plan quarters themes strategy',
    notations: [
      { key: 'period', symbol: 'phase' },
      { key: 'track', symbol: 'lane' },
      { key: 'item', symbol: 'timebar' },
    ],
  },
  {
    id: 'gantt',
    group: 'planning',
    example: { picture: GANTT },
    tags: 'gantt schedule project plan tasks dependencies dates mermaid',
    notations: [
      { key: 'task', symbol: 'timebar' },
      { key: 'milestone', symbol: 'milestone' },
      { key: 'depend', symbol: 'arrow' },
    ],
  },
  {
    id: 'kanban',
    group: 'planning',
    example: { template: 'kanban' },
    tags: 'kanban board tasks columns agile scrum todo mermaid',
    notations: [
      { key: 'column', symbol: 'column' },
      { key: 'card', symbol: 'card' },
    ],
  },
  {
    id: 'journey',
    group: 'planning',
    example: { template: 'journey' },
    tags: 'customer journey map ux experience stages touchpoints emotions',
    notations: [
      { key: 'stage', symbol: 'phase' },
      { key: 'row', symbol: 'lane' },
      { key: 'note', symbol: 'sticky' },
    ],
  },
  {
    id: 'retro',
    group: 'planning',
    example: { template: 'retro' },
    tags: 'retrospective retro agile scrum went well improve actions',
    notations: [
      { key: 'column', symbol: 'column' },
      { key: 'note', symbol: 'sticky' },
    ],
  },
  {
    id: 'swot',
    group: 'business',
    example: { template: 'swot' },
    tags: 'swot strengths weaknesses opportunities threats strategy analysis',
    notations: [
      { key: 'quadrant', symbol: 'quadrant' },
      { key: 'point', symbol: 'sticky' },
    ],
  },
  {
    id: 'fishbone',
    group: 'business',
    example: { template: 'fishbone' },
    tags: 'fishbone ishikawa cause effect root cause quality',
    notations: [
      { key: 'head', symbol: 'rect' },
      { key: 'spine', symbol: 'spine' },
      { key: 'cause', symbol: 'line' },
    ],
  },
  {
    id: 'matrix',
    group: 'business',
    example: { template: 'eisenhower' },
    tags: '2x2 matrix quadrant eisenhower stakeholder priority urgent important power interest',
    notations: [
      { key: 'axes', symbol: 'quadrant' },
      { key: 'item', symbol: 'sticky' },
    ],
  },
  {
    id: 'raci',
    group: 'business',
    example: { template: 'raci' },
    tags: 'raci responsibility matrix roles responsible accountable consulted informed',
    notations: [
      { key: 'grid', symbol: 'grid' },
      { key: 'letter', symbol: 'rect' },
    ],
  },
  {
    id: 'lean',
    group: 'business',
    example: { template: 'lean' },
    tags: 'lean canvas business model startup problem solution',
    notations: [
      { key: 'block', symbol: 'grid' },
      { key: 'note', symbol: 'sticky' },
    ],
  },
  {
    id: 'funnel',
    group: 'business',
    example: { template: 'funnel' },
    tags: 'funnel sales marketing conversion stages',
    notations: [
      { key: 'stage', symbol: 'funnel' },
    ],
  },
  {
    id: 'pyramid',
    group: 'business',
    example: { template: 'pyramid' },
    tags: 'pyramid hierarchy levels layers vision',
    notations: [
      { key: 'level', symbol: 'pyramid' },
    ],
  },
  {
    id: 'venn',
    group: 'business',
    example: { template: 'venn' },
    tags: 'venn overlap sets circles comparison',
    notations: [
      { key: 'set', symbol: 'venn' },
    ],
  },
  {
    id: 'brainstorm',
    group: 'ideas',
    example: { template: 'brainstorm' },
    tags: 'brainstorm ideas stickies sticky notes workshop affinity',
    notations: [
      { key: 'topic', symbol: 'centre' },
      { key: 'idea', symbol: 'sticky' },
      { key: 'cluster', symbol: 'group' },
    ],
  },
  {
    id: 'wireframe',
    group: 'ideas',
    example: { template: 'iphone-app' },
    tags: 'wireframe mockup prototype screen ui ux mobile web app layout',
    notations: [
      { key: 'device', symbol: 'device' },
      { key: 'block', symbol: 'rect' },
      { key: 'flow', symbol: 'arrow' },
    ],
  },
  {
    id: 'faulttree',
    group: 'process',
    example: { template: 'fault-tree' },
    tags: 'fault tree analysis fta and or gate reliability safety risk failure root cause probability',
    notations: [
      { key: 'top', symbol: 'rect' },
      { key: 'and', symbol: 'and-gate' },
      { key: 'or', symbol: 'or-gate' },
      { key: 'basic', symbol: 'circle-thin' },
      { key: 'undeveloped', symbol: 'diamond' },
    ],
  },
  {
    id: 'causalloop',
    group: 'business',
    example: { template: 'causal-loop' },
    tags: 'causal loop diagram cld systems thinking feedback reinforcing balancing delay',
    notations: [
      { key: 'variable', symbol: 'rounded' },
      { key: 'positive', symbol: 'link-plus' },
      { key: 'negative', symbol: 'link-minus' },
      { key: 'reinforcing', symbol: 'cycle' },
      { key: 'balancing', symbol: 'cycle' },
      { key: 'delay', symbol: 'delay' },
    ],
  },
];

export const GROUPS: { id: GuideEntry['group']; label: TKey }[] = [
  { id: 'process', label: 'kc.groupProcess' },
  { id: 'uml', label: 'kc.groupUml' },
  { id: 'data', label: 'kc.groupData' },
  { id: 'architecture', label: 'kc.groupArchitecture' },
  { id: 'ai', label: 'kc.groupAi' },
  { id: 'planning', label: 'kc.groupPlanning' },
  { id: 'business', label: 'kc.groupBusiness' },
  { id: 'ideas', label: 'kc.groupIdeas' },
];

export const guideEntry = (id: GuideId) => GUIDE.find((g) => g.id === id)!;

/** A diagram type's own text: `kc.<type>.<part>` (name, purpose, read, make, a notation's key or its Desc). */
export const guideKey = (id: GuideId, part: string) => `kc.${id}.${part}` as TKey;
