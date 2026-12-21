import { describe, expect, it } from 'vitest';
import { TEMPLATES } from './templates';
import { templateElements } from './insert';
import { DEFAULT_STYLE } from '../lib/constants';
import { boardDiagrams, explainDiagram, templateOnly } from '../help/explain';
import { guideEntry } from '../help/guide';
import { TEMPLATE_SETS } from '../parts/detect';
import type { XElement } from '../types';

const CATS: Record<string, string[]> = {
  'Process & business': ['business-model-canvas', 'flywheel', 'service-blueprint', 'fault-tree', 'causal-loop'],
  'Planning & strategy': ['gantt', 'pert', 'okr-tree', 'impact-effort', 'bcg', 'pestle', 'five-forces', 'decision-matrix'],
  Brainstorming: ['affinity', 'empathy-map', 'concept-map'],
  Agile: ['story-map'],
  'Wireframes & mockups': ['sitemap'],
};
const ALL = Object.values(CATS).flat();
const els = (id: string) => templateElements(TEMPLATES.find((x) => x.id === id)!, DEFAULT_STYLE);
const texts = (all: XElement[]) => all.map((e) => e.text);
const bound = (all: XElement[]) => all.filter((e) => e.type === 'arrow' && e.startBinding && e.endBinding);

describe('business, planning and process templates', () => {
  it('sit in their categories, each with a part set', () => {
    expect(ALL).toHaveLength(18);
    for (const [cat, ids] of Object.entries(CATS))
      for (const id of ids) {
        const tpl = TEMPLATES.find((x) => x.id === id);
        expect(tpl, id).toBeDefined();
        expect(tpl!.category, id).toBe(cat);
        expect(TEMPLATE_SETS[id], id).toBeDefined();
      }
  });

  it('give fault trees and causal loops a guide of their own', () => {
    expect(guideEntry('faulttree').group).toBe('process');
    expect(guideEntry('causalloop').group).toBe('business');
    expect(TEMPLATE_SETS.faulttree).toBeDefined();
    expect(TEMPLATE_SETS.causalloop).toBeDefined();
  });

  it('draw the Gantt chart from Mermaid code, with dependent bars and a milestone', async () => {
    const tpl = TEMPLATES.find((x) => x.id === 'gantt')!;
    expect(tpl.code).toMatch(/^gantt\n/);
    const g = await els('gantt');
    expect(g.filter((e) => e.type === 'diamond')).toHaveLength(1);
    expect(bound(g).filter((e) => e.routing === 'elbow')).toHaveLength(5);
    expect(texts(g)).toEqual(expect.arrayContaining(['Design', 'Build', 'Launch', 'Research', 'Testing', 'Go live']));
    // a diagram that keeps its code, so editing the code redraws it
    expect(g.some((e) => e.meta?.code === tpl.code)).toBe(true);
  });

  it('mark the PERT critical path, and only it, in red', async () => {
    const p = await els('pert');
    const red = bound(p).filter((e) => e.strokeColor === '#e03131');
    expect(red).toHaveLength(6);
    const critical = p.filter((e) => e.type === 'rectangle' && e.strokeColor === '#e03131').map((e) => e.text.split(' · ')[0]);
    expect(critical.sort()).toEqual(['A', 'B', 'C', 'F', 'G']);
    expect(p.find((e) => e.text.startsWith('D · '))!.text).toContain('slack 1');
  });

  it('pick the decision matrix winner from the weighted totals', async () => {
    const d = await els('decision-matrix');
    expect(texts(d)).toEqual(expect.arrayContaining(['3.55', '3.65']));
    expect(texts(d).some((t) => t.startsWith('Winner: Buy a tool'))).toBe(true);
  });

  it('draw fault tree gates and causal loops with signed, curved links', async () => {
    const f = await els('fault-tree');
    expect(texts(f).filter((t) => t === 'AND')).toHaveLength(1);
    expect(texts(f).filter((t) => t === 'OR')).toHaveLength(2);
    expect(f.filter((e) => e.type === 'ellipse')).toHaveLength(4);
    const c = await els('causal-loop');
    const links = bound(c);
    expect(links).toHaveLength(7);
    expect(links.every((e) => e.routing === 'curved')).toBe(true);
    expect(links.filter((e) => e.text === '−')).toHaveLength(1);
    expect(texts(c)).toEqual(expect.arrayContaining(['R', 'B']));
    const fly = await els('flywheel');
    expect(bound(fly).filter((e) => e.routing === 'curved')).toHaveLength(5);
  });

  it('are named by Explain after their guide, or after the template when they have none', async () => {
    const want: Record<string, string> = {
      'fault-tree': 'Fault tree',
      'causal-loop': 'Causal loop diagram',
      gantt: 'Gantt chart',
      'impact-effort': '2×2 matrix',
      affinity: 'Brainstorm',
      'service-blueprint': 'Customer journey map',
      pestle: 'PESTLE analysis',
      sitemap: 'Sitemap',
    };
    for (const [id, name] of Object.entries(want)) {
      const [d] = boardDiagrams(await els(id), '');
      expect(explainDiagram(d).title, id).toBe(name);
      expect(templateOnly(d), id).toBe(!TEMPLATES.find((x) => x.id === id)!.guide);
    }
  });
});
