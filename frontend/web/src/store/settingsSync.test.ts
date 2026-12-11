import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Profile } from '../types';

/** A pretend account: its preferences by key, like /platform/preferences. */
const account = vi.hoisted(() => {
  const values = new Map<string, Map<string, { updatedAt: number; value: unknown }>>();
  let who = 'u_ada';
  let limit = Infinity;
  class PreferenceTooLarge extends Error {}
  const mine = () => values.get(who) ?? values.set(who, new Map()).get(who)!;
  return {
    values,
    as: (id: string) => (who = id),
    mine,
    setLimit: (n: number) => (limit = n),
    reset: () => {
      values.clear();
      who = 'u_ada';
      limit = Infinity;
    },
    api: {
      PreferenceTooLarge,
      getPreference: async (key: string) => structuredClone(mine().get(key) ?? null),
      putPreference: async (key: string, v: { updatedAt: number; value: unknown }) => {
        if (JSON.stringify(v).length > limit) throw new PreferenceTooLarge(key);
        mine().set(key, structuredClone(v));
      },
    },
  };
});

vi.mock('../platform/preferences', () => account.api);
vi.mock('../platform/clientConfig', async (original) => ({
  ...(await original<typeof import('../platform/clientConfig')>()),
  clientConfig: () => ({ signIn: { enabled: true } }),
}));

const { useSession } = await import('../platform/session');
const { storage } = await import('../storage/storage');
const { useStore } = await import('./store');
const sync = await import('./settingsSync');

const person = (id: string, firstName = 'Ada', lastName = 'Lovelace') => ({ id, email: `${id}@example.test`, firstName, lastName, roles: [], mfaEnabled: false });
function signIn(id: string, firstName?: string, lastName?: string) {
  account.as(id);
  useSession.setState({ status: 'signed-in', user: person(id, firstName, lastName) });
}
const signOut = () => useSession.setState({ status: 'signed-out', user: null });

const profile = (name: string): Profile => ({ name, role: 'engineer', useCases: [], avatarColor: '#123456', defaultCanvasThemeId: 'classic', createdAt: 1, updatedAt: 1 });
const item = (id: string) => ({ id, name: id, createdAt: 1, elements: [] });

beforeEach(() => {
  account.reset();
  localStorage.clear();
  signOut();
  useStore.setState({ grid: true, snap: false, shapeRecognition: true, profile: null, library: [], customThemes: [] });
});

describe('settings that follow a signed-in person', () => {
  it('brings the account’s settings to a new device', async () => {
    account.mine().set('canvas:prefs', { updatedAt: 100, value: { grid: false, snap: true, shapeRecognition: false } });
    account.mine().set('canvas:profile', { updatedAt: 100, value: profile('Ada') });
    signIn('u_ada');
    await sync.syncSettings();

    expect(useStore.getState()).toMatchObject({ grid: false, snap: true, shapeRecognition: false });
    expect((await storage.loadPrefs())?.shapeRecognition).toBe(false);
    expect(useStore.getState().profile?.name).toBe('Ada');
    expect((await storage.loadProfile())?.name).toBe('Ada');
    expect((await storage.loadPrefs())?.grid).toBe(false);
  });

  it('gives a new account what this device already has', async () => {
    useStore.setState({ profile: profile('Ada'), library: [item('mine')] });
    signIn('u_ada');
    await sync.syncSettings();

    expect(account.mine().get('canvas:profile')?.value).toMatchObject({ name: 'Ada' });
    expect(account.mine().get('canvas:library')?.value).toEqual([item('mine')]);
    expect(account.mine().get('canvas:prefs')).toBeDefined();
  });

  it('keeps whichever is newer, kind by kind', async () => {
    useStore.setState({ grid: false });
    sync.noteSettingChange('prefs'); // changed here just now
    account.mine().set('canvas:prefs', { updatedAt: 1, value: { grid: true } });
    account.mine().set('canvas:library', { updatedAt: Date.now() + 60_000, value: [item('from-laptop')] });
    useStore.setState({ library: [item('older')] });
    sync.noteSettingChange('library');
    signIn('u_ada');
    await sync.syncSettings();

    expect(useStore.getState().grid).toBe(false); // this device's is newer, and goes to the account
    expect(account.mine().get('canvas:prefs')?.value).toMatchObject({ grid: false });
    expect(useStore.getState().library).toEqual([item('from-laptop')]); // the account's is newer
  });

  it('sends a change made while signed in', async () => {
    signIn('u_ada');
    await sync.syncSettings();
    useStore.setState({ snap: true });
    sync.noteSettingChange('prefs');
    await sync.flushSettings();
    expect(account.mine().get('canvas:prefs')?.value).toMatchObject({ snap: true });
  });

  it('sends nothing while signed out, and catches up at sign-in', async () => {
    useStore.setState({ snap: true });
    sync.noteSettingChange('prefs');
    await sync.flushSettings();
    expect(account.values.size).toBe(0);
    signIn('u_ada');
    await sync.syncSettings();
    expect(account.mine().get('canvas:prefs')?.value).toMatchObject({ snap: true });
  });

  it('never gives one person’s profile or library to the next person on this browser', async () => {
    useStore.setState({ profile: profile('Ada'), library: [item('ada-only')] });
    signIn('u_ada');
    await sync.syncSettings();
    signOut();

    signIn('u_grace', 'Grace', 'Hopper');
    await sync.syncSettings();
    expect(account.mine().get('canvas:profile')).toBeUndefined();
    expect(account.mine().get('canvas:library')).toBeUndefined();
  });

  it('keeps a library too large for the account on this device', async () => {
    account.setLimit(200);
    useStore.setState({ library: [item('x'.repeat(300))] });
    signIn('u_ada');
    await sync.syncSettings();
    expect(account.mine().get('canvas:library')).toBeUndefined();
    expect(useStore.getState().library).toHaveLength(1);
  });

  it('names a profile without a name after the account', async () => {
    useStore.setState({ profile: profile('') });
    signIn('u_ada', 'Ada', 'Lovelace');
    expect(sync.accountName()).toBe('Ada Lovelace');
    await sync.syncSettings();
    expect(useStore.getState().profile?.name).toBe('Ada Lovelace');
  });
});
