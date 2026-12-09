import { describe, expect, it } from 'vitest';
import {
  DEFAULT_LASER,
  LASER_COLORS,
  LASER_FADE_MS,
  LASER_HOLD_MS,
  cleanLaser,
  endStroke,
  extendStroke,
  laserPresence,
  mergeLaser,
  mergeLasers,
  pruneTrail,
  readLaserPresence,
  startStroke,
  strokeOpacity,
  trailAnimating,
  type LaserStroke,
} from './laser';

const luminance = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

describe('laser colours', () => {
  it('keeps the original red as the default', () => {
    expect(DEFAULT_LASER).toEqual({ color: 'red', duration: 'short' });
    expect(LASER_COLORS[0]).toEqual({ id: 'red', value: '#ff3b30' });
  });

  it.each(LASER_COLORS.map((c) => [c.id, c.value]))('%s stands out on light and dark boards', (_id, value) => {
    expect(contrast(value, '#ffffff')).toBeGreaterThanOrEqual(3);
    expect(contrast(value, '#121212')).toBeGreaterThanOrEqual(4);
  });
});

describe('cleanLaser', () => {
  it('keeps known values and falls back for anything else', () => {
    expect(cleanLaser({ color: 'blue', duration: 'hold' })).toEqual({ color: 'blue', duration: 'hold' });
    expect(cleanLaser({ color: '#123456', duration: 'forever' })).toEqual(DEFAULT_LASER);
    expect(cleanLaser(undefined)).toEqual(DEFAULT_LASER);
    expect(cleanLaser('red')).toEqual(DEFAULT_LASER);
  });
});

describe('strokes', () => {
  it('builds strokes from presses and moves', () => {
    let t = startStroke([], [0, 0], 0);
    t = extendStroke(t, [1, 1], 10);
    t = endStroke(t);
    t = extendStroke(t, [5, 5], 20); // a move after lifting starts a new stroke
    expect(t).toHaveLength(2);
    expect(t[0]).toMatchObject({ done: true, points: [{ p: [0, 0] }, { p: [1, 1] }] });
    expect(t[1]).toMatchObject({ done: false, points: [{ p: [5, 5] }] });
  });

  it('short: each point goes 0.7 s after it was drawn, as it always has', () => {
    let t = startStroke([], [0, 0], 0);
    t = extendStroke(t, [1, 1], 500);
    const later = pruneTrail(t, 800, 'short');
    expect(later[0].points.map((x) => x.p)).toEqual([[1, 1]]);
    // the stroke being drawn stays, empty, so the next point joins it
    const empty = pruneTrail(t, 2000, 'short');
    expect(empty).toHaveLength(1);
    expect(empty[0].points).toEqual([]);
    expect(pruneTrail(endStroke(t), 2000, 'short')).toEqual([]);
  });

  it('longer settings keep the whole stroke, then fade it out', () => {
    const t = endStroke(extendStroke(startStroke([], [0, 0], 0), [1, 1], 1000));
    const ms = LASER_HOLD_MS.long;
    expect(pruneTrail(t, 1000 + ms - 1, 'long')).toBe(t);
    expect(strokeOpacity(t[0], 1000 + ms - 1, 'long')).toBe(1);
    expect(strokeOpacity(t[0], 1000 + ms + LASER_FADE_MS / 2, 'long')).toBeCloseTo(0.5);
    expect(pruneTrail(t, 1000 + ms + LASER_FADE_MS, 'long')).toEqual([]);
  });

  it('a stroke still being drawn never fades', () => {
    const t = startStroke([], [0, 0], 0);
    expect(strokeOpacity(t[0], 1e9, 'medium')).toBe(1);
    expect(pruneTrail(t, 1e9, 'medium')).toBe(t);
  });

  it('hold: stays until cleared and needs no clock', () => {
    const t = endStroke(startStroke([], [0, 0], 0));
    expect(pruneTrail(t, 1e12, 'hold')).toBe(t);
    expect(strokeOpacity(t[0], 1e12, 'hold')).toBe(1);
    expect(trailAnimating(t, 'hold')).toBe(false);
    expect(trailAnimating(t, 'longer')).toBe(true);
    expect(trailAnimating([], 'short')).toBe(false);
  });
});

describe('live sessions', () => {
  const trailOf = (...pts: [number, number][]): LaserStroke[] => [{ points: pts.map((p, i) => ({ p, t: i })), done: false }];

  it('sends the colour, duration and the last points of the stroke, rounded', () => {
    const msg = laserPresence({ color: 'green', duration: 'hold' }, trailOf([1.234, 2], [3, 4.56]), 3, 2, 1);
    expect(msg).toEqual({ c: 'green', d: 'hold', k: 3, n: 2, p: [1.2, 2, 3, 4.6], up: false, x: 1 });
    const long = laserPresence(DEFAULT_LASER, trailOf(...Array.from({ length: 100 }, (_, i) => [i, i] as [number, number])), 1, 100, 0);
    expect(long.p).toHaveLength(96);
    expect(long.p.slice(-2)).toEqual([99, 99]);
  });

  it('refuses malformed presence and cleans unknown values', () => {
    expect(readLaserPresence(null)).toBeNull();
    expect(readLaserPresence({ p: [1] })).toBeNull();
    expect(readLaserPresence({ p: [1, 'x'] })).toBeNull();
    expect(readLaserPresence({ c: 'evil', d: 'x', k: -1, n: 1.5, p: [1, 2] })).toEqual({ c: 'red', d: 'short', k: 0, n: 0, p: [1, 2], up: true, x: 0 });
  });

  it('takes in only the points not seen yet, timed as they arrive', () => {
    let r = mergeLaser(undefined, { c: 'blue', d: 'medium', k: 1, n: 2, p: [0, 0, 1, 1], up: false, x: 0 }, 100);
    expect(r.trail[0].points).toEqual([
      { p: [0, 0], t: 100 },
      { p: [1, 1], t: 100 },
    ]);
    // the next update repeats the last points and adds one
    r = mergeLaser(r, { c: 'blue', d: 'medium', k: 1, n: 3, p: [0, 0, 1, 1, 2, 2], up: false, x: 0 }, 200);
    expect(r.trail[0].points.map((x) => [x.p, x.t])).toEqual([
      [[0, 0], 100],
      [[1, 1], 100],
      [[2, 2], 200],
    ]);
    r = mergeLaser(r, { c: 'blue', d: 'medium', k: 1, n: 3, p: [0, 0, 1, 1, 2, 2], up: true, x: 0 }, 300);
    expect(r.trail[0].done).toBe(true);
    // a new stroke
    r = mergeLaser(r, { c: 'blue', d: 'medium', k: 2, n: 1, p: [9, 9], up: false, x: 0 }, 400);
    expect(r.trail).toHaveLength(2);
    expect(r.trail[1].points).toEqual([{ p: [9, 9], t: 400 }]);
    // cleared on their side
    r = mergeLaser(r, { c: 'blue', d: 'medium', k: 2, n: 1, p: [9, 9], up: true, x: 1 }, 500);
    expect(r.trail.flatMap((s) => s.points)).toEqual([{ p: [9, 9], t: 500 }]);
    r = mergeLaser(r, { c: 'blue', d: 'medium', k: 0, n: 0, p: [], up: true, x: 2 }, 600);
    expect(r.trail).toEqual([]);
  });

  it('keeps everyone’s trails apart and drops people who left', () => {
    const a = { c: 'red' as const, d: 'short' as const, k: 1, n: 1, p: [0, 0], up: false, x: 0 };
    const b = { ...a, c: 'blue' as const, p: [5, 5] };
    const m1 = mergeLasers(new Map(), [
      { clientId: 1, laser: a },
      { clientId: 2, laser: b },
    ], 0);
    expect([...m1.keys()]).toEqual([1, 2]);
    expect(m1.get(2)?.color).toBe('blue');
    // the same presence again: nothing changes
    expect(mergeLasers(m1, [
      { clientId: 1, laser: a },
      { clientId: 2, laser: b },
    ], 10)).toBe(m1);
    const m2 = mergeLasers(m1, [{ clientId: 1, laser: a }], 20);
    expect([...m2.keys()]).toEqual([1]);
  });
});
