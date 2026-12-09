import { describe, expect, it, vi } from 'vitest';
import { allowsLocation, apiBase, fetchClientConfig, LOCAL_CONFIG, parseClientConfig } from './clientConfig';

const answer = {
  edition: 'Cloud',
  anonymous: { enabled: false },
  signIn: { enabled: false },
  storage: { locations: ['browser', 'dropbox', 'ftp', 'dropbox'] },
  liveSessions: { relayUrl: 'wss://relay.example' },
  copilot: { enabled: false },
};

const json = (body: unknown, status = 200) => vi.fn(async () => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } }));

describe('apiBase', () => {
  it('is null without a URL, the same origin for "/", and drops trailing slashes', () => {
    expect(apiBase(undefined)).toBeNull();
    expect(apiBase('  ')).toBeNull();
    expect(apiBase('/')).toBe('');
    expect(apiBase('https://api.example/')).toBe('https://api.example');
  });
});

describe('parseClientConfig', () => {
  it('reads the server answer and drops unknown or repeated locations', () => {
    expect(parseClientConfig(answer)).toEqual({
      edition: 'cloud',
      offline: false,
      anonymous: { enabled: false },
      signIn: { enabled: false },
      storage: { locations: ['browser', 'dropbox'] },
      liveSessions: { relayUrl: 'wss://relay.example' },
      copilot: { enabled: false, connections: false },
      organisations: { enabled: false, signUp: false, inviteCodeRequired: false, needsApproval: false },
    });
  });

  it('reads whether an AI provider set in the app may answer Copilot', () => {
    expect(parseClientConfig({ ...answer, copilot: { enabled: false, connections: true } })?.copilot).toEqual({ enabled: false, connections: true });
    // an older server says nothing about connections: none
    expect(parseClientConfig({ ...answer, copilot: { enabled: true } })?.copilot).toEqual({ enabled: true, connections: false });
  });

  it('reads whether organisations are on, and how people register one', () => {
    const c = parseClientConfig({ ...answer, organisations: { enabled: true, signUp: true, inviteCodeRequired: true, needsApproval: false } });
    expect(c?.organisations).toEqual({ enabled: true, signUp: true, inviteCodeRequired: true, needsApproval: false });
    // nothing is offered for organisations that are off, whatever else the answer says
    expect(parseClientConfig({ ...answer, organisations: { enabled: false, signUp: true } })?.organisations.signUp).toBe(false);
  });

  it('accepts the self-hosted edition and ignores a relay that is not a WebSocket URL', () => {
    const c = parseClientConfig({ ...answer, edition: 'SelfHosted', liveSessions: { relayUrl: 'javascript:alert(1)' } });
    expect(c?.edition).toBe('selfHosted');
    expect(c?.liveSessions.relayUrl).toBeNull();
  });

  it('rejects answers without a known edition', () => {
    expect(parseClientConfig(null)).toBeNull();
    expect(parseClientConfig({ edition: 'Enterprise' })).toBeNull();
  });
});

describe('fetchClientConfig', () => {
  it('is the Local edition without contacting anything when there is no API', async () => {
    const f = json(answer);
    expect(await fetchClientConfig(null, f)).toBe(LOCAL_CONFIG);
    expect(f).not.toHaveBeenCalled();
  });

  it('asks the API for its configuration', async () => {
    const f = json(answer);
    const c = await fetchClientConfig('https://api.example', f);
    expect(f).toHaveBeenCalledWith('https://api.example/v1/canvas/client-configuration', expect.anything());
    expect(c.edition).toBe('cloud');
    expect(allowsLocation('gdrive', c)).toBe(false);
    expect(allowsLocation('dropbox', c)).toBe(true);
  });

  it('falls back to the Local edition when the API fails, errors or answers nonsense', async () => {
    expect(await fetchClientConfig('', json(answer, 503))).toBe(LOCAL_CONFIG);
    expect(await fetchClientConfig('', vi.fn(async () => Promise.reject(new TypeError('offline'))))).toBe(LOCAL_CONFIG);
    expect(await fetchClientConfig('', json({ hello: 'world' }))).toBe(LOCAL_CONFIG);
  });

  it('allows every drive in the Local edition', () => {
    for (const loc of ['browser', 'gdrive', 'onedrive', 'dropbox'] as const) expect(allowsLocation(loc, LOCAL_CONFIG)).toBe(true);
  });
});
