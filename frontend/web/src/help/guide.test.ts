import { beforeAll, describe, expect, it } from 'vitest';
import { GROUPS, GUIDE, guideKey } from './guide';
import { exampleTemplate } from './example';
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
      for (const part of ['name', 'purpose', 'read', ...g.notations.flatMap((n) => [n.key, `${n.key}Desc`])]) if (!english[guideKey(g.id, part)]) missing.push(guideKey(g.id, part));
    }
    expect(missing).toEqual([]);
  });

  it('draws every example with the app’s own diagram engine, without errors', async () => {
    for (const g of GUIDE) {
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

  it('each code example is explained as the type it shows', () => {
    for (const g of GUIDE) {
      if (!('code' in g.example)) continue;
      const kind = kindOfCode(g.example.code);
      // a use case and a component diagram are drawn with the architecture language
      expect(kind === g.id || (kind === 'architecture' && (g.id === 'usecase' || g.id === 'component')), `${g.id} is read as ${kind}`).toBe(true);
    }
  });
});
