import type { Diagram, Direction, EdgeDef, NodeDef } from './parser';

/**
 * Mermaid requirement diagrams as an ordinary laid-out diagram: a box for each requirement (its
 * kind, name, id, text, risk and how it's checked) and each element (its type and document), and
 * the relationships between them as labelled arrows. The labels follow Mermaid's own wording, as
 * the notation does.
 */

interface ReqNode {
  id: string;
  name?: string;
  /** Requirement, Functional Requirement… for requirements; any type for elements */
  type?: string;
  requirementId?: string;
  text?: string;
  risk?: string;
  verifyMethod?: string;
  docRef?: string;
}
interface ReqEdge {
  start?: string;
  end?: string;
  label?: string;
}

const DIRS: Record<string, Direction> = { LR: 'right', RL: 'left', TB: 'down', TD: 'down', BT: 'up' };
const KINDS = ['Requirement', 'Functional Requirement', 'Interface Requirement', 'Performance Requirement', 'Physical Requirement', 'Design Constraint'];

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function requirementDiagram(db: any, clean: (s: unknown) => string): Diagram {
  const data = db.getData?.() as { nodes?: ReqNode[]; edges?: ReqEdge[] } | undefined;
  const d: Diagram = { kind: 'flowchart', direction: DIRS[db.getDirection?.() ?? 'TB'] ?? 'down', nodes: new Map(), groups: new Map(), edges: [], tables: new Map(), errors: [] };
  const title = db.getDiagramTitle?.() as string | undefined;
  if (title) d.title = clean(title);
  for (const n of data?.nodes ?? []) {
    const isReq = KINDS.includes(n.type ?? '') || n.requirementId !== undefined;
    const lines = isReq
      ? [`«${n.type ?? 'Requirement'}»`, clean(n.name ?? n.id), n.requirementId && `ID: ${clean(n.requirementId)}`, n.text && `Text: ${clean(n.text)}`, n.risk && `Risk: ${n.risk}`, n.verifyMethod && `Verification: ${n.verifyMethod}`]
      : ['«Element»', clean(n.name ?? n.id), n.type && `Type: ${clean(n.type)}`, n.docRef && `Doc ref: ${clean(n.docRef)}`];
    const def: NodeDef = { name: n.id, attrs: { label: lines.filter(Boolean).join('\n'), shape: 'rectangle', color: isReq ? 'purple' : 'teal' }, line: 0 };
    d.nodes.set(n.id, def);
  }
  for (const e of data?.edges ?? []) {
    if (!e.start || !e.end || !d.nodes.has(e.start) || !d.nodes.has(e.end)) continue;
    const label = clean(e.label).replace(/^<<(.*)>>$/, '«$1»');
    const contains = /contains/.test(label);
    const edge: EdgeDef = {
      from: e.start,
      to: e.end,
      label: label || undefined,
      startArrow: contains,
      endArrow: !contains,
      // `contains` is a solid line from the part's container; the rest are dashed arrows
      dashed: !contains,
      startHead: contains ? 'dot' : 'none',
      endHead: contains ? 'none' : 'arrow',
      line: 0,
    };
    d.edges.push(edge);
  }
  return d;
}
