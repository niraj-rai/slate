/** Lightweight Mermaid detection, kept separate so the Mermaid bundle loads only when needed. */
const MERMAID_START =
  /^(graph|flowchart)\s+(TB|TD|BT|RL|LR)\b|^(graph|flowchart-elk)\b|^(sequenceDiagram|erDiagram|classDiagram(-v2)?|stateDiagram(-v2)?|mindmap|gantt|pie|journey|gitGraph|timeline|quadrantChart|requirementDiagram|C4\w+|sankey(-beta)?|xychart(-beta)?|block(-beta)?|packet(-beta)?|architecture(-beta)?|kanban|radar(-beta)?|treemap(-beta)?)\b/;

/** True when the code looks like Mermaid rather than our own diagram language. */
export function isMermaid(code: string): boolean {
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
