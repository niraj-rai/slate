import { beforeAll, describe, expect, it } from 'vitest';
import type { XElement } from '../types';
import { createElement, normalizeLinear } from '../lib/element';
import { DEFAULT_STYLE } from '../lib/constants';
import { loadIcons, getIcon } from '../icons/registry';
import { tagDiagram } from '../dsl/diagrams';
import { TEMPLATES } from '../templates/templates';
import { GUIDE } from '../help/guide';
import { TEMPLATE_SETS, detectDiagramType, isLifeline, kindOfCode } from './detect';
import { buildPart, findPart, PART_SETS } from './sets';

beforeAll(() => loadIcons(), 60_000);

const box = (type: XElement['type'], x = 0, y = 0, w = 160, h = 80, extra: Partial<XElement> = {}) => createElement(type, { x, y, width: w, height: h, ...extra }, DEFAULT_STYLE);
const line = (pts: [number, number][], extra: Partial<XElement> = {}) => {
  const el = createElement('line', { strokeStyle: 'dashed', startArrowhead: 'none', endArrowhead: 'none', ...extra }, DEFAULT_STYLE);
  return { ...el, ...normalizeLinear(el, pts) };
};
const arrow = (start: XElement['startArrowhead'], end: XElement['endArrowhead'], extra: Partial<XElement> = {}) => {
  const el = createElement('arrow', { startArrowhead: start, endArrowhead: end, ...extra }, DEFAULT_STYLE);
  return { ...el, ...normalizeLinear(el, [[0, 0], [200, 0]]) };
};
const code = (c: string) => tagDiagram([box('rectangle'), box('rectangle', 300)], 'd1', c);

describe('every template and guide has a part set', () => {
  it('maps each template of the gallery', () => {
    for (const tpl of TEMPLATES) expect(TEMPLATE_SETS[tpl.id], tpl.id).toBeDefined();
  });
  it('maps each guide of the knowledge center', () => {
    for (const g of GUIDE) expect(TEMPLATE_SETS[g.id], g.id).toBeDefined();
  });
  it('only maps to sets that exist', () => {
    const ids = new Set(PART_SETS.map((s) => s.id));
    for (const set of Object.values(TEMPLATE_SETS)) expect(ids.has(set)).toBe(true);
  });
});

describe('kindOfCode', () => {
  it.each([
    ['sequence\nA > B: hi', 'sequence'],
    ['erd\nusers { id int pk }', 'erd'],
    ['swimlane\nlane Sales { Call }', 'swimlane'],
    ['cross-functional\nlane A { X }', 'swimlane'],
    ['A > B > C', 'flowchart'],
    ['flowchart\nStart [shape: start]\nOk? [shape: diamond]', 'flowchart'],
    ['sequenceDiagram\nA->>B: hi', 'sequence'],
    ['erDiagram\nA ||--o{ B : has', 'erd'],
    ['classDiagram\nclass A', 'class'],
    ['stateDiagram-v2\n[*] --> A', 'state'],
    ['mindmap\n  root((x))', 'mindmap'],
    ['kanban\n  todo[To do]', 'kanban'],
    ['architecture-beta\n  service api(server)[API]', 'architecture'],
    ['gantt\n  title Plan', 'planning'],
    ['flowchart LR\nA --> B', 'flowchart'],
  ])('%j is %s', (c, kind) => {
    expect(kindOfCode(c)).toBe(kind);
  });
  it('skips Mermaid front matter and comments', () => {
    expect(kindOfCode('---\ntitle: x\n---\n%% note\nerDiagram\nA ||--|{ B : has')).toBe('erd');
    expect(kindOfCode('// a note\nsequence\nA > B')).toBe('sequence');
  });
  it('calls a diagram mostly of icons an architecture diagram', () => {
    expect(kindOfCode('Web [icon: globe]\nAPI [icon: server]\nDB [icon: database]\nWeb > API > DB')).toBe('architecture');
  });
  it('has nothing to say about empty code', () => {
    expect(kindOfCode('  \n')).toBeUndefined();
  });
});

describe('detectDiagramType', () => {
  it('falls back to flowchart parts on an empty board', () => {
    expect(detectDiagramType([])).toEqual({ set: 'flowchart', from: 'none' });
    // the code panel's text on its own, with nothing drawn from it, says nothing about the board
    expect(detectDiagramType([], 'sequence\nA > B')).toEqual({ set: 'flowchart', from: 'none' });
  });

  it('knows the template a board was made from', () => {
    const els = [box('frame', 0, 0, 220, 640), box('sticky', 20, 30)].map((e) => ({ ...e, meta: { template: 'kanban' } }));
    expect(detectDiagramType(els)).toEqual({ set: 'kanban', from: 'template' });
    const deck = [box('frame', 0, 0, 960, 540)].map((e) => ({ ...e, meta: { template: 'deck' } }));
    expect(detectDiagramType(deck).set).toBe('slides');
  });

  it('recognises a code template (or a guide example) by its code', () => {
    const org = TEMPLATES.find((tpl) => tpl.id === 'org')!;
    expect(detectDiagramType(code(org.code!))).toEqual({ set: 'org', from: 'template' });
    const usecase = GUIDE.find((g) => g.id === 'usecase')!;
    expect(detectDiagramType(code((usecase.example as { code: string }).code))).toEqual({ set: 'usecase', from: 'template' });
  });

  it('goes by the kind of a diagram’s code', () => {
    expect(detectDiagramType(code('sequenceDiagram\nAlice->>Bob: a brand new message\nBob-->>Alice: ok then'))).toEqual({ set: 'sequence', from: 'code' });
    expect(detectDiagramType(code('erd\nshop_orders { id int pk }\nshop_lines { id int pk }'))).toEqual({ set: 'erd', from: 'code' });
  });

  it('reads an older board’s diagram code from the board', () => {
    const legacy = [box('rectangle'), box('rectangle', 300)].map((e) => ({ ...e, meta: { source: 'code' as const } }));
    expect(detectDiagramType(legacy, 'classDiagram\nclass Order\nclass Customer\nCustomer --> Order')).toEqual({ set: 'class', from: 'code' });
  });

  it('goes by the parts placed from the panel', () => {
    const els = [...buildPart(findPart('erd-entity')!.item, DEFAULT_STYLE), ...buildPart(findPart('erd-join')!.item, DEFAULT_STYLE)];
    expect(detectDiagramType(els)).toEqual({ set: 'erd', from: 'parts' });
  });

  describe('from what’s on the board', () => {
    it('crow’s feet: an ERD', () => {
      expect(detectDiagramType([box('rectangle'), box('rectangle', 300), arrow('bar', 'crowfoot')]).set).toBe('erd');
    });
    it('stickies in columns: a kanban board', () => {
      const els = [box('frame', 0, 0, 220, 640), box('frame', 240, 0, 220, 640), box('sticky', 20, 30, 180, 110), box('sticky', 260, 30, 180, 110)];
      expect(detectDiagramType(els)).toEqual({ set: 'kanban', from: 'content' });
    });
    it('loose stickies: brainstorming', () => {
      expect(detectDiagramType([0, 1, 2, 3].map((i) => box('sticky', i * 200, 0, 180, 160))).set).toBe('brainstorm');
    });
    it('dashed vertical lines: a sequence diagram', () => {
      const els = [line([[70, 54], [70, 400]]), line([[270, 54], [270, 400]])];
      expect(els.every(isLifeline)).toBe(true);
      expect(detectDiagramType(els).set).toBe('sequence');
    });
    it('cloud icons: an architecture diagram', () => {
      const icon = getIcon('aws:lambda')!;
      expect(detectDiagramType([box('icon', 0, 0, 64, 64, { icon }), box('icon', 200, 0, 64, 64, { icon })]).set).toBe('architecture');
    });
    it('diamonds: a flowchart', () => {
      expect(detectDiagramType([box('diamond'), box('rectangle', 300)])).toEqual({ set: 'flowchart', from: 'content' });
    });
    it('hollow triangles and diamonds: a class diagram', () => {
      expect(detectDiagramType([arrow('none', 'triangle-outline'), arrow('diamond', 'none')]).set).toBe('class');
    });
    it('lanes: a swimlane', () => {
      expect(detectDiagramType([box('rectangle', 140, 0, 760, 160), box('rectangle', 140, 160, 760, 160)]).set).toBe('swimlane');
    });
    it('wide frames: slides', () => {
      expect(detectDiagramType([box('frame', 0, 0, 960, 540), box('frame', 1060, 0, 960, 540)]).set).toBe('slides');
    });
  });

  it('lets the selection decide on a board with several kinds', () => {
    const erd = [box('rectangle'), box('rectangle', 300), arrow('bar', 'crowfoot')];
    const kanban = [box('frame', 0, 900, 220, 640), box('frame', 240, 900, 220, 640), box('sticky', 20, 930, 180, 110), box('sticky', 260, 930, 180, 110), box('sticky', 20, 1060, 180, 110)];
    const all = [...erd, ...kanban];
    expect(detectDiagramType(all, '', [erd[2].id]).set).toBe('erd');
    expect(detectDiagramType(all, '', [kanban[0].id, kanban[2].id]).set).toBe('kanban');
  });

  it('treats a selected element of a code diagram as the whole diagram', () => {
    const els = code('sequenceDiagram\nAlice->>Bob: a brand new message\nBob-->>Alice: ok then');
    expect(detectDiagramType([...els, box('diamond', 0, 500)], '', [els[1].id]).set).toBe('sequence');
  });
});
