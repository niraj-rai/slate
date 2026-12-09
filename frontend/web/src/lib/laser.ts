/**
 * The laser pointer: its colours, how long a stroke stays, and the trail itself.
 *
 * A trail is a list of strokes (one per press of the pointer). With the short setting (the
 * original behaviour) each point disappears 0.7 s after it was drawn, so the trail chases the
 * pointer. With a longer setting a whole stroke stays that long after the pointer lifts, then fades
 * out; with "hold" it stays until it is cleared (Escape, or the Clear button).
 *
 * In a live session the person's current stroke travels in their presence (see `LaserPresence`).
 * Each screen keeps its own copy of the others' trails and fades them with its own clock, so the
 * fading is smooth even though presence is sent only ten times a second.
 */
import type { Point } from '../types';

/**
 * Colours that stand out on light and dark boards alike, in sketchy and clean styles: mid-tone,
 * saturated, at least 3:1 against both white and the dark board (checked in laser.test.ts).
 */
export const LASER_COLORS = [
  { id: 'red', value: '#ff3b30' },
  { id: 'orange', value: '#ea580c' },
  { id: 'green', value: '#16a34a' },
  { id: 'blue', value: '#3b82f6' },
  { id: 'magenta', value: '#d946ef' },
] as const;

export type LaserColorId = (typeof LASER_COLORS)[number]['id'];

export const LASER_DURATIONS = ['short', 'medium', 'long', 'longer', 'hold'] as const;
export type LaserDuration = (typeof LASER_DURATIONS)[number];

/** How long (ms) a point (short) or a finished stroke (the others) stays; Infinity: until cleared. */
export const LASER_HOLD_MS: Record<LaserDuration, number> = { short: 700, medium: 2000, long: 5000, longer: 10000, hold: Infinity };

/** A finished stroke on a longer setting fades out over this long once its time is up. */
export const LASER_FADE_MS = 400;
/** The trail's opacity at full strength (as it always was). */
export const LASER_OPACITY = 0.85;

export interface LaserPrefs {
  color: LaserColorId;
  duration: LaserDuration;
}

export const DEFAULT_LASER: LaserPrefs = { color: 'red', duration: 'short' };

/** Saved or received values made safe: anything unknown falls back to the default. */
export function cleanLaser(v: unknown): LaserPrefs {
  const o = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>;
  const color = LASER_COLORS.some((c) => c.id === o.color) ? (o.color as LaserColorId) : DEFAULT_LASER.color;
  const duration = (LASER_DURATIONS as readonly unknown[]).includes(o.duration) ? (o.duration as LaserDuration) : DEFAULT_LASER.duration;
  return { color, duration };
}

export const laserColor = (id: LaserColorId | string) => LASER_COLORS.find((c) => c.id === id)?.value ?? LASER_COLORS[0].value;

export interface LaserPoint {
  p: Point;
  t: number;
}

export interface LaserStroke {
  points: LaserPoint[];
  /** The pointer lifted: the stroke's hold time runs from its last point. */
  done: boolean;
}

/** Starts a new stroke at p. */
export const startStroke = (trail: LaserStroke[], p: Point, now: number): LaserStroke[] => [...endStroke(trail), { points: [{ p, t: now }], done: false }];

/** Adds p to the stroke being drawn (starting one when there is none). */
export function extendStroke(trail: LaserStroke[], p: Point, now: number): LaserStroke[] {
  const last = trail[trail.length - 1];
  if (!last || last.done) return startStroke(trail, p, now);
  return [...trail.slice(0, -1), { ...last, points: [...last.points, { p, t: now }] }];
}

/** The pointer lifted. */
export function endStroke(trail: LaserStroke[]): LaserStroke[] {
  const last = trail[trail.length - 1];
  return last && !last.done ? [...trail.slice(0, -1), { ...last, done: true }] : trail;
}

/** Drops what has faded away by `now`. Returns the same array when nothing changed. */
export function pruneTrail(trail: LaserStroke[], now: number, duration: LaserDuration): LaserStroke[] {
  const ms = LASER_HOLD_MS[duration];
  if (ms === Infinity || !trail.length) return trail;
  let changed = false;
  const out: LaserStroke[] = [];
  for (const s of trail) {
    if (duration === 'short') {
      const points = s.points.filter((x) => now - x.t < ms);
      if (points.length !== s.points.length) changed = true;
      // the stroke being drawn stays (empty) so the next point joins it, not a new stroke
      if (points.length || !s.done) out.push(points.length === s.points.length ? s : { ...s, points });
      continue;
    }
    if (strokeOpacity(s, now, duration) > 0) out.push(s);
    else changed = true;
  }
  return changed ? out : trail;
}

/** How visible a stroke is now, from 0 to 1 (times LASER_OPACITY when drawn). */
export function strokeOpacity(s: LaserStroke, now: number, duration: LaserDuration): number {
  const ms = LASER_HOLD_MS[duration];
  if (!s.done || ms === Infinity || duration === 'short') return 1;
  const last = s.points[s.points.length - 1];
  if (!last) return 0;
  const left = ms + LASER_FADE_MS - (now - last.t);
  return Math.max(0, Math.min(1, left / LASER_FADE_MS));
}

/** Whether anything is still showing that will need redrawing as time passes. */
export const trailAnimating = (trail: LaserStroke[], duration: LaserDuration) => trail.length > 0 && LASER_HOLD_MS[duration] !== Infinity;

/* ---------- live sessions ---------- */

/** The most points of the current stroke sent with each presence update. */
export const LASER_SEND_POINTS = 48;

/**
 * The laser as it travels in someone's presence: their colour and duration, the stroke they are
 * drawing (`k` counts strokes, `n` counts its points so far, `p` the last few as flat x,y pairs),
 * whether it has ended, and how many times they cleared their trail.
 */
export interface LaserPresence {
  c: LaserColorId;
  d: LaserDuration;
  k: number;
  n: number;
  p: number[];
  up: boolean;
  x: number;
}

const round = (n: number) => Math.round(n * 10) / 10;

/** What to send for this person's trail. */
export function laserPresence(prefs: LaserPrefs, trail: LaserStroke[], strokeCount: number, pointCount: number, clears: number): LaserPresence {
  const last = trail[trail.length - 1];
  const pts = last ? last.points.slice(-LASER_SEND_POINTS) : [];
  return { c: prefs.color, d: prefs.duration, k: strokeCount, n: pointCount, p: pts.flatMap((x) => [round(x.p[0]), round(x.p[1])]), up: !last || last.done, x: clears };
}

/** Received presence made safe, or null when it isn't a laser. */
export function readLaserPresence(v: unknown): LaserPresence | null {
  if (!v || typeof v !== 'object') return null;
  const o = v as Record<string, unknown>;
  const { color, duration } = cleanLaser({ color: o.c, duration: o.d });
  const int = (n: unknown) => (typeof n === 'number' && Number.isInteger(n) && n >= 0 && n < 2 ** 31 ? n : 0);
  const p = Array.isArray(o.p) ? o.p.slice(0, LASER_SEND_POINTS * 2) : [];
  if (p.length % 2 || !p.every((n) => typeof n === 'number' && Number.isFinite(n) && Math.abs(n) < 1e7)) return null;
  return { c: color, d: duration, k: int(o.k), n: int(o.n), p: p as number[], up: o.up !== false, x: int(o.x) };
}

/** Another person's trail as this screen keeps it. */
export interface RemoteLaser {
  color: LaserColorId;
  duration: LaserDuration;
  /** The stroke and point counts seen so far, and their clear count. */
  k: number;
  n: number;
  x: number;
  trail: LaserStroke[];
}

/**
 * Updates the others' trails from everyone's presence: new points timed with `now`, and people who
 * left or stopped sending a laser dropped. `seen` is the presence each was last updated from, so an
 * unchanged one isn't taken in twice. Returns the same map when nothing changed.
 */
export function mergeLasers(
  lasers: ReadonlyMap<number, RemoteLaser & { from: LaserPresence }>,
  people: { clientId: number; laser: LaserPresence | null }[],
  now: number,
): Map<number, RemoteLaser & { from: LaserPresence }> {
  let out: Map<number, RemoteLaser & { from: LaserPresence }> | null = null;
  const edit = () => (out ??= new Map(lasers));
  for (const p of people) {
    const prev = lasers.get(p.clientId);
    if (!p.laser || prev?.from === p.laser) continue;
    edit().set(p.clientId, { ...mergeLaser(prev, p.laser, now), from: p.laser });
  }
  for (const id of lasers.keys()) if (!people.some((p) => p.clientId === id && p.laser)) edit().delete(id);
  return out ?? (lasers as Map<number, RemoteLaser & { from: LaserPresence }>);
}

/** Folds a presence update into what this screen shows for that person, timing new points with `now`. */
export function mergeLaser(prev: RemoteLaser | undefined, msg: LaserPresence, now: number): RemoteLaser {
  let trail = prev?.trail ?? [];
  if (prev && msg.x !== prev.x) trail = [];
  const pts: Point[] = [];
  for (let i = 0; i < msg.p.length; i += 2) pts.push([msg.p[i], msg.p[i + 1]]);
  const sameStroke = !!prev && msg.k === prev.k && msg.x === prev.x;
  // only the points not seen yet: the update repeats the stroke's last few
  const fresh = sameStroke ? Math.max(0, Math.min(pts.length, msg.n - prev.n)) : msg.k === 0 ? 0 : pts.length;
  if (!sameStroke && fresh) trail = startStroke(trail, pts[pts.length - fresh], now);
  for (const p of pts.slice(pts.length - fresh + (sameStroke ? 0 : 1))) trail = extendStroke(trail, p, now);
  if (msg.up) trail = endStroke(trail);
  return { color: msg.c, duration: msg.d, k: msg.k, n: msg.n, x: msg.x, trail };
}
