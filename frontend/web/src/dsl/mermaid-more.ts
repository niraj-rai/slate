import type { MermaidResult } from './mermaid';
import { ganttElements, ganttFromDb } from './mermaid-gantt';
import { journeyElements, journeyFromDb } from './mermaid-journey';
import { quadrantElements, quadrantFromDb } from './mermaid-quadrant';
import { requirementDiagram } from './mermaid-requirement';
import { blockElements, blocksFromDb } from './mermaid-block';
import { architectureElements, architectureFromDb } from './mermaid-architecture';

/**
 * More Mermaid diagram types drawn as editable shapes, each in a file of its own: Gantt charts,
 * user journeys, quadrant charts, requirement, block and architecture diagrams. Returns null for a
 * type with no converter here, which Mermaid then draws as a picture.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function convertMore(type: string, db: any, clean: (s: unknown) => string): MermaidResult | null {
  switch (type) {
    case 'gantt': {
      const chart = ganttFromDb(db, clean);
      return { kind: 'elements', type, build: (style) => ganttElements(chart, style) };
    }
    case 'journey': {
      const journey = journeyFromDb(db, clean);
      return { kind: 'elements', type, build: (style) => journeyElements(journey, style) };
    }
    case 'quadrantChart': {
      const chart = quadrantFromDb(db, clean);
      return { kind: 'elements', type, build: (style) => quadrantElements(chart, style) };
    }
    case 'requirement':
      return { kind: 'diagram', type, diagram: requirementDiagram(db, clean) };
    case 'block': {
      const { root, edges } = blocksFromDb(db, clean);
      return { kind: 'elements', type, build: (style) => blockElements(root, edges, style) };
    }
    case 'architecture': {
      const arch = architectureFromDb(db, clean);
      return { kind: 'elements', type, build: (style) => architectureElements(arch, style) };
    }
    default:
      return null;
  }
}
