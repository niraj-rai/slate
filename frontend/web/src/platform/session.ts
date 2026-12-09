/**
 * Signing in to a Canvas deployment (docs/platform-plan.md §3, §5).
 *
 * The refresh token never reaches this page: the API keeps it in an HttpOnly cookie on
 * `/v1/canvas/session`. This module holds only the short-lived access token, in memory, and asks
 * `/refresh` for a new one when a page opens or the token is about to run out. Every page and tab
 * does the same, so nothing here is stored in localStorage.
 */
import { create } from 'zustand';
import { apiBase } from './clientConfig';
import { forgetAccount, organisationHeader, rememberAccount } from './accounts';

export interface SignedInUser {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  roles: string[];
  mfaEnabled: boolean;
  /** The account's organisation (its address and name); null in the personal account or without organisations. */
  organisation?: { slug: string; name: string } | null;
  /**
   * What this person may do (resolved on the server from their roles, `/platform/auth/me`).
   * Undefined until it has answered; the server checks every request either way.
   */
  permissions?: string[];
}

export interface MfaChallenge {
  kind: 'mfa';
  challengeToken: string;
  type: string;
  maskedDestination: string | null;
  expiresAt: string;
}

/** Why something was refused, in terms a screen can act on. */
export type Refusal =
  | 'invalid-credentials'
  | 'email-not-verified'
  | 'locked'
  | 'inactive'
  | 'sso-required'
  | 'invalid-code'
  | 'invalid-token'
  | 'weak-password'
  | 'rate-limited'
  | 'offline'
  | 'unknown';

export class SessionError extends Error {
  readonly refusal: Refusal;
  constructor(refusal: Refusal, message: string) {
    super(message);
    this.refusal = refusal;
  }
}

interface SessionState {
  /** `unknown` until the first refresh has answered. */
  status: 'unknown' | 'signed-out' | 'signed-in';
  user: SignedInUser | null;
}

export const useSession = create<SessionState>(() => ({ status: 'unknown', user: null }));

let accessToken: string | null = null;
let expiresAt = 0;
let refreshing: Promise<boolean> | null = null;

const HEADER = { 'X-Canvas-Session': '1' };

/** The API's address for a path; throws when this build has no API (the Local edition). */
function url(path: string): string {
  const base = apiBase();
  if (base === null) throw new SessionError('offline', 'This edition has no server to sign in to.');
  return `${base}${path}`;
}

async function call(path: string, init: RequestInit = {}): Promise<Response> {
  try {
    return await fetch(url(path), {
      credentials: 'include', // the session cookie, on the API's own routes only
      ...init,
      // which account: the organisation, until a session's token says it
      headers: { 'Content-Type': 'application/json', Accept: 'application/json', ...HEADER, ...organisationHeader(), ...(init.headers ?? {}) },
    });
  } catch (e) {
    if (e instanceof SessionError) throw e;
    throw new SessionError('offline', 'Could not reach the server.');
  }
}

/** Turns a refused request into a SessionError the screens can route on. */
export async function refusalOf(res: Response): Promise<SessionError> {
  let body: { type?: string; title?: string; detail?: string; errors?: Record<string, string[]> } = {};
  try {
    body = await res.json();
  } catch {
    /* not JSON */
  }
  const message = body.detail ?? body.title ?? res.statusText;
  if (res.status === 429) return new SessionError('rate-limited', message);
  if (res.status === 423) return new SessionError('locked', message);
  if (body.type === 'email-not-verified') return new SessionError('email-not-verified', message);
  if (body.type === 'sso-required') return new SessionError('sso-required', message);
  if (res.status === 403) return new SessionError('inactive', message);
  if (res.status === 401) return new SessionError('invalid-credentials', message);
  if (res.status === 400 && (body.title === 'Password rejected' || (body.errors && Object.keys(body.errors).some((k) => /password/i.test(k))))) return new SessionError('weak-password', message);
  return new SessionError('unknown', message);
}

function accept(answer: { accessToken: string; expiresAt: string; user: SignedInUser }) {
  accessToken = answer.accessToken;
  expiresAt = Date.parse(answer.expiresAt);
  // keep what we knew about the same person's permissions across a token refresh
  const known = useSession.getState().user;
  useSession.setState({ status: 'signed-in', user: { ...answer.user, permissions: known?.id === answer.user.id ? known.permissions : undefined } });
  void loadPermissions();
}

/** Asks the server what the signed-in person may do (their roles may have changed since the token). */
async function loadPermissions() {
  try {
    const res = await fetch(url('/platform/auth/me'), { headers: { Authorization: `Bearer ${accessToken}` } });
    if (!res.ok) return;
    const me: { id: string; email: string; roles: string[]; permissions: string[]; tenantSlug?: string | null; tenantName?: string | null } = await res.json();
    const user = useSession.getState().user;
    const organisation = me.tenantSlug && me.tenantSlug !== 'personal' ? { slug: me.tenantSlug, name: me.tenantName ?? me.tenantSlug } : null;
    if (user?.id === me.id) useSession.setState({ user: { ...user, roles: me.roles, permissions: me.permissions, organisation } });
    // for the account switcher
    rememberAccount({ organisation: organisation?.slug ?? null, name: organisation?.name ?? '', email: me.email });
  } catch {
    /* offline: the server still checks each request */
  }
}

function forget() {
  accessToken = null;
  expiresAt = 0;
  useSession.setState({ status: 'signed-out', user: null });
}

/** Signs in. Resolves to an MFA challenge when a second factor is needed. */
export async function signIn(email: string, password: string): Promise<MfaChallenge | null> {
  const res = await call('/v1/canvas/session', { method: 'POST', body: JSON.stringify({ email, password }) });
  if (!res.ok) throw await refusalOf(res);
  const answer = await res.json();
  if (answer.kind === 'mfa') return answer as MfaChallenge;
  accept(answer);
  return null;
}

/* ---- single sign-on (an organisation's identity provider) ---- */

export type FederationProtocol = 'Oidc' | 'Saml2' | 'Ldap';
export interface FederationOption {
  id: string;
  displayName: string;
  protocol: FederationProtocol;
}
export interface SignInOptions {
  /** False when the organisation requires single sign-on (its administrators keep a password). */
  passwordSignIn: boolean;
  federations: FederationOption[];
  /** The deployment's social sign-in on the personal tier, as configured: only these get a button. */
  providers: SocialProvider[];
}

export type SocialProvider = 'google' | 'apple' | 'microsoft';
const SOCIAL: readonly SocialProvider[] = ['google', 'apple', 'microsoft'];
/** Each provider's own name, as it's written in every language. */
export const SOCIAL_NAMES: Record<SocialProvider, string> = { google: 'Google', apple: 'Apple', microsoft: 'Microsoft' };

/** How the account being signed in to signs in. Never throws: unknown is "a password, nothing else". */
export async function signInOptions(): Promise<SignInOptions> {
  try {
    const res = await call('/v1/canvas/session/options');
    if (res.ok) {
      const o = (await res.json()) as Partial<SignInOptions>;
      // only providers this page knows how to draw, once each, in the server's order
      const providers = Array.isArray(o.providers) ? [...new Set(o.providers.filter((p): p is SocialProvider => SOCIAL.includes(p)))] : [];
      return { passwordSignIn: o.passwordSignIn !== false, federations: Array.isArray(o.federations) ? o.federations : [], providers };
    }
  } catch {
    /* offline, or no server */
  }
  return { passwordSignIn: true, federations: [], providers: [] };
}

/** Where "Continue with Google" (Apple, Microsoft) goes: a full navigation to the API, then the provider. */
export const socialSignInUrl = (provider: SocialProvider, returnTo: string) => url(`/v1/canvas/session/social/${provider}/start?returnUrl=${encodeURIComponent(returnTo)}`);

/**
 * Where to send the browser to sign in through a connection: the API starts it with the identity
 * provider, which comes back to `/account/sso/complete` with a one-time code (never a token).
 */
export const singleSignOnUrl = (federationId: string, returnTo: string) => url(`/platform/auth/sso/${encodeURIComponent(federationId)}/start?returnUrl=${encodeURIComponent(returnTo)}`);

/** Finishes a single sign-on with the code from the redirect. Resolves to an MFA challenge when one is needed. */
export async function completeSingleSignOn(code: string): Promise<MfaChallenge | null> {
  return sessionFrom(await call('/v1/canvas/session/sso', { method: 'POST', body: JSON.stringify({ code }) }));
}

/** Signs in with the organisation's directory (LDAP / Active Directory). */
export async function signInWithDirectory(federationId: string, username: string, password: string): Promise<MfaChallenge | null> {
  return sessionFrom(await call('/v1/canvas/session/directory', { method: 'POST', body: JSON.stringify({ federationId, username, password }) }));
}

async function sessionFrom(res: Response): Promise<MfaChallenge | null> {
  if (!res.ok) throw await refusalOf(res);
  const answer = await res.json();
  if (answer.kind === 'mfa') return answer as MfaChallenge;
  accept(answer);
  return null;
}

export async function completeMfa(challengeToken: string, code: string): Promise<void> {
  const res = await call('/v1/canvas/session/mfa', { method: 'POST', body: JSON.stringify({ challengeToken, code }) });
  if (!res.ok) {
    const e = await refusalOf(res);
    throw e.refusal === 'invalid-credentials' ? new SessionError('invalid-code', e.message) : e;
  }
  accept(await res.json());
}

/**
 * A fresh access token from the session cookie. Resolves false when there is no session (or no
 * server). Concurrent callers share one request: the cookie is rotated on every refresh, so two
 * at once would race each other.
 */
export function refresh(): Promise<boolean> {
  refreshing ??= (async () => {
    try {
      if (apiBase() === null) {
        forget();
        return false;
      }
      const res = await call('/v1/canvas/session/refresh', { method: 'POST' });
      if (!res.ok) {
        forget();
        return false;
      }
      accept(await res.json());
      return true;
    } catch {
      // offline: keep whatever we knew, so a signed-in person isn't shown as signed out
      if (useSession.getState().status === 'unknown') useSession.setState({ status: 'signed-out' });
      return false;
    } finally {
      refreshing = null;
    }
  })();
  return refreshing;
}

export async function signOut(): Promise<void> {
  const organisation = useSession.getState().user?.organisation?.slug ?? null;
  try {
    await call('/v1/canvas/session', { method: 'DELETE' });
  } finally {
    forget();
    forgetAccount(organisation);
  }
}

/**
 * The signed-in person's access token, refreshed first when it's about to expire (or when `force`
 * says the server refused it); null when nobody is signed in. For the Copilot frame, which asks the
 * board for it rather than refreshing on its own: the cookie is rotated on every refresh, and two
 * pages refreshing at once would spend it twice.
 */
export async function currentToken(force = false): Promise<string | null> {
  if (force || !accessToken || Date.now() > expiresAt - 60_000) await refresh();
  return accessToken;
}

/** A request to the API as the signed-in person, refreshing the access token first when needed. */
export async function authFetch(path: string, init: RequestInit = {}): Promise<Response> {
  if (!accessToken || Date.now() > expiresAt - 60_000) await refresh();
  const send = () => fetch(url(path), { ...init, headers: { ...(init.headers ?? {}), ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}) } });
  let res = await send();
  if (res.status === 401 && (await refresh())) res = await send();
  return res;
}

/* ---- accounts: the platform's endpoints, which need no session ---- */

async function post(path: string, body: unknown): Promise<Response> {
  const res = await call(path, { method: 'POST', body: JSON.stringify(body) });
  if (!res.ok) throw await refusalOf(res);
  return res;
}

export const register = (r: { email: string; password: string; firstName: string; lastName: string }) => post('/platform/auth/register', r).then(() => undefined);

export async function verifyEmail(email: string, code: string): Promise<void> {
  const res = await call('/platform/auth/verify', { method: 'POST', body: JSON.stringify({ email, code }) });
  if (res.ok) return;
  const e = await refusalOf(res);
  throw e.refusal === 'unknown' || e.refusal === 'invalid-credentials' ? new SessionError('invalid-code', e.message) : e;
}

export const resendCode = (email: string) => post('/platform/auth/verify/resend', { email }).then(() => undefined);
export const forgotPassword = (email: string) => post('/platform/auth/forgot-password', { email }).then(() => undefined);

export async function resetPassword(token: string, newPassword: string): Promise<void> {
  const res = await call('/platform/auth/reset-password', { method: 'POST', body: JSON.stringify({ token, newPassword }) });
  if (res.ok) return;
  const e = await refusalOf(res);
  throw e.refusal === 'weak-password' ? e : new SessionError('invalid-token', e.message);
}

/** Where to go after signing in: a same-site path from `?return=`, else the editor. */
export function returnPath(search: string = location.search): string {
  const r = new URLSearchParams(search).get('return');
  return r && r.startsWith('/') && !r.startsWith('//') && !r.startsWith('/account') ? r : '/';
}
