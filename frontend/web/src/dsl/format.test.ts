import { describe, expect, it } from 'vitest';
import { formatCode } from './format';
import { parseDiagram } from './parser';
import { SAMPLE_CODE } from './samples';

/** What a diagram means, independent of layout. */
const meaning = (code: string) => {
  const d = parseDiagram(code);
  return { ...d, nodes: [...d.nodes.values()].map(({ line: _l, ...n }) => n), edges: d.edges.map(({ line: _l, ...e }) => e), groups: [...d.groups.values()], tables: [...d.tables.values()], errors: d.errors.length };
};

const MESSY = `// messy
FLOWCHART
title:   My   shop
DIRECTION: Down


User   [ icon:user ,COLOR : blue ]   // the customer
group   Backend [color:green]{
API [icon: server]
     Worker
}
User>B
User   >   API,Worker  :  calls [ color : red ]
API --> DB:
"Quoted, name" [label: "a, b"]
Broken [icon: x
`;

describe('formatCode', () => {
  it.each(Object.entries(SAMPLE_CODE))('keeps the %s sample meaning the same and is stable', (_, code) => {
    const once = formatCode(code);
    expect(formatCode(once)).toBe(once);
    expect(meaning(once)).toEqual(meaning(code));
  });

  it('tidies spacing, case, indentation and blank lines', () => {
    expect(formatCode(MESSY)).toBe(`// messy
flowchart
title My   shop
direction down

User [icon: user, color: blue] // the customer
group Backend [color: green] {
  API [icon: server]
  Worker
}
User>B
User > API, Worker: calls [color: red]
API --> DB:
"Quoted, name" [label: "a, b"]
Broken [icon: x
`);
    expect(meaning(formatCode(MESSY))).toEqual(meaning(MESSY));
  });

  it('lines up table columns', () => {
    expect(formatCode('erd\nusers {\nid uuid pk\n  created_at   timestamp\n}\n')).toBe('erd\nusers {\n  id         uuid pk\n  created_at timestamp\n}\n');
  });

  it('re-indents Mermaid blocks', () => {
    expect(formatCode('flowchart LR\nsubgraph A\nx --> y\nend\n   z-->x   \n')).toBe('flowchart LR\n  subgraph A\n    x --> y\n  end\n  z-->x\n');
    expect(formatCode('sequenceDiagram\nalt ok\nA->>B: hi\nelse no\nB->>A: bye\nend\n')).toBe('sequenceDiagram\n  alt ok\n    A->>B: hi\n  else no\n    B->>A: bye\n  end\n');
  });

  it('leaves indentation-sensitive Mermaid alone', () => {
    const mind = 'mindmap\n  root\n    child\n';
    expect(formatCode(mind)).toBe(mind);
  });
});
