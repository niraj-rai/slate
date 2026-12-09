import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { routeOf } from '../account/routes';
import { authFetch, completeMfa, refresh, refusalOf, returnPath, signIn, signOut, useSession } from './session';

const user = { id: 'u_1', email: 'ada@example.test', firstName: 'Ada', lastName: 'Lovelace', roles: ['canvas.member'], mfaEnabled: false };
const session = (token = 'access-1') => ({ kind: 'session', accessToken: token, expiresAt: new Date(Date.now() + 30 * 60_000).toISOString(), user });
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const problem = (status: number, extra: Record<string, unknown> = {}) => json({ title: 'x', status, ...extra }, status);

let fetchMock: ReturnType<typeof vi.fn>;
beforeEach(() => {
  vi.stubEnv('VITE_API_URL', 'https://api.example');
  fetchMock = vi.fn();
  vi.stubGlobal('fetch', fetchMock);
  useSession.setState({ status: 'unknown', user: null });
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('refusalOf', () => {
  it('turns the API’s statuses and types into reasons a screen can act on', async () => {
    expect((await refusalOf(problem(401))).refusal).toBe('invalid-credentials');
    expect((await refusalOf(problem(403, { type: 'email-not-verified' }))).refusal).toBe('email-not-verified');
    expect((await refusalOf(problem(403, { type: 'sso-required' }))).refusal).toBe('sso-required');
    expect((await refusalOf(problem(403))).refusal).toBe('inactive');
    expect((await refusalOf(problem(423))).refusal).toBe('locked');
    expect((await refusalOf(problem(429))).refusal).toBe('rate-limited');
    expect((await refusalOf(problem(400, { title: 'Password rejected' }))).refusal).toBe('weak-password');
    expect((await refusalOf(new Response('oops', { status: 500 }))).refusal).toBe('unknown');
  });
});

describe('signing in', () => {
  it('signs in with the session header and the cookie, and keeps only the access token', async () => {
    fetchMock.mockResolvedValueOnce(json(session()));
    expect(await signIn('ada@example.test', 'pw')).toBeNull();
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://api.example/v1/canvas/session');
    expect(init.credentials).toBe('include');
    expect(init.headers['X-Canvas-Session']).toBe('1');
    expect(useSession.getState()).toMatchObject({ status: 'signed-in', user: { email: 'ada@example.test' } });

    fetchMock.mockResolvedValueOnce(new Response('{}'));
    await authFetch('/v1/canvas/whatever');
    expect(fetchMock.mock.calls[1][1].headers.Authorization).toBe('Bearer access-1');
  });

  it('hands back the challenge when a second factor is needed, then finishes with the code', async () => {
    fetchMock.mockResolvedValueOnce(json({ kind: 'mfa', challengeToken: 'c1', type: 'Email', maskedDestination: 'a***@example.test', expiresAt: '' }));
    const challenge = await signIn('ada@example.test', 'pw');
    expect(challenge?.challengeToken).toBe('c1');
    expect(useSession.getState().status).toBe('unknown');

    fetchMock.mockResolvedValueOnce(problem(401));
    await expect(completeMfa('c1', '000000')).rejects.toMatchObject({ refusal: 'invalid-code' });
    fetchMock.mockResolvedValueOnce(json(session()));
    await completeMfa('c1', '123456');
    expect(useSession.getState().status).toBe('signed-in');
  });

  it('says why a sign-in was refused', async () => {
    fetchMock.mockResolvedValueOnce(problem(403, { type: 'email-not-verified' }));
    await expect(signIn('ada@example.test', 'pw')).rejects.toMatchObject({ refusal: 'email-not-verified' });
    fetchMock.mockRejectedValueOnce(new TypeError('network'));
    await expect(signIn('ada@example.test', 'pw')).rejects.toMatchObject({ refusal: 'offline' });
  });
});

describe('refresh and sign out', () => {
  it('shares one request between callers, because each refresh rotates the cookie', async () => {
    fetchMock.mockResolvedValue(json(session('access-2')));
    const [a, b] = await Promise.all([refresh(), refresh()]);
    expect([a, b]).toEqual([true, true]);
    // (accepting a session also asks /platform/auth/me for the person's permissions)
    expect(fetchMock.mock.calls.filter(([url]) => String(url).endsWith('/session/refresh'))).toHaveLength(1);
  });

  it('is signed out when there is no session, and stays as it was when offline', async () => {
    fetchMock.mockResolvedValueOnce(problem(401));
    expect(await refresh()).toBe(false);
    expect(useSession.getState().status).toBe('signed-out');

    useSession.setState({ status: 'signed-in', user });
    fetchMock.mockRejectedValueOnce(new TypeError('offline'));
    expect(await refresh()).toBe(false);
    expect(useSession.getState().status).toBe('signed-in');
  });

  it('never calls a server in the Local edition', async () => {
    vi.stubEnv('VITE_API_URL', '');
    expect(await refresh()).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(useSession.getState().status).toBe('signed-out');
  });

  it('forgets the person even if the server can’t be told', async () => {
    useSession.setState({ status: 'signed-in', user });
    fetchMock.mockRejectedValueOnce(new TypeError('offline'));
    await expect(signOut()).rejects.toBeTruthy();
    expect(useSession.getState()).toMatchObject({ status: 'signed-out', user: null });
  });
});

describe('addresses', () => {
  it('only returns to a path on this site, never back into the account pages', () => {
    expect(returnPath('?return=/boards')).toBe('/boards');
    expect(returnPath('?return=//evil.example')).toBe('/');
    expect(returnPath('?return=https://evil.example')).toBe('/');
    expect(returnPath('?return=/account/sign-in')).toBe('/');
    expect(returnPath('')).toBe('/');
  });

  it('maps account addresses to pages, defaulting to sign in', () => {
    expect(routeOf('/account/sign-up')).toBe('sign-up');
    expect(routeOf('/account/reset-password/')).toBe('reset-password');
    expect(routeOf('/account')).toBe('sign-in');
    expect(routeOf('/account/nope')).toBe('sign-in');
  });
});
