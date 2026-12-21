import { beforeAll, describe, expect, it } from 'vitest';
import { TEMPLATES } from './templates';
import { templateElements } from './insert';
import { loadIcons } from '../icons/registry';
import { DEFAULT_STYLE } from '../lib/constants';
import { boardDiagrams, explainDiagram } from '../help/explain';
import { GUIDE } from '../help/guide';
import { TEMPLATE_SETS } from '../parts/detect';
import { partSet } from '../parts/sets';
import type { XElement } from '../types';

beforeAll(() => loadIcons(), 60_000);

const AGENTIC = ['agent-loop', 'planner-executor', 'agent-memory', 'router-handoff', 'human-in-the-loop', 'eval-loop', 'guardrails'];
const EVOLUTION = ['genetic-algorithm', 'neuroevolution', 'neuro-symbolic'];
const els = (id: string) => templateElements(TEMPLATES.find((x) => x.id === id)!, DEFAULT_STYLE);
const texts = (all: XElement[]) => all.map((e) => e.text);
const byText = (all: XElement[], start: string) => all.find((e) => e.text.startsWith(start))!;
/** An arrow from a to b: bound to both, its head at b (diagram code may draw `b < a`, head first). */
const joins = (all: XElement[], a: XElement, b: XElement) =>
  all.some(
    (e) =>
      e.type === 'arrow' &&
      ((e.startBinding?.elementId === a.id && e.endBinding?.elementId === b.id && e.endArrowhead !== 'none') ||
        (e.startBinding?.elementId === b.id && e.endBinding?.elementId === a.id && e.startArrowhead !== 'none')),
  );

describe('agentic AI and evolutionary templates', () => {
  it('sit in their categories, each with a guide and a part set', () => {
    for (const id of [...AGENTIC, ...EVOLUTION]) {
      const tpl = TEMPLATES.find((x) => x.id === id);
      expect(tpl, id).toBeDefined();
      expect(tpl!.category, id).toBe(AGENTIC.includes(id) ? 'AI & agents' : 'Machine learning');
      expect(GUIDE.some((g) => g.id === tpl!.guide), id).toBe(true);
      expect(TEMPLATE_SETS[id], id).toBeDefined();
    }
    expect(partSet('agent').items.map((i) => i.id)).toEqual(expect.arrayContaining(['ag-agent', 'ag-tool', 'ag-memory', 'ag-human', 'ag-guardrail']));
  });

  it('are diagram code, so they open in the code panel', () => {
    for (const id of [...AGENTIC, 'neuro-symbolic']) expect(TEMPLATES.find((x) => x.id === id)!.code, id).toBeTruthy();
  });

  it('close the agent loop: think → done? → act → observe → think', async () => {
    const all = await els('agent-loop');
    const [think, done, act, observe, answer] = ['Think', 'Done?', 'Act', 'Observe', 'Answer'].map((t) => byText(all, t));
    expect(joins(all, think, done)).toBe(true);
    expect(joins(all, done, act)).toBe(true);
    expect(joins(all, done, answer)).toBe(true);
    expect(joins(all, act, byText(all, 'Tools'))).toBe(true);
    expect(joins(all, act, observe)).toBe(true);
    expect(joins(all, observe, think)).toBe(true);
  });

  it('route risky actions through a person, and failing drafts back to the generator', async () => {
    const hitl = await els('human-in-the-loop');
    expect(joins(hitl, byText(hitl, 'Risky'), byText(hitl, 'Human review'))).toBe(true);
    expect(joins(hitl, byText(hitl, 'Approved?'), byText(hitl, 'Execute'))).toBe(true);
    expect(texts(await els('eval-loop'))).toEqual(expect.arrayContaining(['no: feedback on what to fix (at most 3 rounds)']));
    const guard = await els('guardrails');
    expect(texts(guard)).toEqual(expect.arrayContaining(['Prompt injection check', 'Grounding check']));
    expect(guard.filter((e) => e.type === 'frame').map((e) => e.name)).toEqual(['Input guardrails', 'Output guardrails']);
    expect(texts(await els('agent-memory'))).toEqual(expect.arrayContaining([expect.stringContaining('Episodic memory'), expect.stringContaining('Semantic memory')]));
  });

  it('show crossover and mutation gene by gene', async () => {
    const all = await els('genetic-algorithm');
    const genes = all.filter((e) => e.type === 'rectangle' && /^[01]$/.test(e.text));
    expect(genes).toHaveLength(3 * 8);
    expect(genes.filter((e) => e.strokeColor === '#e03131')).toHaveLength(1);
    const ne = await els('neuroevolution');
    expect(texts(ne)).toEqual(expect.arrayContaining(['fitness 0.87', 'Add a node', 'Add a connection']));
  });

  it('are named by Explain after their knowledge-center type', async () => {
    const want: Record<string, string> = { 'agent-loop': 'AI agent diagram', 'router-handoff': 'AI agent diagram', guardrails: 'AI agent diagram', 'genetic-algorithm': 'Genetic algorithm diagram' };
    for (const [id, name] of Object.entries(want)) {
      const [d] = boardDiagrams(await els(id), '');
      expect(explainDiagram(d).title, id).toBe(name);
    }
  });
});
