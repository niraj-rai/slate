import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { createElement as h } from 'react';
import type { Point, XElement } from '../types';
import { createElement, mutate } from './element';
import { canRotate, normalizeAngle, rotateElements, rotationCenter, snapAngle, toDegrees } from './rotation';
import { getElementBounds, hitTest } from './geometry';
import { getTransformHandles } from '../canvas/handles';
import { buildXDrawFile, exportSvg } from './export';
import { parseXDrawFile } from './insert';
import { decodeShareHash, encodeShareLink } from './share';
import { sanitizeElement } from '../collab/validate';
import { ElementView } from '../render/ElementView';

const box = (id: string, x: number, y: number, w = 100, h = 50, extra: Partial<XElement> = {}) => createElement('rectangle', { id, x, y, width: w, height: h, ...extra });
const apply = (els: XElement[], updates: Map<string, Partial<XElement>>) => els.map((e) => (updates.has(e.id) ? mutate(e, updates.get(e.id)!) : e));
const near = (a: Point, b: Point) => {
  expect(a[0]).toBeCloseTo(b[0], 6);
  expect(a[1]).toBeCloseTo(b[1], 6);
};
const centre = (e: XElement): Point => [e.x + e.width / 2, e.y + e.height / 2];

describe('angles', () => {
  it('normalises into [0, 2π) and reads whole degrees', () => {
    expect(normalizeAngle(-Math.PI / 2)).toBeCloseTo((3 * Math.PI) / 2);
    expect(normalizeAngle(Math.PI * 4)).toBe(0);
    expect(toDegrees(Math.PI / 2)).toBe(90);
    expect(toDegrees(-Math.PI / 12)).toBe(345);
    expect(toDegrees(Math.PI * 2 - 1e-12)).toBe(0);
  });

  it('snaps to 15° steps', () => {
    expect(toDegrees(snapAngle((22 * Math.PI) / 180))).toBe(15);
    expect(toDegrees(snapAngle((23 * Math.PI) / 180))).toBe(30);
    expect(snapAngle(0.01)).toBe(0);
  });
});

describe('rotating elements', () => {
  it('turns a single shape around its own centre: only the angle changes', () => {
    const a = box('a', 10, 20);
    const next = apply([a], rotateElements([a], rotationCenter([a]), Math.PI / 4))[0];
    expect(next.angle).toBeCloseTo(Math.PI / 4);
    expect(next.x).toBeCloseTo(10);
    expect(next.y).toBeCloseTo(20);
  });

  it('turns several shapes around the centre of the selection', () => {
    const a = box('a', 0, 0); // centre 50,25
    const b = box('b', 200, 0); // centre 250,25
    const c = rotationCenter([a, b]);
    near(c, [150, 25]);
    const [na, nb] = apply([a, b], rotateElements([a, b], c, Math.PI / 2));
    // a quarter turn clockwise (screen y points down): left of centre goes above it
    near(centre(na), [150, -75]);
    near(centre(nb), [150, 125]);
    expect(na.angle).toBeCloseTo(Math.PI / 2);
    expect(nb.angle).toBeCloseTo(Math.PI / 2);
    // sizes are kept
    expect(na.width).toBe(100);
    expect(na.height).toBe(50);
  });

  it('adds the turn to an angle a shape already has', () => {
    const a = box('a', 0, 0, 100, 50, { angle: (350 * Math.PI) / 180 });
    const b = box('b', 300, 0);
    const [na] = apply([a, b], rotateElements([a, b], rotationCenter([a, b]), (20 * Math.PI) / 180));
    expect(toDegrees(na.angle)).toBe(10);
  });

  it('turns the points of lines and drawings and leaves their angle at 0', () => {
    const line = createElement('line', { id: 'l', x: 0, y: 0, points: [[0, 0], [100, 0], [100, 100]] });
    const pen = createElement('freedraw', { id: 'f', x: 0, y: 0, points: [[0, 0], [50, 0]], width: 50, height: 0 });
    const [nl, nf] = apply([line, pen], rotateElements([line, pen], [0, 0], Math.PI));
    expect(nl.angle).toBe(0);
    expect(nf.angle).toBe(0);
    const absLine = nl.points!.map(([x, y]) => [nl.x + x, nl.y + y] as Point);
    near(absLine[1], [-100, 0]);
    near(absLine[2], [-100, -100]);
    // drawings stay normalised: points start at their own top-left
    expect(Math.min(...nf.points!.map((p) => p[0]))).toBeCloseTo(0);
    near([nf.x, nf.y], [-50, 0]);
  });

  it('round-trips: turning back by the same amount restores the board', () => {
    const els = [box('a', 0, 0), box('b', 140, 60, 40, 40, { angle: 0.3 })];
    const c = rotationCenter(els);
    const there = apply(els, rotateElements(els, c, 1.1));
    const back = apply(there, rotateElements(there, c, -1.1));
    back.forEach((e, i) => {
      near([e.x, e.y], [els[i].x, els[i].y]);
      expect(normalizeAngle(e.angle)).toBeCloseTo(els[i].angle);
    });
  });
});

describe('the rotate handle', () => {
  it('shows for a shape, a drawing, a polyline and a multi-selection, but not a plain two-point line or a locked shape', () => {
    const shape = box('a', 0, 0);
    const pen = createElement('freedraw', { x: 0, y: 0, points: [[0, 0], [30, 30]], width: 30, height: 30 });
    const poly = createElement('line', { x: 0, y: 0, points: [[0, 0], [50, 0], [50, 50]] });
    const two = createElement('arrow', { x: 0, y: 0, points: [[0, 0], [50, 0]] });
    expect(canRotate([shape])).toBe(true);
    expect(canRotate([pen])).toBe(true);
    expect(canRotate([poly])).toBe(true);
    expect(canRotate([shape, two])).toBe(true);
    expect(canRotate([two])).toBe(false);
    expect(canRotate([{ ...shape, locked: true }])).toBe(false);
    const has = (els: XElement[]) => getTransformHandles(els, 1).some((x) => x.type === 'rotation');
    expect(has([shape, box('b', 300, 0)])).toBe(true);
    expect(has([two])).toBe(false);
  });

  it('sits above the box and turns with a rotated shape', () => {
    const a = box('a', 0, 0, 100, 50, { angle: Math.PI });
    const h = getTransformHandles([a], 1).find((x) => x.type === 'rotation')!;
    // upside down: the handle is now below the shape
    expect(h.p[1]).toBeGreaterThan(50);
    expect(h.p[0]).toBeCloseTo(50);
  });
});

describe('a rotated shape everywhere else', () => {
  const rotated = box('r', 0, 0, 200, 20, { angle: Math.PI / 2, text: 'Hi' });

  it('hit-tests and measures along its turned outline', () => {
    // a 200×20 bar turned upright: centre 100,10, now 20 wide and 200 tall
    expect(hitTest(rotated, [100, -80], 2)).toBe(true);
    expect(hitTest(rotated, [180, 10], 2)).toBe(false);
    const b = getElementBounds(rotated);
    expect(b.maxX - b.minX).toBeCloseTo(20);
    expect(b.maxY - b.minY).toBeCloseTo(200);
  });

  it('keeps its angle in .xdraw files, share links and live sessions', async () => {
    const file = parseXDrawFile(JSON.stringify(buildXDrawFile('b', [rotated], '')))!;
    expect(file.elements[0].angle).toBeCloseTo(Math.PI / 2);
    const link = await encodeShareLink(file);
    const shared = await decodeShareHash(link.slice(link.indexOf('#')));
    expect(shared!.elements[0].angle).toBeCloseTo(Math.PI / 2);
    expect(sanitizeElement(rotated.id, rotated as unknown as Record<string, unknown>)?.angle).toBeCloseTo(Math.PI / 2);
  });

  it('draws turned on the canvas and in SVG exports (PNG export renders the same SVG)', async () => {
    const markup = renderToStaticMarkup(h('svg', null, h(ElementView, { el: rotated })));
    expect(markup).toContain('rotate(90 100 10)');
    const { svg, width, height } = await exportSvg([rotated], { background: false, dark: false, padding: 0 });
    expect(svg).toContain('rotate(90 100 10)');
    // the export frames the turned shape, not the unturned one
    expect(width).toBe(20);
    expect(height).toBe(200);
  });
});
