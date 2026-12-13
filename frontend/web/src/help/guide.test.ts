import { beforeAll, describe, expect, it } from 'vitest';
import { GROUPS, GUIDE, guideKey } from './guide';
import { exampleCode, exampleTemplate } from './example';
import { isMermaid } from '../dsl/mermaid-detect';
import { TEMPLATES } from '../templates/templates';
import { templateElements } from '../templates/insert';
import { generateFromCode } from '../dsl/generate';
import { loadIcons } from '../icons/registry';
import { DEFAULT_STYLE } from '../lib/constants';
import en from '../i18n/en';
import { kindOfCode } from './explain';

beforeAll(() => loadIcons(), 60_000);

const english = en as Record<string, string>;

describe('the diagram guide', () => {
  it('covers the diagram types people ask about', () => {
    const ids = GUIDE.map((g) => g.id);
    for (const id of ['flowchart', 'sequence', 'class', 'state', 'activity', 'usecase', 'component', 'swimlane', 'erd', 'architecture', 'mindmap'] as const) expect(ids).toContain(id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const g of GUIDE) expect(GROUPS.map((x) => x.id)).toContain(g.group);
  });

  it('has text for every type and every notation', () => {
    const missing: string[] = [];
    for (const g of GUIDE) {
      for (const part of ['name', 'purpose', 'read', 'make', ...g.notations.flatMap((n) => [n.key, `${n.key}Desc`])]) if (!english[guideKey(g.id, part)]) missing.push(guideKey(g.id, part));
    }
    expect(missing).toEqual([]);
  });

  it('draws every example with the app’s own diagram engine, without errors', async () => {
    for (const g of GUIDE) {
      // a Mermaid picture is shown as its code
      if ('picture' in g.example) {
        expect(isMermaid(g.example.picture), g.id).toBe(true);
        expect(exampleTemplate(g), g.id).toBeUndefined();
        continue;
      }
      const tpl = exampleTemplate(g);
      expect(tpl, g.id).toBeDefined();
      if (tpl!.code) {
        const { elements, errors } = await generateFromCode(tpl!.code);
        expect(errors, g.id).toEqual([]);
        expect(elements.length, g.id).toBeGreaterThan(2);
      }
      const els = await templateElements(tpl!, DEFAULT_STYLE);
      expect(els.length, g.id).toBeGreaterThan(2);
    }
  });

  it('names templates that exist, and has an entry for each kind of template in the gallery', () => {
    for (const g of GUIDE) if ('template' in g.example) expect(TEMPLATES.map((tpl) => tpl.id), g.id).toContain(g.example.template);
    // the kinds of diagram the gallery has today (presentations and AI or cloud variants are covered by others)
    for (const id of ['timeline', 'roadmap', 'gantt', 'kanban', 'journey', 'retro', 'swot', 'fishbone', 'matrix', 'raci', 'lean', 'funnel', 'pyramid', 'venn', 'brainstorm', 'wireframe', 'decisiontree', 'valuestream', 'sipoc', 'pdca', 'network', 'bpmn', 'org'] as const)
      expect(GUIDE.map((g) => g.id)).toContain(id);
  });

  it('can open every code or picture example in the code panel', () => {
    for (const g of GUIDE) {
      const ex = g.example;
      if (!('template' in ex) || TEMPLATES.find((tpl) => tpl.id === ex.template)?.code) expect(exampleCode(g), g.id).toBeTruthy();
    }
  });

  it('each code example is explained as the type it shows', () => {
    for (const g of GUIDE) {
      if (!('code' in g.example)) continue;
      const kind = kindOfCode(g.example.code);
      // a use case and a component diagram are drawn with the architecture language
      expect(kind === g.id || (kind === 'architecture' && (g.id === 'usecase' || g.id === 'component')), `${g.id} is read as ${kind}`).toBe(true);
    }
  });
});
