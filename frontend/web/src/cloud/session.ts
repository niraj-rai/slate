import { CloudAuthError, CloudError } from './types';
import { t } from '../i18n';

/** Tokens for one provider. Kept in sessionStorage so they vanish when the tab closes. */
export interface TokenSet {
  accessToken: string;
  /** ms since epoch */
  expiresAt: number;
  refreshToken?: string;
  account?: string;
}

/** Minimal Storage subset, so tests can pass a Map-backed fake. */
export type KeyValueStore = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

export type FetchFn = typeof fetch;

const KEY = (provider: string) => `slate:cloud:${provider}`;
/** Refresh a little before the provider's expiry so a request never races it. */
const SKEW_MS = 60_000;

type Listener = () => void;
const listeners = new Set<Listener>();
/** Notifies the UI when any provider signs in or out. */
export function onCloudChange(fn: Listener): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
export function emitCloudChange() {
  listeners.forEach((fn) => fn());
}

export class TokenSession {
  private readonly provider: string;
  private readonly store: KeyValueStore | null;
  private readonly now: () => number;
  constructor(provider: string, store: KeyValueStore | null, now: () => number = Date.now) {
    this.provider = provider;
    this.store = store;
    this.now = now;
  }

  get(): TokenSet | null {
    try {
      const raw = this.store?.getItem(KEY(this.provider));
      return raw ? (JSON.parse(raw) as TokenSet) : null;
    } catch {
      return null;
    }
  }

  set(tokens: TokenSet | null) {
    if (tokens) this.store?.setItem(KEY(this.provider), JSON.stringify(tokens));
    else this.store?.removeItem(KEY(this.provider));
    emitCloudChange();
  }

  /** True when the access token is missing or about to expire. */
  expired(t: TokenSet | null = this.get()): boolean {
    return !t || t.expiresAt - SKEW_MS <= this.now();
  }

  expiresAtFrom(expiresInSeconds: number | undefined, fallbackSeconds = 3600) {
    return this.now() + (expiresInSeconds ?? fallbackSeconds) * 1000;
  }
}

/** Default token store: sessionStorage when the browser has one. */
export function browserSessionStore(): KeyValueStore | null {
  try {
    return typeof sessionStorage !== 'undefined' ? sessionStorage : null;
  } catch {
    return null;
  }
}

/**
 * Runs an authorised request. Refreshes the token first if it is about to expire, and once more
 * after a 401. When no refresh is possible the session is cleared and CloudAuthError is thrown.
 */
export async function authedFetch(
  session: TokenSession,
  refresh: ((t: TokenSet) => Promise<TokenSet | null>) | null,
  fetchFn: FetchFn,
  url: string,
  init: RequestInit = {},
): Promise<Response> {
  let tokens = session.get();
  if (!tokens) throw new CloudAuthError(t('cloud.notSignedIn'));
  const tryRefresh = async (t: TokenSet) => {
    const next = refresh && t.refreshToken ? await refresh(t).catch(() => null) : null;
    if (!next) {
      session.set(null);
      throw new CloudAuthError();
    }
    session.set(next);
    return next;
  };
  if (session.expired(tokens)) tokens = await tryRefresh(tokens);

  const send = (t: TokenSet) => {
    const headers = new Headers(init.headers);
    headers.set('Authorization', `Bearer ${t.accessToken}`);
    return fetchFn(url, { ...init, headers });
  };
  let res = await send(tokens);
  if (res.status === 401) res = await send(await tryRefresh(tokens));
  if (!res.ok) throw new CloudError(await describeError(res), res.status);
  return res;
}

/** Turns an error response into a short message without echoing request details. */
export async function describeError(res: Response): Promise<string> {
  let detail = '';
  try {
    const body = await res.clone().json();
    detail = body?.error?.message ?? body?.error_summary ?? body?.error_description ?? (typeof body?.error === 'string' ? body.error : '');
  } catch {
    /* not JSON */
  }
  if (res.status === 403) return detail ? t('cloud.permissionDeniedDetail', { detail }) : t('cloud.permissionDenied');
  if (res.status === 404) return t('cloud.fileNotFound');
  if (res.status === 429) return t('cloud.rateLimited');
  if (res.status === 507) return t('cloud.storageFull');
  return detail ? t('cloud.errorWithStatus', { detail, status: res.status }) : t('cloud.requestFailedStatus', { status: res.status });
}

/** POSTs a form to a token endpoint and returns a TokenSet. Never logs the body. */
export async function requestToken(
  fetchFn: FetchFn,
  url: string,
  form: Record<string, string>,
  session: TokenSession,
  previous?: TokenSet,
): Promise<TokenSet> {
  const res = await fetchFn(url, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(form) });
  if (!res.ok) throw new CloudError(t('cloud.signInFailedDetail', { detail: await describeError(res) }), res.status);
  const body = (await res.json()) as { access_token: string; expires_in?: number; refresh_token?: string };
  return {
    accessToken: body.access_token,
    expiresAt: session.expiresAtFrom(body.expires_in),
    refreshToken: body.refresh_token ?? previous?.refreshToken,
    account: previous?.account,
  };
}
