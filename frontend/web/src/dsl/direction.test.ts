import { describe, expect, it } from 'vitest';
import { setCodeDirection } from './direction';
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
