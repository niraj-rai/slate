import { createHash } from 'node:crypto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { base64Url, codeChallenge, createPkce } from './oauth';
import { authedFetch, TokenSession, type KeyValueStore } from './session';
import { GoogleDriveProvider } from './gdrive';
import { OneDriveProvider } from './onedrive';
import { DropboxProvider, dropboxArg } from './dropbox';
import { CloudAuthError, CloudError } from './types';

function memoryStore(): KeyValueStore & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return { data, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v), removeItem: (k) => void data.delete(k) };
}

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

/** A fetch mock that answers each call from a queue and records requests. */
function mockFetch(...responses: (Response | ((url: string, init?: RequestInit) => Response))[]) {
  const fn = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const next = responses.shift();
    if (!next) throw new Error(`unexpected request: ${String(input)}`);
    return typeof next === 'function' ? next(String(input), init) : next;
  });
  const call = (i: number) => {
    const [url, init] = fn.mock.calls[i] as [string, RequestInit | undefined];
    return { url: String(url), init: init ?? {}, headers: new Headers(init?.headers), body: init?.body };
  };
  return { fn: fn as unknown as typeof fetch, mock: fn, call };
}

const NOW = 1_700_000_000_000;
const now = () => NOW;
const signedIn = (store: KeyValueStore, key: string, extra: object = {}) =>
  store.setItem(`slate:cloud:${key}`, JSON.stringify({ accessToken: 'tok-1', expiresAt: NOW + 3_600_000, ...extra }));

describe('PKCE', () => {
  it('derives the S256 challenge from the verifier', async () => {
    const verifier = 'dBjftJeZ4CVP-mJ92K9ws4sAx_uHrIQm6VW1KzKzaiUSGWGOgHE';
    const expected = createHash('sha256').update(verifier).digest('base64url');
    expect(await codeChallenge(verifier)).toBe(expected);
  });

  it('makes url-safe verifiers of a valid length', async () => {
    const { verifier, challenge } = await createPkce();
    expect(verifier).toMatch(/^[\w-]{43,128}$/);
    expect(challenge).toMatch(/^[\w-]{43}$/);
    expect(base64Url(new Uint8Array([251, 255]))).toBe('-_8');
  });
});

describe('authedFetch', () => {
  let store: ReturnType<typeof memoryStore>;
  let session: TokenSession;
  beforeEach(() => {
    store = memoryStore();
    session = new TokenSession('x', store, now);
  });

  it('sends the bearer token', async () => {
    signedIn(store, 'x');
    const f = mockFetch(json({ ok: 1 }));
    await authedFetch(session, null, f.fn, 'https://api.example/a');
    expect(f.call(0).headers.get('Authorization')).toBe('Bearer tok-1');
  });

  it('refreshes after a 401 and retries once', async () => {
    signedIn(store, 'x', { refreshToken: 'r' });
    const refresh = vi.fn(async () => ({ accessToken: 'tok-2', expiresAt: NOW + 3_600_000, refreshToken: 'r' }));
    const f = mockFetch(json({}, 401), json({ ok: 1 }));
    await authedFetch(session, refresh, f.fn, 'https://api.example/a');
    expect(refresh).toHaveBeenCalledOnce();
    expect(f.call(1).headers.get('Authorization')).toBe('Bearer tok-2');
    expect(session.get()?.accessToken).toBe('tok-2');
  });

  it('refreshes before the request when the token is about to expire', async () => {
    store.setItem('slate:cloud:x', JSON.stringify({ accessToken: 'old', expiresAt: NOW + 10_000, refreshToken: 'r' }));
    const refresh = vi.fn(async () => ({ accessToken: 'new', expiresAt: NOW + 3_600_000 }));
    const f = mockFetch(json({}));
    await authedFetch(session, refresh, f.fn, 'https://api.example/a');
    expect(f.call(0).headers.get('Authorization')).toBe('Bearer new');
  });

  it('signs out and throws CloudAuthError when the token cannot be refreshed', async () => {
    signedIn(store, 'x');
    const f = mockFetch(json({}, 401));
    await expect(authedFetch(session, null, f.fn, 'https://api.example/a')).rejects.toBeInstanceOf(CloudAuthError);
    expect(session.get()).toBeNull();
  });

  it('turns API errors into CloudError without leaking the token', async () => {
    signedIn(store, 'x');
    const f = mockFetch(json({ error: { message: 'Quota exceeded' } }, 403));
    const err = await authedFetch(session, null, f.fn, 'https://api.example/a').catch((e) => e);
    expect(err).toBeInstanceOf(CloudError);
    expect(err.status).toBe(403);
    expect(err.message).toContain('Quota exceeded');
    expect(err.message).not.toContain('tok-1');
  });
});

describe('Google Drive', () => {
  let store: ReturnType<typeof memoryStore>;
  beforeEach(() => (store = memoryStore()));

  it('is unconfigured without a client ID', () => {
    expect(new GoogleDriveProvider({ store }).configured).toBe(false);
    expect(new GoogleDriveProvider({ store, clientId: 'abc' }).configured).toBe(true);
  });

  it('signs in with the drive.file scope and remembers the account', async () => {
    const requestToken = vi.fn(async () => ({ access_token: 'g-tok', expires_in: 3599 }));
    const f = mockFetch(json({ user: { emailAddress: 'me@example.com' } }));
    const p = new GoogleDriveProvider({ store, clientId: 'cid', fetch: f.fn, now, requestToken });
    await p.signIn();
    expect(requestToken).toHaveBeenCalledWith('cid', 'https://www.googleapis.com/auth/drive.file');
    expect(p.isSignedIn()).toBe(true);
    expect(p.account()).toBe('me@example.com');
    expect(f.call(0).headers.get('Authorization')).toBe('Bearer g-tok');
  });

  it('lists only .xdraw files across pages, newest first', async () => {
    signedIn(store, 'gdrive');
    const f = mockFetch(
      json({ files: [{ id: '1', name: 'a.xdraw', modifiedTime: '2026-01-01T00:00:00Z', size: '10' }, { id: '2', name: 'notes.txt' }], nextPageToken: 'p2' }),
      json({ files: [{ id: '3', name: 'b.XDRAW', modifiedTime: '2026-02-01T00:00:00Z' }] }),
    );
    const files = await new GoogleDriveProvider({ store, clientId: 'c', fetch: f.fn, now }).list();
    expect(files.map((x) => x.id)).toEqual(['3', '1']);
    expect(files[1].size).toBe(10);
    expect(new URL(f.call(1).url).searchParams.get('pageToken')).toBe('p2');
    expect(new URL(f.call(0).url).searchParams.get('q')).toBe('trashed = false');
  });

  it('creates a new file with a multipart upload', async () => {
    signedIn(store, 'gdrive');
    const f = mockFetch(json({ id: 'new', name: 'Board.xdraw' }));
    const file = await new GoogleDriveProvider({ store, clientId: 'c', fetch: f.fn, now }).save('Board.xdraw', '{"type":"slate"}');
    const { url, init, headers, body } = f.call(0);
    expect(file).toMatchObject({ id: 'new', name: 'Board.xdraw' });
    expect(init.method).toBe('POST');
    expect(url).toMatch(/^https:\/\/www\.googleapis\.com\/upload\/drive\/v3\/files\?uploadType=multipart/);
    const boundary = headers.get('Content-Type')!.match(/boundary=(.+)$/)![1];
    expect(body).toContain(`--${boundary}`);
    expect(body).toContain('{"name":"Board.xdraw","mimeType":"application/json"}');
    expect(body).toContain('{"type":"slate"}');
  });

  it('updates the linked file in place', async () => {
    signedIn(store, 'gdrive');
    const f = mockFetch(json({ id: 'f1', name: 'Board.xdraw' }));
    await new GoogleDriveProvider({ store, clientId: 'c', fetch: f.fn, now }).save('Renamed.xdraw', '{}', 'f1');
    expect(f.call(0).init.method).toBe('PATCH');
    expect(f.call(0).url).toContain('/upload/drive/v3/files/f1?uploadType=multipart');
    expect(f.call(0).body).not.toContain('Renamed');
  });

  it('downloads file contents', async () => {
    signedIn(store, 'gdrive');
    const f = mockFetch(new Response('{"x":1}'));
    expect(await new GoogleDriveProvider({ store, clientId: 'c', fetch: f.fn, now }).load('f/1')).toBe('{"x":1}');
    expect(f.call(0).url).toBe('https://www.googleapis.com/drive/v3/files/f%2F1?alt=media');
  });

  it('asks to sign in again on 401 (no refresh tokens in the browser)', async () => {
    signedIn(store, 'gdrive');
    const p = new GoogleDriveProvider({ store, clientId: 'c', fetch: mockFetch(json({}, 401)).fn, now });
    await expect(p.list()).rejects.toBeInstanceOf(CloudAuthError);
    expect(p.isSignedIn()).toBe(false);
  });

  it('revokes with the token in the body, not the URL', async () => {
    signedIn(store, 'gdrive');
    const f = mockFetch(new Response(''));
    const p = new GoogleDriveProvider({ store, clientId: 'c', fetch: f.fn, now });
    await p.signOut();
    expect(p.isSignedIn()).toBe(false);
    expect(f.call(0).url).toBe('https://oauth2.googleapis.com/revoke');
    expect(String(f.call(0).body)).toBe('token=tok-1');
  });
});

describe('OneDrive', () => {
  let store: ReturnType<typeof memoryStore>;
  beforeEach(() => (store = memoryStore()));

  it('signs in with auth code + PKCE and redeems the code', async () => {
    let authUrl = '';
    const authorize = vi.fn(async (url: string, state: string) => {
      authUrl = url;
      expect(new URL(url).searchParams.get('state')).toBe(state);
      return 'the-code';
    });
    const f = mockFetch(json({ access_token: 'ms-tok', expires_in: 3600, refresh_token: 'ms-r' }), json({ displayName: 'Me', mail: 'me@contoso.com' }));
    const p = new OneDriveProvider({ store, clientId: 'ms-cid', fetch: f.fn, now, authorize, redirectUri: 'http://localhost:5173/oauth-callback.html' });
    await p.signIn();

    const q = new URL(authUrl).searchParams;
    expect(authUrl).toMatch(/^https:\/\/login\.microsoftonline\.com\/common\/oauth2\/v2\.0\/authorize\?/);
    expect(q.get('client_id')).toBe('ms-cid');
    expect(q.get('code_challenge_method')).toBe('S256');
    expect(q.get('scope')).toBe('Files.ReadWrite.AppFolder User.Read offline_access');
    expect(q.get('redirect_uri')).toBe('http://localhost:5173/oauth-callback.html');

    const form = new URLSearchParams(String(f.call(0).body));
    expect(f.call(0).url).toBe('https://login.microsoftonline.com/common/oauth2/v2.0/token');
    expect(form.get('grant_type')).toBe('authorization_code');
    expect(form.get('code')).toBe('the-code');
    expect(await codeChallenge(form.get('code_verifier')!)).toBe(q.get('code_challenge'));
    expect(form.has('client_secret')).toBe(false);

    expect(p.account()).toBe('me@contoso.com');
    expect(JSON.parse(store.data.get('slate:cloud:onedrive')!)).toMatchObject({ accessToken: 'ms-tok', refreshToken: 'ms-r', expiresAt: NOW + 3_600_000 });
  });

  it('refreshes with the refresh token on 401', async () => {
    signedIn(store, 'onedrive', { refreshToken: 'ms-r' });
    const f = mockFetch(json({}, 401), json({ access_token: 'ms-2', expires_in: 3600 }), json({ value: [] }));
    await new OneDriveProvider({ store, clientId: 'c', fetch: f.fn, now }).list();
    const form = new URLSearchParams(String(f.call(1).body));
    expect(form.get('grant_type')).toBe('refresh_token');
    expect(form.get('refresh_token')).toBe('ms-r');
    expect(f.call(2).headers.get('Authorization')).toBe('Bearer ms-2');
    // the old refresh token is kept when the provider doesn't rotate it
    expect(JSON.parse(store.data.get('slate:cloud:onedrive')!).refreshToken).toBe('ms-r');
  });

  it('lists .xdraw files in the app folder, following nextLink', async () => {
    signedIn(store, 'onedrive');
    const f = mockFetch(
      json({ value: [{ id: 'a', name: 'one.xdraw', file: {}, lastModifiedDateTime: '2026-01-01T00:00:00Z' }, { id: 'd', name: 'sub', folder: {} }], '@odata.nextLink': 'https://graph.microsoft.com/v1.0/next' }),
      json({ value: [{ id: 'b', name: 'two.xdraw', file: {}, lastModifiedDateTime: '2026-03-01T00:00:00Z' }] }),
    );
    const files = await new OneDriveProvider({ store, clientId: 'c', fetch: f.fn, now }).list();
    expect(files.map((x) => x.id)).toEqual(['b', 'a']);
    expect(f.call(0).url).toContain('/me/drive/special/approot/children');
    expect(f.call(1).url).toBe('https://graph.microsoft.com/v1.0/next');
  });

  it('creates new files in the app folder and overwrites linked ones', async () => {
    signedIn(store, 'onedrive');
    const f = mockFetch(json({ id: 'n', name: 'My board 1.xdraw' }), json({ id: 'n', name: 'My board 1.xdraw' }));
    const p = new OneDriveProvider({ store, clientId: 'c', fetch: f.fn, now });
    await p.save('My board.xdraw', '{}');
    expect(f.call(0).init.method).toBe('PUT');
    expect(f.call(0).url).toBe('https://graph.microsoft.com/v1.0/me/drive/special/approot:/My%20board.xdraw:/content?@microsoft.graph.conflictBehavior=rename');
    await p.save('ignored.xdraw', '{}', 'n');
    expect(f.call(1).url).toBe('https://graph.microsoft.com/v1.0/me/drive/items/n/content');
  });
});

describe('Dropbox', () => {
  let store: ReturnType<typeof memoryStore>;
  beforeEach(() => (store = memoryStore()));

  it('asks for offline access and redeems the code without a secret', async () => {
    let authUrl = '';
    const f = mockFetch(json({ access_token: 'db-tok', expires_in: 14400, refresh_token: 'db-r' }), json({ email: 'me@dropbox.example' }));
    const p = new DropboxProvider({ store, clientId: 'key', fetch: f.fn, now, authorize: async (u) => ((authUrl = u), 'c0de'), redirectUri: 'https://draw.example/oauth-callback.html' });
    await p.signIn();
    expect(new URL(authUrl).origin).toBe('https://www.dropbox.com');
    expect(new URL(authUrl).searchParams.get('token_access_type')).toBe('offline');
    const form = new URLSearchParams(String(f.call(0).body));
    expect(f.call(0).url).toBe('https://api.dropboxapi.com/oauth2/token');
    expect(form.get('client_id')).toBe('key');
    expect(form.has('client_secret')).toBe(false);
    expect(p.account()).toBe('me@dropbox.example');
  });

  it('lists app-folder files with pagination', async () => {
    signedIn(store, 'dropbox');
    const f = mockFetch(
      json({ entries: [{ '.tag': 'file', id: 'id:1', name: 'a.xdraw', server_modified: '2026-01-01T00:00:00Z' }, { '.tag': 'folder', id: 'id:f', name: 'x.xdraw' }], cursor: 'c1', has_more: true }),
      json({ entries: [{ '.tag': 'file', id: 'id:2', name: 'b.png' }], cursor: 'c2', has_more: false }),
    );
    const files = await new DropboxProvider({ store, clientId: 'k', fetch: f.fn, now }).list();
    expect(files.map((x) => x.id)).toEqual(['id:1']);
    expect(JSON.parse(String(f.call(0).body))).toMatchObject({ path: '' });
    expect(JSON.parse(String(f.call(1).body))).toEqual({ cursor: 'c1' });
  });

  it('uploads new files with autorename and overwrites linked ones', async () => {
    signedIn(store, 'dropbox');
    const f = mockFetch(json({ id: 'id:9', name: 'Café.xdraw' }), json({ id: 'id:9', name: 'Café.xdraw' }));
    const p = new DropboxProvider({ store, clientId: 'k', fetch: f.fn, now });
    const file = await p.save('Café.xdraw', '{}');
    expect(file.id).toBe('id:9');
    expect(f.call(0).url).toBe('https://content.dropboxapi.com/2/files/upload');
    const arg = f.call(0).headers.get('Dropbox-API-Arg')!;
    expect(arg).toMatch(/^[\x20-\x7e]+$/);
    expect(JSON.parse(arg)).toEqual({ path: '/Café.xdraw', mode: 'add', autorename: true, mute: true });
    await p.save('x', '{}', 'id:9');
    expect(JSON.parse(f.call(1).headers.get('Dropbox-API-Arg')!)).toMatchObject({ path: 'id:9', mode: 'overwrite' });
  });

  it('downloads by id', async () => {
    signedIn(store, 'dropbox');
    const f = mockFetch(new Response('{"a":1}'));
    expect(await new DropboxProvider({ store, clientId: 'k', fetch: f.fn, now }).load('id:1')).toBe('{"a":1}');
    expect(JSON.parse(f.call(0).headers.get('Dropbox-API-Arg')!)).toEqual({ path: 'id:1' });
  });

  it('escapes non-ASCII in API args', () => {
    expect(dropboxArg({ path: '/é' })).toBe('{"path":"/\\u00e9"}');
  });

  it('revokes on sign-out', async () => {
    signedIn(store, 'dropbox');
    const f = mockFetch(json(null));
    const p = new DropboxProvider({ store, clientId: 'k', fetch: f.fn, now });
    await p.signOut();
    expect(f.call(0).url).toBe('https://api.dropboxapi.com/2/auth/token/revoke');
    expect(p.isSignedIn()).toBe(false);
  });
});
