import { beforeAll, describe, expect, it } from 'vitest';
import { CATEGORIES, TEMPLATES } from './templates';
import { templateElements } from './insert';
import { loadIcons } from '../icons/registry';
import { DEFAULT_STYLE } from '../lib/constants';
import { boardDiagrams, explainDiagram } from '../help/explain';
import { GUIDE } from '../help/guide';
import { TEMPLATE_SETS } from '../parts/detect';
import type { XElement } from '../types';

beforeAll(() => loadIcons(), 60_000);

const SPECULATIVE = ['cognitive-architecture', 'self-improvement', 'capability-levels', 'takeoff'];
const SAFETY = ['alignment', 'ai-debate', 'constitutional', 'swiss-cheese', 'interpretability', 'risk-management'];
const els = (id: string) => templateElements(TEMPLATES.find((x) => x.id === id)!, DEFAULT_STYLE);
const texts = (all: XElement[]) => all.map((e) => e.text);

describe('AGI and AI safety templates', () => {
  it('have their own category, after Machine learning, and a part set each', () => {
    expect(CATEGORIES.indexOf('AGI & AI safety')).toBe(CATEGORIES.indexOf('Machine learning') + 1);
    for (const id of [...SPECULATIVE, ...SAFETY]) {
      const tpl = TEMPLATES.find((x) => x.id === id);
      expect(tpl, id).toBeDefined();
      expect(tpl!.category, id).toBe('AGI & AI safety');
      expect(TEMPLATE_SETS[id], id).toBeDefined();
      if (tpl!.guide) expect(GUIDE.some((g) => g.id === tpl!.guide), id).toBe(true);
    }
    for (const id of SAFETY) expect(TEMPLATES.find((x) => x.id === id)!.guide, id).toBe('safety');
  });

  it('mark every speculative diagram as conceptual', async () => {
    for (const id of SPECULATIVE) expect(texts(await els(id)).some((t) => t.startsWith('Conceptual:')), id).toBe(true);
    for (const id of SAFETY) expect(texts(await els(id)).some((t) => t.startsWith('Conceptual:')), id).toBe(false);
  });

  it('say which capability levels exist and which are hypothetical', async () => {
    const all = texts(await els('capability-levels'));
    expect(all.filter((t) => t === 'exists')).toHaveLength(2);
    expect(all.filter((t) => t === 'not built')).toHaveLength(2);
  });

  it('draw four alignment branches, each with a failure mode, and six safeguard layers', async () => {
    const al = await els('alignment');
    expect(texts(al).filter((t) => /^(Outer alignment|Inner alignment|Robustness|Assurance)\n/.test(t))).toHaveLength(4);
    // each failure mode hangs off its branch by a dashed red "can fail as"
    expect(al.filter((e) => e.type === 'arrow' && e.strokeStyle === 'dashed' && e.text === 'can fail as')).toHaveLength(4);
    const cheese = await els('swiss-cheese');
    expect(cheese.filter((e) => e.type === 'rectangle' && e.backgroundColor === '#ffe8a1')).toHaveLength(6);
  });

  it('are named by Explain: safety diagrams by type, speculative ones by template', async () => {
    for (const id of ['alignment', 'swiss-cheese', 'risk-management']) {
      const [d] = boardDiagrams(await els(id), '');
      expect(explainDiagram(d).title, id).toBe('AI safety diagram');
    }
    const [d] = boardDiagrams(await els('takeoff'), '');
    expect(d.template).toBe('takeoff');
  });
});
