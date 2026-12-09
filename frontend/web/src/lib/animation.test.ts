import { beforeAll, describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { createElement as h } from 'react';
import type { XElement } from '../types';
import { createElement, normalizeLinear } from './element';
import {
  ANIMATION_CSS,
  CYCLE,
  animationFromAttrs,
  animationFromMermaid,
  buildSteps,
  cameraAt,
  centerline,
  cleanAnimation,
  hasLoopingAnimation,
  loopStyle,
  maxFlashesPerSecond,
} from './animation';
import { getSlides, hiddenBuilds, slideBuilds, slideMembers, transitionOf } from './presentation';
import { ElementView } from '../render/ElementView';
import { lintCode } from '../dsl/lint';
import { generateFromCode } from '../dsl/generate';
import { loadIcons } from '../icons/registry';
import { exportSvg } from './export';

const box = (props: Partial<XElement> = {}) => createElement('rectangle', { width: 100, height: 60, ...props });
function arrow(props: Partial<XElement> = {}, pts: [number, number][] = [[0, 0], [300, 0]]) {
  const el = createElement('arrow', props);
  return { ...el, ...normalizeLinear(el, pts) };
}

describe('loopStyle', () => {
  it('gives no style to elements without a fitting effect', () => {
    expect(loopStyle(box())).toBeNull();
    expect(loopStyle(box({ animation: { effect: 'flow' } }))).toBeNull(); // flow is for lines
    expect(loopStyle(arrow({ animation: { effect: 'pulse' } }))).toBeNull(); // pulse is for shapes
    expect(loopStyle(createElement('frame', { animation: { effect: 'pulse' } }))).toBeNull();
  });

  it('times flowing dashes by the dash pattern, so faster really is faster', () => {
    const slow = loopStyle(arrow({ animation: { effect: 'flow', speed: 'slow' } }))!;
    const fast = loopStyle(arrow({ animation: { effect: 'flow', speed: 'fast' } }))!;
    expect(slow.className).toContain('xd-flow');
    expect(parseFloat(slow.vars['--xd-dur'])).toBeGreaterThan(parseFloat(fast.vars['--xd-dur']));
    expect(loopStyle(arrow({ animation: { effect: 'flow', reverse: true } }))!.className).toContain('xd-reverse');
  });

  it('sends dots along the drawn path, more of them on longer lines', () => {
    const short = loopStyle(arrow({ animation: { effect: 'dots' } }, [[0, 0], [100, 0]]))!;
    const long = loopStyle(arrow({ animation: { effect: 'dots' } }, [[0, 0], [900, 0]]))!;
    expect(short.dots!.path).toMatch(/^M 0 0 L 100 0$/);
    expect(long.dots!.count).toBeGreaterThan(short.dots!.count);
    expect(long.dots!.dur).toBeGreaterThan(short.dots!.dur);
  });

  it('only lets known values from a file reach the styles', () => {
    const odd = box({ strokeColor: 'red;background:url(x)', animation: { effect: 'glow', speed: 'warp' as never } });
    const st = loopStyle(odd)!;
    expect(st.vars['--xd-dur']).toBe(`${CYCLE.glow.normal}s`);
    expect(st.vars['--xd-glow']).not.toContain(';');
  });

  it('never flashes more than three times a second (WCAG 2.3.1)', () => {
    expect(maxFlashesPerSecond()).toBeLessThan(3);
  });

  it('pauses with the board and stops for reduced motion', () => {
    expect(ANIMATION_CSS).toContain('.xd-paused .xd-anim');
    expect(ANIMATION_CSS).toContain('prefers-reduced-motion:reduce');
  });
});

describe('centerline', () => {
  it('follows curves the way the line is drawn', () => {
    const el = arrow({ routing: 'curved' }, [[0, 0], [100, 50], [200, 0]]);
    expect(centerline(el)).toMatch(/^M 0 0 C .* C .* 200 0$/);
  });
});

describe('cleanAnimation', () => {
  it('drops settings that do nothing', () => {
    expect(cleanAnimation({ effect: 'none', speed: 'fast', entrance: 'none' })).toBeUndefined();
    expect(cleanAnimation({ effect: 'pulse', speed: 'normal', reverse: false })).toEqual({ effect: 'pulse' });
    expect(cleanAnimation({ entrance: 'fade', order: 2 })).toEqual({ entrance: 'fade', order: 2 });
  });
});

describe('ElementView', () => {
  it('wraps an animated element and marks the line (not its arrowheads) for flowing dashes', () => {
    const html = renderToStaticMarkup(h('svg', null, h(ElementView, { el: arrow({ animation: { effect: 'flow' }, endArrowhead: 'triangle', roughness: 0 }) })));
    expect(html).toContain('xd-anim xd-flow');
    expect(html.match(/class="xd-line"/g)?.length).toBe(1);
  });

  it('draws travelling dots with SVG motion, except in still pictures', () => {
    const el = arrow({ animation: { effect: 'dots' } });
    expect(renderToStaticMarkup(h('svg', null, h(ElementView, { el })))).toContain('<animateMotion');
    expect(renderToStaticMarkup(h('svg', null, h(ElementView, { el, still: true })))).not.toContain('<animateMotion');
  });
});

describe('export', () => {
  it('keeps animation in SVG only when asked', async () => {
    const els = [box({ animation: { effect: 'pulse' } }), arrow({ animation: { effect: 'dots' } })];
    const still = (await exportSvg(els, { background: true, dark: false })).svg;
    const moving = (await exportSvg(els, { background: true, dark: false, animated: true })).svg;
    expect(still).not.toContain('@keyframes');
    expect(still).not.toContain('animateMotion');
    expect(moving).toContain('@keyframes xd-pulse');
    expect(moving).toContain('animateMotion');
  });
});

describe('builds', () => {
  const frame = createElement('frame', { x: 0, y: 0, width: 1000, height: 600, name: 'One' });
  const frame2 = createElement('frame', { x: 1200, y: 0, width: 1000, height: 600, name: 'Two' });
  const a = box({ x: 10, y: 10, animation: { entrance: 'fade' } });
  const b = box({ x: 200, y: 10, animation: { entrance: 'slide', order: 1 } });
  const c = box({ x: 400, y: 10 });
  const g1 = box({ x: 10, y: 300, groupIds: ['g'], animation: { entrance: 'draw', order: 2 } });
  const g2 = box({ x: 200, y: 300, groupIds: ['g'], animation: { entrance: 'fade' } });
  const d = box({ x: 1300, y: 10, animation: { entrance: 'fade' } });
  const elements = [frame, frame2, a, b, c, g1, g2, d];

  it('orders builds by their order, then drawing order, keeping groups together', () => {
    const steps = buildSteps([a, b, c, g1, g2]);
    expect(steps.map((s) => s.ids)).toEqual([[b.id], [g1.id, g2.id], [a.id]]);
    expect(steps[1].entrance).toBe('draw');
  });

  it('assigns elements to the frame they are in', () => {
    const slides = getSlides(elements);
    const members = slideMembers(elements, slides);
    expect(members.get(frame.id)!.map((e) => e.id)).toEqual([a.id, b.id, c.id, g1.id, g2.id]);
    expect(members.get(frame2.id)!.map((e) => e.id)).toEqual([d.id]);
  });

  it('hides builds not reached yet, on this slide and later ones', () => {
    const builds = slideBuilds(elements, getSlides(elements));
    expect(hiddenBuilds(builds, 0, 0).sort()).toEqual([a.id, b.id, g1.id, g2.id, d.id].sort());
    expect(hiddenBuilds(builds, 0, 1)).not.toContain(b.id);
    expect(hiddenBuilds(builds, 0, 3)).toEqual([d.id]);
    expect(hiddenBuilds(builds, 1, 1)).toEqual([]);
  });

  it('uses a frame’s own transition, else the board’s', () => {
    const slides = getSlides([{ ...frame, transition: 'zoom' }, frame2]);
    expect(transitionOf(slides[0], 'fade')).toBe('zoom');
    expect(transitionOf(slides[1], 'fade')).toBe('fade');
    expect(transitionOf({ ...slides[1], frame: { ...frame2, transition: 'bogus' as never } }, 'slide')).toBe('slide');
  });
});

describe('cameraAt', () => {
  const a = { x: 0, y: 0, zoom: 1 };
  const b = { x: -3000, y: 0, zoom: 1 };
  it('starts and ends where it should', () => {
    expect(cameraAt('morph', a, b, 0, 1000, 800)).toEqual(a);
    expect(cameraAt('zoom', a, b, 1, 1000, 800)).toEqual(b);
  });
  it('zooms out mid-way for a zoom transition, not for a smooth pan', () => {
    expect(cameraAt('zoom', a, b, 0.5, 1000, 800).zoom).toBeLessThan(0.5);
    expect(cameraAt('morph', a, b, 0.5, 1000, 800).zoom).toBeCloseTo(1);
  });
});

describe('diagram code', () => {
  // generating from code loads the icon packs; do that once, outside the 5 s per-test limit
  beforeAll(() => loadIcons(), 60_000);

  it('reads animation properties', () => {
    expect(animationFromAttrs({ animate: 'flow', speed: 'fast', reverse: 'true' }, true)).toEqual({ effect: 'flow', speed: 'fast', reverse: true });
    expect(animationFromAttrs({ animate: 'pulse' }, true)).toEqual({ effect: 'flow' });
    expect(animationFromAttrs({ animate: 'dots' }, false)).toEqual({ effect: 'pulse' });
    expect(animationFromAttrs({ enter: 'draw', order: '3' }, false)).toEqual({ entrance: 'draw', order: 3 });
    expect(animationFromAttrs({ color: 'red' }, false)).toBeUndefined();
  });

  it('generates animated elements', async () => {
    const res = await generateFromCode('API [animate: pulse, enter: fade]\nDB\nAPI > DB: reads [animate: dots, speed: slow]');
    const api = res.elements.find((e) => e.text === 'API')!;
    const edge = res.elements.find((e) => e.type === 'arrow')!;
    expect(api.animation).toEqual({ effect: 'pulse', entrance: 'fade' });
    expect(edge.animation).toEqual({ effect: 'dots', speed: 'slow' });
    expect(edge.text).toBe('reads');
    expect(hasLoopingAnimation(res.elements)).toBe(true);
  });

  it('lints animation properties', () => {
    expect(lintCode('A [animate: pulse]\nB\nA > B: [animate: flow, speed: fast, reverse: true, enter: draw, order: 2]')).toEqual([]);
    const typo = lintCode('A [animate: puls]');
    expect(typo[0].fixes[0].changes[0].insert).toBe('pulse');
    const wrong = lintCode('A\nB\nA > B: [animate: spin]');
    expect(wrong).toHaveLength(1);
    expect(wrong[0].fixes.map((f) => f.changes[0].insert)).toEqual(['flow', 'dots']);
    expect(lintCode('A [speed: warp]')[0].severity).toBe('warning');
    expect(lintCode('A\nB\nA > B: [shape: box]')[0].message).toContain('shape');
  });

  it('maps Mermaid edge and class animation', () => {
    expect(animationFromMermaid({ animate: true, linear: true })).toEqual({ effect: 'flow' });
    expect(animationFromMermaid({ animation: 'fast', linear: true })).toEqual({ effect: 'flow', speed: 'fast' });
    expect(animationFromMermaid({ css: ['stroke-dasharray: 9,5', 'animation: dash 60s linear infinite'], linear: true })).toEqual({ effect: 'flow', speed: 'slow' });
    expect(animationFromMermaid({ css: ['animation: pulse 1s infinite'], linear: false })).toEqual({ effect: 'pulse', speed: 'fast' });
    expect(animationFromMermaid({ css: ['stroke: red'], linear: true })).toBeUndefined();
  });
});

describe('Mermaid import', () => {
  it('turns animated Mermaid edges and classes into animations', async () => {
    const res = await generateFromCode(`flowchart LR
  A e1@--> B
  B --> C
  C --> D
  e1@{ animate: true }
  linkStyle 1 stroke-dasharray: 9,5,animation: dash 60s linear infinite
  classDef beat animation: pulse 1s infinite
  class D beat`);
    const arrows = res.elements.filter((e) => e.type === 'arrow');
    expect(arrows.map((e) => e.animation?.effect)).toEqual(['flow', 'flow', undefined]);
    expect(arrows[1].animation?.speed).toBe('slow');
    expect(res.elements.find((e) => e.text === 'D')?.animation).toEqual({ effect: 'pulse', speed: 'fast' });
  });
});

describe('animated agents template', () => {
  it('draws every icon, animates edges and nodes, and has builds on each slide', async () => {
    const { TEMPLATES } = await import('../templates/templates');
    const { loadIcons } = await import('../icons/registry');
    await loadIcons();
    const tpl = TEMPLATES.find((x) => x.id === 'animated-agents')!;
    expect(lintCode(tpl.code!).filter((p) => p.severity !== 'info')).toEqual([]);
    const res = await generateFromCode(tpl.code!);
    expect(res.errors).toEqual([]);
    const els = res.elements;
    expect(els.filter((e) => e.type !== 'frame' && e.type !== 'arrow' && e.type !== 'line' && e.type !== 'text' && !e.icon)).toEqual([]);
    expect(new Set(els.map((e) => e.animation?.effect).filter(Boolean))).toEqual(new Set(['pulse', 'glow', 'blink', 'spin', 'flow', 'dots']));
    const slides = getSlides(els);
    expect(slides.map((s) => s.name)).toEqual(['Gateway', 'Agent runtime', 'Models and tools']);
    expect(slideBuilds(els, slides).map((b) => b.length)).toEqual([2, 3, 3]);
  });
});

describe('spin on a labelled shape', () => {
  it('turns only the icon, keeping the label readable', async () => {
    const { getIcon, loadIcons } = await import('../icons/registry');
    await loadIcons();
    const el = box({ text: 'Loop', icon: getIcon('cog'), animation: { effect: 'spin' } });
    const html = renderToStaticMarkup(h('svg', null, h(ElementView, { el })));
    expect(html.match(/xd-spin/g)).toHaveLength(1);
    expect(html).toMatch(/class="xd-anim xd-spin"[^>]*><svg/);
  });
});
