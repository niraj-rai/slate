/**
 * The knowledge center's content: the common kinds of diagram, what each is for, how to read it and
 * what its symbols mean, with an example the app draws itself. Fixed text in every language, so it
 * costs nothing and works offline; Copilot is only for the open questions (see askCopilot.ts).
 */
import type { TKey } from '../i18n';
import { SAMPLE_CODE } from '../dsl/samples';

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
  | 'org';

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
  | 'branch';

export interface Notation {
  /** The notation's key under `kc.<type>.`: its name, and `<key>Desc` its meaning. */
  key: string;
  symbol: SymbolKind;
  /** Common in this kind of diagram, but not something the diagram code draws. */
  notDrawn?: boolean;
}

export interface GuideEntry {
  id: GuideId;
  group: 'process' | 'uml' | 'data' | 'ideas';
  /** The example: diagram code, or a template of the gallery's (by id). */
  example: { code: string } | { template: string };
  notations: Notation[];
  /** Words people search with, in English (the translated name is searched too). */
  tags: string;
}

const ACTIVITY = `flowchart
// Activity diagram: a bar splits the work into parallel paths and joins them again
direction down

Start [shape: start]
Receive order
In stock? [shape: diamond, color: orange]
Fork [shape: bar]
Pack items [color: blue]
Charge card [color: blue]
Join [shape: bar]
Ship order
Cancel order [color: red]
End [shape: end]

Start > Receive order > In stock?
In stock? > Fork: yes
In stock? > Cancel order: no
Fork > Pack items, Charge card
Pack items > Join
Charge card > Join
Join > Ship order > End
Cancel order > End
`;

const USE_CASE = `// Use case diagram: actors outside the system, use cases (ovals) inside it
direction right

Customer [icon: user]
group Online shop [color: gray] {
  Browse products [shape: oval]
  Place order [shape: oval]
  Pay [shape: oval]
  Track delivery [shape: oval]
}
Payment provider [icon: credit-card]

Customer - Browse products
Customer - Place order
Customer - Track delivery
Place order --> Pay: «include»
Pay - Payment provider
`;

const COMPONENT = `// Component diagram: parts of the software and what each depends on
direction right

group Web shop [color: blue] {
  Storefront UI [icon: layout-dashboard]
  Cart [icon: shopping-cart]
}
group Back end [color: green] {
  Orders API [icon: server]
  Catalogue [icon: book-open]
  Payments [icon: credit-card]
}

Storefront UI --> Catalogue: ICatalogue
Storefront UI --> Orders API: IOrders
Cart --> Orders API
Orders API --> Payments: IPayment
`;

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
    group: 'data',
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
  },
];

export const GROUPS: { id: GuideEntry['group']; label: TKey }[] = [
  { id: 'process', label: 'kc.groupProcess' },
  { id: 'uml', label: 'kc.groupUml' },
  { id: 'data', label: 'kc.groupData' },
  { id: 'ideas', label: 'kc.groupIdeas' },
];

export const guideEntry = (id: GuideId) => GUIDE.find((g) => g.id === id)!;

/** A diagram type's own text: `kc.<type>.<part>` (name, purpose, read, a notation's key or its Desc). */
export const guideKey = (id: GuideId, part: string) => `kc.${id}.${part}` as TKey;
