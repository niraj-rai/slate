/** Lightweight Mermaid detection, kept separate so the Mermaid bundle loads only when needed. */
const MERMAID_START =
  /^(graph|flowchart)\s+(TB|TD|BT|RL|LR)\b|^(graph|flowchart-elk)\b|^(sequenceDiagram|erDiagram|classDiagram(-v2)?|stateDiagram(-v2)?|mindmap|gantt|pie|journey|gitGraph|timeline|quadrantChart|requirementDiagram|C4\w+|sankey(-beta)?|xychart(-beta)?|block(-beta)?|packet(-beta)?|architecture(-beta)?|kanban|radar(-beta)?|treemap(-beta)?)\b/;

/** Mermaid's C4 headers; C4-PlantUML code has none but starts with `@startuml`. */
const C4_HEADER = /^C4(Context|Container|Component|Dynamic|Deployment)\b/;
/** A line that calls a C4 macro (an element, a boundary or a relationship), or includes C4-PlantUML. */
const C4_LINE = /^((Person|System|Container|Component|Rel|BiRel|Enterprise_Boundary|System_Boundary|Container_Boundary|Boundary|Deployment_Node|Node)\w*\s*\(|!include\S*\s+\S*C4)/;

/**
 * True when the code is a C4 diagram: Mermaid's `C4Context`, `C4Container`, `C4Component`, `C4Dynamic` or
 * `C4Deployment`, or C4-PlantUML (`@startuml` … `@enduml` with C4 macros), which uses the same macros.
 */
export function isC4(code: string): boolean {
  const lines = code.split('\n').map((l) => l.trim());
  const first = lines.findIndex((l) => l && !l.startsWith('%%') && !l.startsWith("'"));
  if (first < 0) return false;
  if (C4_HEADER.test(lines[first])) return true;
  return /^@startuml\b/i.test(lines[first]) && lines.some((l) => C4_LINE.test(l));
}

/** True when the code looks like Mermaid rather than our own diagram language (C4-PlantUML too: it is drawn the same way). */
export function isMermaid(code: string): boolean {
  if (isC4(code)) return true;
  const lines = code.split('\n');
  let i = 0;
  // skip front-matter and comments
  if (lines[0]?.trim() === '---') {
    i = 1;
    while (i < lines.length && lines[i].trim() !== '---') i++;
    i++;
  }
  for (; i < lines.length; i++) {
    const l = lines[i].trim();
    if (!l || l.startsWith('%%')) continue;
    return MERMAID_START.test(l);
  }
  return false;
}
