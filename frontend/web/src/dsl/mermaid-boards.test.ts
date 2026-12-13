import { beforeAll, describe, expect, it } from 'vitest';
import { generateFromCode } from './generate';
import { loadIcons } from '../icons/registry';
import type { XElement } from '../types';

beforeAll(() => loadIcons(), 60_000);

const draw = async (code: string) => {
  const res = await generateFromCode(code);
  expect(res.errors).toEqual([]);
  expect(res.note).toBeUndefined(); // drawn as shapes, not inserted as a picture
  expect(res.elements.some((e) => e.type === 'image')).toBe(false);
  return res.elements;
};
const withText = (els: XElement[], text: string) => els.find((e) => e.text === text || e.name === text);
const overlap = (a: XElement, b: XElement) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

describe('Mermaid mind maps', () => {
  const CODE = `mindmap
  root((Product launch))
    Marketing
      Ads
      [Blog posts]
    Engineering
      (API)
      Infra
    Sales`;

  it('draws every node as an editable shape, joined to its parent', async () => {
    const els = await draw(CODE);
    const root = withText(els, 'Product launch')!;
    expect(root.type).toBe('ellipse');
    for (const name of ['Marketing', 'Ads', 'Blog posts', 'Engineering', 'API', 'Infra', 'Sales']) expect(withText(els, name), name).toBeDefined();
    const links = els.filter((e) => e.type === 'arrow');
    expect(links).toHaveLength(7);
    const ads = withText(els, 'Ads')!;
    const marketing = withText(els, 'Marketing')!;
    expect(links.some((l) => l.startBinding?.elementId === marketing.id && l.endBinding?.elementId === ads.id)).toBe(true);
    expect(els.every((e) => e.meta?.source === 'code')).toBe(true);
  });

  it('keeps the boxes apart', async () => {
    const boxes = (await draw(CODE)).filter((e) => e.type === 'rectangle' || e.type === 'ellipse');
    for (const a of boxes) for (const b of boxes) if (a !== b) expect(overlap(a, b), `${a.text} / ${b.text}`).toBe(false);
  });
});

describe('Mermaid timelines', () => {
  it('draws each period on a line, with its events and its section', async () => {
    const els = await draw(`timeline
  title Project timeline
  section Discovery
    Jan : Kick-off : Team formed
    Mar : Interviews
  section Build
    May : Alpha`);
    expect(withText(els, 'Project timeline')).toBeDefined();
    for (const period of ['Jan', 'Mar', 'May']) expect(withText(els, period), period).toBeDefined();
    expect(withText(els, 'Kick-off\nTeam formed')).toBeDefined();
    expect(withText(els, 'Discovery')).toBeDefined();
    expect(withText(els, 'Build')).toBeDefined();
    // in order along the line
    const x = (t: string) => withText(els, t)!.x;
    expect(x('Jan')).toBeLessThan(x('Mar'));
    expect(x('Mar')).toBeLessThan(x('May'));
    // the section names sit below every card
    const cards = els.filter((e) => e.type === 'rectangle');
    expect(withText(els, 'Discovery')!.y).toBeGreaterThan(Math.max(...cards.map((c) => c.y + c.height)));
  });
});

describe('Mermaid kanban boards', () => {
  it('draws each column as a frame holding its cards, with their details', async () => {
    const els = await draw(`kanban
  todo[To do]
    t1[Design onboarding]@{ assigned: 'Sam', priority: 'High', ticket: 'PRJ-12' }
    t2[Set up analytics]
  doing[In progress]
    t3[Build sign-up API]
  done[Done]`);
    const frames = els.filter((e) => e.type === 'frame');
    expect(frames.map((f) => f.name)).toEqual(['To do', 'In progress', 'Done']);
    const card = withText(els, 'Design onboarding\n\nPRJ-12 · Sam · High')!;
    expect(card.type).toBe('sticky');
    const inside = (e: XElement, f: XElement) => e.x >= f.x && e.x + e.width <= f.x + f.width && e.y >= f.y && e.y + e.height <= f.y + f.height;
    expect(inside(card, frames[0])).toBe(true);
    expect(inside(withText(els, 'Build sign-up API')!, frames[1])).toBe(true);
  });
});
