import { beforeAll, describe, expect, it } from 'vitest';
import { TEMPLATES } from './templates';
import { templateElements } from './insert';
import { loadIcons } from '../icons/registry';
import { DEFAULT_STYLE } from '../lib/constants';
import { boardDiagrams, explainDiagram } from '../help/explain';
import { GROUPS, GUIDE, guideEntry } from '../help/guide';
import { TEMPLATE_SETS } from '../parts/detect';
import { partSet } from '../parts/sets';
import type { XElement } from '../types';

beforeAll(() => loadIcons(), 60_000);

const ARCH = ['c4-context', 'c4-container', 'c4-component', 'kubernetes', 'zero-trust', 'threat-model'];
const DATA = ['dfd', 'chen-er'];
// the lakehouse pipeline and the star schema moved to the Data engineering category
const DATA_ENG = ['data-pipeline', 'star-schema'];
const els = (id: string) => templateElements(TEMPLATES.find((x) => x.id === id)!, DEFAULT_STYLE);
const texts = (all: XElement[]) => all.map((e) => e.text);

describe('software architecture and data templates', () => {
  it('sit in their categories, each with a guide and a part set', () => {
    for (const id of [...ARCH, ...DATA, ...DATA_ENG]) {
      const tpl = TEMPLATES.find((x) => x.id === id);
      expect(tpl, id).toBeDefined();
      expect(tpl!.category, id).toBe(ARCH.includes(id) ? 'Software architecture' : DATA.includes(id) ? 'UML & data' : 'Data engineering');
      expect(GUIDE.some((g) => g.id === tpl!.guide), id).toBe(true);
      expect(TEMPLATE_SETS[id], id).toBeDefined();
    }
  });

  it('give architecture its own guide group, holding C4, DFD and architecture', () => {
    expect(GROUPS.map((g) => g.id)).toEqual(expect.arrayContaining(['architecture']));
    for (const id of ['architecture', 'network', 'c4', 'dfd'] as const) expect(guideEntry(id).group, id).toBe('architecture');
    expect(partSet('c4').items.map((i) => i.id)).toEqual(expect.arrayContaining(['c4-person', 'c4-container', 'c4-external', 'c4-boundary']));
  });

  it('label every C4 element with its kind, and draw relationships dashed', async () => {
    for (const id of ['c4-context', 'c4-container', 'c4-component']) {
      const all = await els(id);
      const boxes = all.filter((e) => /\n\[(Person|Software System|External System|Component[^\]]*|Container[^\]]*)\]\n/.test(e.text));
      expect(boxes.length, id).toBeGreaterThanOrEqual(6);
      const rels = all.filter((e) => e.type === 'arrow' && e.startBinding);
      expect(rels.length, id).toBeGreaterThanOrEqual(5);
      expect(rels.every((r) => r.strokeStyle === 'dashed'), id).toBe(true);
    }
  });

  it('draw DFD processes, stores and STRIDE threats; a star schema; Chen notation', async () => {
    const d = texts(await els('dfd'));
    expect(d).toEqual(expect.arrayContaining(['1.0\nTake order', '2.0\nTake payment', '3.0\nShip order', 'D1 Orders', 'D2 Customers']));
    const tm = texts(await els('threat-model'));
    expect((await els('threat-model')).filter((e) => e.type === 'frame').map((e) => e.name)).toEqual(['Internet', 'App zone', 'Data zone']);
    for (const letter of 'STRIDE') expect(tm.some((t) => t.startsWith(`${letter} · `)), letter).toBe(true);
    const star = await els('star-schema');
    expect(star.filter((e) => e.type === 'arrow' && e.startArrowhead === 'bar' && e.endArrowhead === 'crowfoot')).toHaveLength(4);
    const chen = await els('chen-er');
    expect(chen.filter((e) => e.type === 'diamond' && e.text)).toHaveLength(3);
    expect(texts(chen)).toEqual(expect.arrayContaining(['M', 'N', '1']));
  });

  it('are named by Explain after their knowledge-center type', async () => {
    const want: Record<string, string> = { 'c4-context': 'C4 diagram', 'c4-container': 'C4 diagram', dfd: 'Data flow diagram', 'threat-model': 'Data flow diagram' };
    for (const [id, name] of Object.entries(want)) {
      const [d] = boardDiagrams(await els(id), '');
      expect(explainDiagram(d).title, id).toBe(name);
    }
  });
});
