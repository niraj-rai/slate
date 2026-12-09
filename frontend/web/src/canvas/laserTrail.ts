/**
 * This screen's own laser trail. Kept apart from the main store: it changes on every frame while
 * it fades, and only the canvas, the laser options and the live session read it.
 */
import { useEffect, useState } from 'react';
import { create } from 'zustand';
import type { Point } from '../types';
import { endStroke, extendStroke, mergeLasers, pruneTrail, startStroke, type LaserDuration, type LaserPresence, type LaserStroke, type RemoteLaser } from '../lib/laser';

interface LaserTrailState {
  trail: LaserStroke[];
  /** Strokes started so far, and points in the current one: what others use to spot new points. */
  strokes: number;
  points: number;
  /** Times the trail was cleared. */
  clears: number;
}

export const useLaserTrail = create<LaserTrailState>(() => ({ trail: [], strokes: 0, points: 0, clears: 0 }));

const now = () => performance.now();

export function laserDown(p: Point) {
  const s = useLaserTrail.getState();
  useLaserTrail.setState({ trail: startStroke(s.trail, p, now()), strokes: s.strokes + 1, points: 1 });
}

export function laserMove(p: Point) {
  const s = useLaserTrail.getState();
  const last = s.trail[s.trail.length - 1];
  if (!last || last.done) return laserDown(p);
  useLaserTrail.setState({ trail: extendStroke(s.trail, p, now()), points: s.points + 1 });
}

export function laserUp() {
  const s = useLaserTrail.getState();
  const trail = endStroke(s.trail);
  if (trail !== s.trail) useLaserTrail.setState({ trail });
}

/** Removes the whole trail, here and (in a live session) on the others' screens. */
export function clearLaser() {
  const s = useLaserTrail.getState();
  useLaserTrail.setState({ trail: [], clears: s.clears + 1 });
}

/** Lets what has faded go. */
export function pruneLaser(duration: LaserDuration) {
  const s = useLaserTrail.getState();
  const trail = pruneTrail(s.trail, now(), duration);
  if (trail !== s.trail) useLaserTrail.setState({ trail });
}

/** Something is showing that Escape would clear. */
export const hasLaserTrail = () => useLaserTrail.getState().trail.some((x) => x.points.length > 0);

/* ---------- the others' trails, in a live session ---------- */

export type RemoteLasers = Map<number, RemoteLaser & { from: LaserPresence }>;

export const useRemoteLasers = create<{ lasers: RemoteLasers }>(() => ({ lasers: new Map() }));

/** Takes in the others' presence (new points, strokes, clears, colours and durations). */
export function takeRemoteLasers(people: { clientId: number; laser: LaserPresence | null }[]) {
  const { lasers } = useRemoteLasers.getState();
  const next = mergeLasers(lasers, people, now());
  if (next !== lasers) useRemoteLasers.setState({ lasers: next });
}

/** Lets what has faded in the others' trails go. */
export function pruneRemoteLasers() {
  const { lasers } = useRemoteLasers.getState();
  const t = now();
  let next: RemoteLasers | null = null;
  for (const [id, l] of lasers) {
    const trail = pruneTrail(l.trail, t, l.duration);
    if (trail !== l.trail) (next ??= new Map(lasers)).set(id, { ...l, trail });
  }
  if (next) useRemoteLasers.setState({ lasers: next });
}

/** The time, ticking every frame while `active` (a fading trail), so strokes fade smoothly. */
export function useLaserClock(active: boolean): number {
  const [now, setNow] = useState(() => performance.now());
  useEffect(() => {
    if (!active) return;
    let id = requestAnimationFrame(function tick(t) {
      setNow(t);
      id = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(id);
  }, [active]);
  return now;
}
