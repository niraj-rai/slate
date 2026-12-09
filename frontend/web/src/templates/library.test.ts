import { beforeAll, describe, expect, it } from 'vitest';
import { SHAPE_GROUPS, SHAPE_ITEMS, buildShape } from './library';
import { device } from './mockups';
import { mk } from './kit';
import { loadIcons } from '../icons/registry';
import { DEFAULT_STYLE } from '../lib/constants';
import { t } from '../i18n';
import { getCommonBounds } from '../lib/geometry';

beforeAll(() => loadIcons(), 60_000);

const sketch = { ...DEFAULT_STYLE, roughness: 1 };
const clean = { ...DEFAULT_STYLE, roughness: 0 };

describe('built-in shape library', () => {
  it('has unique ids and a translated name for every group and item', () => {
    expect(new Set(SHAPE_ITEMS.map((i) => i.id)).size).toBe(SHAPE_ITEMS.length);
    for (const g of SHAPE_GROUPS) expect(t(g.labelKey)).not.toMatch(/^library\./);
    for (const i of SHAPE_ITEMS) expect(t(i.nameKey), i.id).not.toMatch(/^library\./);
  });

  it('covers process diagrams, every device in both orientations, and the common widgets', () => {
    const ids = SHAPE_ITEMS.map((i) => i.id);
    for (const d of ['iphone', 'android', 'ipad', 'android-tablet']) expect(ids).toEqual(expect.arrayContaining([`${d}-portrait`, `${d}-landscape`]));
    expect(ids).toEqual(expect.arrayContaining(['browser', 'desktop-window', 'lanes-h', 'lanes-v', 'cross-functional', 'fishbone', 'bpmn-gateway']));
    expect(ids).toEqual(expect.arrayContaining(['nav-ios', 'tabbar-ios', 'button-primary', 'input', 'list-item', 'card', 'modal', 'toggle', 'keyboard', 'status-ios']));
  });

  it.each(SHAPE_ITEMS.map((i) => [i.id, i] as const))('%s builds in both looks, grouped, with its icons', (_, item) => {
    for (const style of [sketch, clean]) {
      const els = buildShape(item, style);
      expect(els.length).toBeGreaterThan(0);
      expect(getCommonBounds(els)).toBeTruthy();
      expect(els.every((e) => [e.x, e.y, e.width, e.height].every(Number.isFinite))).toBe(true);
      expect(els.every((e) => e.roughness === style.roughness)).toBe(true);
      expect(els.filter((e) => e.type === 'icon').every((e) => e.icon)).toBe(true);
      // more than one element: one group, so the piece moves as a whole
      if (els.length > 1) expect(new Set(els.map((e) => e.groupIds.at(-1))).size).toBe(1);
    }
  });
});

describe('device frames', () => {
  it('swaps the screen size for landscape', () => {
    const h = mk(clean);
    for (const kind of ['iphone', 'android', 'ipad', 'android-tablet'] as const) {
      const p = device(h, kind, 'portrait').screen;
      const l = device(h, kind, 'landscape').screen;
      expect(p.h).toBeGreaterThan(p.w);
      expect([l.w, l.h]).toEqual([p.h, p.w]);
    }
  });

  it('keeps the screen inside the bezel', () => {
    const d = device(mk(clean), 'iphone', 'portrait', 100, 50);
    const [bezel] = d.els;
    expect(d.screen.x).toBeGreaterThan(bezel.x);
    expect(d.screen.x + d.screen.w).toBeLessThan(bezel.x + bezel.width);
    expect(d.screen.y + d.screen.h).toBeLessThan(bezel.y + bezel.height);
  });
});
