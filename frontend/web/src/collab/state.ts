/**
 * Live-session state the interface reads. Kept apart from the session code (Yjs and friends),
 * which loads only when a session starts.
 */
import { create } from 'zustand';
import type { Point } from '../types';
import type { RoomRef } from './crypto';
import type { LaserPresence } from '../lib/laser';

export type LiveStatus =
  /** no live session on this board */
  | 'off'
  | 'connecting'
  | 'live'
  /** this device is offline; edits are saved and sync later */
  | 'offline'
  /** the relay can't be reached or refused (for example its free daily allowance is used up) */
  | 'unavailable';

export interface Participant {
  clientId: number;
  name: string;
  color: string;
  /** World coordinates of their pointer, or null when it is off the canvas. */
  cursor: Point | null;
  selection: string[];
  editing: string | null;
  /** What they are looking at: the world point at the centre of their screen, and their zoom. */
  view: { cx: number; cy: number; zoom: number } | null;
  /** Their laser pointer: colour, how long it stays, and the stroke being drawn. */
  laser: LaserPresence | null;
  self: boolean;
}

interface LiveState {
  status: LiveStatus;
  /** The board the session belongs to. */
  boardId: string | null;
  room: RoomRef | null;
  /** Everyone in the room, this tab included (self: true). */
  people: Participant[];
  /** The person whose view this screen follows, or null. */
  following: number | null;
}

export const useLive = create<LiveState>(() => ({ status: 'off', boardId: null, room: null, people: [], following: null }));

/** The relay address for this build; empty means live sessions are hidden. */
export function relayUrl(): string {
  const url = import.meta.env.VITE_COLLAB_URL;
  if (url) return url.replace(/\/+$/, '');
  return import.meta.env.DEV ? 'ws://localhost:8787' : '';
}

export const liveAvailable = () => !!relayUrl();
