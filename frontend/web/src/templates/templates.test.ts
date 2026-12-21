import { beforeAll, describe, expect, it } from 'vitest';
import { CATEGORIES, TEMPLATES, categoryLabel } from './templates';
import { templateElements } from './insert';
import { generateFromCode } from '../dsl/generate';
import { lintCode } from '../dsl/lint';
import { getIcon, loadIcons } from '../icons/registry';
import { DEFAULT_STYLE } from '../lib/constants';
import type { XElement } from '../types';

beforeAll(() => loadIcons(), 60_000);

const finite = (e: XElement) => [e.x, e.y, e.width, e.height].every(Number.isFinite) && (e.points ?? []).flat().every(Number.isFinite);
const sketch = { ...DEFAULT_STYLE, roughness: 1 };
const clean = { ...DEFAULT_STYLE, roughness: 0 };

describe('template catalogue', () => {
  it('has unique ids and puts every template in a listed category', () => {
    expect(new Set(TEMPLATES.map((t) => t.id)).size).toBe(TEMPLATES.length);
    for (const t of TEMPLATES) expect(CATEGORIES, t.id).toContain(t.category);
  });

  it('has no empty categories, and every category and template has a name', () => {
    for (const c of CATEGORIES) {
      expect(TEMPLATES.some((t) => t.category === c), c).toBe(true);
      expect(categoryLabel(c)).not.toMatch(/^templates\./);
    }
    for (const t of TEMPLATES) {
      expect(t.name, t.id).not.toMatch(/^templates\./);
      expect(t.description, t.id).not.toMatch(/^templates\./);
    }
  });

  it('files the new diagram types where people look for them', () => {
    const cat = (id: string) => TEMPLATES.find((t) => t.id === id)?.category;
    expect(['swimlane', 'cross-functional', 'bpmn', 'decision-tree', 'user-flow'].map(cat)).toEqual(Array(5).fill('Flowcharts'));
    expect(['fishbone', 'value-stream', 'sipoc', 'raci', 'pdca', 'funnel', 'org'].map(cat)).toEqual(Array(7).fill('Process & business'));
    expect(['sequence', 'erd', 'class', 'state'].map(cat)).toEqual(Array(4).fill('UML & data'));
    expect(['timeline', 'pyramid', 'venn', 'stakeholder'].map(cat)).toEqual(Array(4).fill('Planning & strategy'));
    expect(cat('network')).toBe('Software architecture');
    const mockups = ['iphone-app', 'mobile-flow', 'iphone-landscape', 'android-app', 'android-landscape', 'ipad-dashboard', 'ipad-form', 'android-tablet', 'web-landing', 'desktop-app', 'ui-kit'];
    expect(mockups.map(cat)).toEqual(Array(mockups.length).fill('Wireframes & mockups'));
  });
});

describe('diagram code wherever the languages can draw it', () => {
  // Hand-drawn on purpose: wireframes and the deck, fill-in canvases and matrices, spatial notations
  // (charts, fishbone, Swiss cheese, gates on a timeline…) the layout would lose, and the
  // journey map's emotion curve (its scores are code too: journey-scores). Any other template is code.
  const SHAPES = [
    'neural-network', 'cnn', 'rnn-lstm', 'transformer', 'rl-loop', 'genetic-algorithm', 'neuroevolution',
    'self-improvement', 'capability-levels', 'takeoff', 'swiss-cheese', 'interpretability', 'risk-management',
    'object', 'timing', 'composite-structure', 'profile',
    'fishbone', 'value-stream', 'sipoc', 'raci', 'funnel', 'business-model-canvas', 'flywheel', 'causal-loop',
    'journey', 'swot', 'eisenhower', 'lean', 'pyramid', 'venn', 'stakeholder', 'impact-effort', 'bcg', 'pestle', 'five-forces', 'decision-matrix',
    'brainstorm', 'affinity', 'empathy-map', 'retro', 'meeting',
    'iphone-app', 'mobile-flow', 'iphone-landscape', 'android-app', 'android-landscape', 'ipad-dashboard', 'ipad-form', 'android-tablet', 'web-landing', 'desktop-app', 'ui-kit',
    'deck',
  ];

  it('keeps only the spatial templates as hand-placed shapes', () => {
    expect(TEMPLATES.filter((t) => t.build).map((t) => t.id).sort()).toEqual([...SHAPES].sort());
    for (const t of TEMPLATES) expect(!!t.code !== !!t.build, t.id).toBe(true);
  });
});

describe.each(TEMPLATES.filter((t) => t.code).map((t) => [t.id, t] as const))('code template %s', (_, tpl) => {
  it('lints clean and lays out without errors', async () => {
    if (!/^(flowchart|graph|sequenceDiagram|classDiagram|stateDiagram|erDiagram|mindmap|timeline|kanban)/m.test(tpl.code!)) {
      expect(lintCode(tpl.code!, { iconExists: (n) => !!getIcon(n) }).filter((p) => p.severity !== 'info')).toEqual([]);
    }
    const res = await generateFromCode(tpl.code!);
    expect(res.errors).toEqual([]);
    expect(res.elements.length).toBeGreaterThan(3);
    expect(res.elements.every(finite)).toBe(true);
  });
});

describe.each(TEMPLATES.filter((t) => t.build).map((t) => [t.id, t] as const))('whiteboard template %s', (_, tpl) => {
  it('builds editable elements in both looks', async () => {
    for (const style of [sketch, clean]) {
      const els = await templateElements(tpl, style);
      expect(els.length).toBeGreaterThan(3);
      expect(els.every(finite)).toBe(true);
      // the look follows the user; nothing is drawn from a missing icon
      expect(els.filter((e) => e.type !== 'frame').every((e) => e.roughness === style.roughness)).toBe(true);
      expect(els.filter((e) => e.type === 'icon').every((e) => e.icon)).toBe(true);
      // arrows bound to shapes point at elements of the same template
      const ids = new Set(els.map((e) => e.id));
      for (const e of els) for (const b of [e.startBinding, e.endBinding]) if (b) expect(ids.has(b.elementId)).toBe(true);
    }
  });
});
