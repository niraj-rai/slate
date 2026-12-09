/**
 * The signed-in person's own settings on the server: the platform's preferences store
 * (`/platform/preferences/{key}`), one JSON value per key, kept per person, at most 64 KB each.
 * When to read and write them is store/settingsSync.ts's business.
 */
import { authFetch } from './session';

/** What Canvas keeps under each key: the value and when it was last changed on any device. */
export interface Stamped<T> {
  updatedAt: number;
  value: T;
}

export class PreferenceTooLarge extends Error {}

const path = (key: string) => `/platform/preferences/${encodeURIComponent(key)}`;

/** The stored value, or null when the person never set it. */
export async function getPreference<T>(key: string): Promise<Stamped<T> | null> {
  const res = await authFetch(path(key));
  if (res.status === 204) return null;
  if (!res.ok) throw new Error(`preferences: ${res.status}`);
  return res.json();
}

export async function putPreference<T>(key: string, value: Stamped<T>): Promise<void> {
  const res = await authFetch(path(key), { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(value) });
  if (res.status === 413) throw new PreferenceTooLarge(key);
  if (!res.ok) throw new Error(`preferences: ${res.status}`);
}
