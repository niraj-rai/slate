import { beforeAll, describe, expect, it } from 'vitest';
import { TEMPLATES } from './templates';
import { templateElements } from './insert';
import { loadIcons } from '../icons/registry';
import { DEFAULT_STYLE } from '../lib/constants';
import { boardDiagrams, explainDiagram, explainElement } from '../help/explain';
import { GUIDE } from '../help/guide';
import { TEMPLATE_SETS } from '../parts/detect';
import type { XElement } from '../types';

beforeAll(() => loadIcons(), 60_000);

/** The fourteen diagram types of UML 2, by the template that shows each. */
const UML = ['class', 'sequence', 'state', 'activity', 'usecase', 'component', 'deployment', 'object', 'package', 'timing', 'communication', 'interaction-overview', 'composite-structure', 'profile'];

const els = (id: string) => templateElements(TEMPLATES.find((x) => x.id === id)!, DEFAULT_STYLE);
const arrows = (all: XElement[]) => all.filter((e) => e.type === 'arrow' || e.type === 'line');
const withText = (all: XElement[], text: string) => all.find((e) => e.text === text || e.text.endsWith(`\n${text}`));

describe('UML templates', () => {
  it('cover all fourteen UML diagram types, each with a guide in the knowledge center', () => {
    for (const id of UML) {
      const tpl = TEMPLATES.find((x) => x.id === id);
      expect(tpl, id).toBeDefined();
      expect(tpl!.category, id).toBe('UML & data');
      expect(tpl!.guide, id).toBeDefined();
      expect(GUIDE.some((g) => g.id === tpl!.guide), id).toBe(true);
      expect(TEMPLATE_SETS[id], id).toBeDefined();
    }
  });

  it('draw each new type with its own notation', async () => {
    const deployment = await els('deployment');
    expect(deployment.find((e) => e.type === 'frame' && e.name === '«node» Web server')).toBeDefined();
    expect(deployment.some((e) => e.text.startsWith('«artifact»'))).toBe(true);
    expect(arrows(deployment).map((a) => a.text)).toEqual(expect.arrayContaining(['HTTPS', 'TCP 5432']));

    const object = await els('object');
    const order = withText(object, 'order42 : Order')!;
    expect(order.underline).toBe(true);

    const pkg = await els('package');
    const imports = arrows(pkg).filter((a) => a.text === '«import»');
    expect(imports.length).toBeGreaterThan(0);
    for (const a of imports) expect([a.strokeStyle, a.endArrowhead]).toEqual(['dashed', 'arrow']);

    const profile = await els('profile');
    expect(arrows(profile).filter((a) => a.endArrowhead === 'triangle')).toHaveLength(2);
    expect(profile.some((e) => e.text.startsWith('«stereotype»'))).toBe(true);

    const composite = await els('composite-structure');
    expect(composite.filter((e) => e.type === 'rectangle' && e.width === 20 && e.height === 20)).toHaveLength(2);

    const timing = await els('timing');
    expect(timing.some((e) => e.text === '{ 20 s }')).toBe(true);

    const comm = await els('communication');
    expect(comm.some((e) => e.text === '1.2: reserve(items)')).toBe(true);

    const overview = await els('interaction-overview');
    expect(overview.filter((e) => e.text.startsWith('ref\n'))).toHaveLength(3);
    expect(overview.some((e) => e.type === 'frame' && e.name === 'sd Browse')).toBe(true);
  });

  it('connect their arrows to shapes', async () => {
    for (const id of ['deployment', 'object', 'package', 'communication', 'interaction-overview', 'composite-structure', 'profile']) {
      const all = await els(id);
      const ids = new Set(all.map((e) => e.id));
      const bound = arrows(all).filter((a) => a.startBinding || a.endBinding);
      expect(bound.length, id).toBeGreaterThan(2);
      for (const a of bound) expect(ids.has(a.startBinding!.elementId) && ids.has(a.endBinding!.elementId), id).toBe(true);
    }
  });
});

describe('Explain on UML template boards', () => {
  it('names each by its knowledge-center type', async () => {
    const names: Record<string, string> = { deployment: 'UML deployment diagram', object: 'UML object diagram', package: 'UML package diagram', timing: 'UML timing diagram', communication: 'UML communication diagram', 'interaction-overview': 'UML interaction overview diagram', 'composite-structure': 'UML composite structure diagram', profile: 'UML profile diagram' };
    for (const [id, name] of Object.entries(names)) {
      const [d] = boardDiagrams(await els(id), '');
      expect(d.template, id).toBe(id);
      expect(explainDiagram(d).title, id).toBe(name);
    }
  });

  it('calls a dashed «import» arrow a dependency, not an event', async () => {
    const all = await els('package');
    const [d] = boardDiagrams(all, '');
    const imp = all.find((e) => e.type === 'arrow' && e.text === '«import»')!;
    expect(explainElement(imp, d, all).title).toBe('Dependency');
  });

  it('reads the interaction overview as a flow with decisions', async () => {
    const all = await els('interaction-overview');
    const [d] = boardDiagrams(all, '');
    expect(explainElement(all.find((e) => e.type === 'diamond')!, d, all).title).toBe('Decision');
  });
});
