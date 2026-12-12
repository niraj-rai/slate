import { describe, expect, it } from 'vitest';
import { codeDirection, setCodeDirection } from './direction';
import { parseDiagram } from './parser';

describe('setting a diagram’s direction in its code', () => {
  it('replaces the direction line of our language, keeping its indent', () => {
    expect(setCodeDirection('title: Shop\n  direction right\nWeb > API', 'down')).toBe('title: Shop\n  direction down\nWeb > API');
    expect(setCodeDirection('direction: LR\nA > B', 'down')).toBe('direction down\nA > B');
  });

  it('adds one when there is none: at the top, or under the diagram kind', () => {
    expect(setCodeDirection('A > B', 'down')).toBe('direction down\nA > B');
    expect(setCodeDirection('// shop\nerd\ntable User {\n  id int\n}', 'right')).toBe('// shop\nerd\ndirection right\ntable User {\n  id int\n}');
    expect(setCodeDirection('swimlane\nSales {\n  Order\n}', 'down')).toBe('swimlane\ndirection down\nSales {\n  Order\n}');
  });

  it('gives code that parses to the new direction', () => {
    for (const dir of ['down', 'right'] as const) expect(parseDiagram(setCodeDirection('flowchart\nA > B > C', dir)!).direction).toBe(dir);
  });

  it('leaves sequence diagrams alone: they have no direction', () => {
    expect(setCodeDirection('sequence\nAlice > Bob: hi', 'down')).toBeNull();
  });

  it('sets a Mermaid flowchart’s header', () => {
    expect(setCodeDirection('flowchart LR\n  A --> B', 'down')).toBe('flowchart TD\n  A --> B');
    expect(setCodeDirection('%% shop\ngraph TB;\n  A --> B', 'right')).toBe('%% shop\ngraph LR;\n  A --> B');
    expect(setCodeDirection('graph\n  A --> B', 'right')).toBe('graph LR\n  A --> B');
  });

  it('sets or adds the direction line of Mermaid state, class and ER diagrams', () => {
    expect(setCodeDirection('stateDiagram-v2\n  [*] --> Still', 'right')).toBe('stateDiagram-v2\n  direction LR\n  [*] --> Still');
    expect(setCodeDirection('classDiagram\n  direction RL\n  A <|-- B', 'down')).toBe('classDiagram\n  direction TB\n  A <|-- B');
  });

  it('leaves other Mermaid diagrams alone', () => {
    expect(setCodeDirection('sequenceDiagram\n  A->>B: hi', 'right')).toBeNull();
    expect(setCodeDirection('mindmap\n  root((Idea))', 'right')).toBeNull();
  });
});

describe('reading a diagram’s direction from its code', () => {
  it('reads Mermaid’s header or direction line, top to bottom when unset', () => {
    expect(codeDirection('flowchart LR\n  A --> B')).toBe('right');
    expect(codeDirection('graph RL\n  A --> B')).toBe('right');
    expect(codeDirection('flowchart BT\n  A --> B')).toBe('down');
    expect(codeDirection('graph TD\n  A --> B')).toBe('down');
    expect(codeDirection('stateDiagram-v2\n  direction LR\n  [*] --> A')).toBe('right');
    expect(codeDirection('classDiagram\n  A <|-- B')).toBe('down');
  });

  it('reads our language’s direction line, left to right when unset', () => {
    expect(codeDirection('direction down\nA > B')).toBe('down');
    expect(codeDirection('direction up\nA > B')).toBe('down');
    expect(codeDirection('A > B')).toBe('right');
  });

  it('has none for diagrams with a set layout', () => {
    expect(codeDirection('sequenceDiagram\n  A->>B: hi')).toBeNull();
    expect(codeDirection('mindmap\n  root((Plan))\n    A')).toBeNull();
  });
});
