import { createPkce, popupAuthorize, randomString, redirectUri, type Authorize } from './oauth';
import { authedFetch, browserSessionStore, requestToken, TokenSession, type FetchFn, type KeyValueStore, type TokenSet } from './session';
import type { CloudFile, CloudProvider, CloudProviderId } from './types';

export interface ProviderDeps {
  clientId?: string;
  fetch?: FetchFn;
  store?: KeyValueStore | null;
  authorize?: Authorize;
  now?: () => number;
  redirectUri?: string;
}

/** Shared OAuth 2 authorization-code + PKCE flow for providers that allow it from a browser. */
export abstract class PkceProvider implements CloudProvider {
  abstract readonly id: CloudProviderId;
  abstract readonly label: string;
  abstract readonly location: string;
  abstract readonly envVar: string;
  protected abstract readonly authEndpoint: string;
  protected abstract readonly tokenEndpoint: string;
  /** Extra query parameters for the consent page (scopes, offline access…). */
  protected abstract authParams(): Record<string, string>;
  /** Extra form fields for token requests (Microsoft wants the scopes again). */
  protected tokenParams(): Record<string, string> {
    return {};
  }
  protected abstract fetchAccount(): Promise<string | null>;

  protected readonly clientId: string;
  protected readonly fetchFn: FetchFn;
  protected readonly session: TokenSession;
  private readonly authorizeFn: Authorize;
  private readonly redirect?: string;

  constructor(deps: ProviderDeps, sessionKey: string) {
    this.clientId = deps.clientId ?? '';
    this.fetchFn = deps.fetch ?? ((...a) => fetch(...a));
    this.session = new TokenSession(sessionKey, deps.store === undefined ? browserSessionStore() : deps.store, deps.now);
    this.authorizeFn = deps.authorize ?? popupAuthorize;
    this.redirect = deps.redirectUri;
  }

  get configured() {
    return !!this.clientId;
  }
  isSignedIn() {
    return !!this.session.get();
  }
  account() {
    return this.session.get()?.account ?? null;
  }

  protected get redirectUri() {
    return this.redirect ?? redirectUri();
  }

  async signIn() {
    const { verifier, challenge } = await createPkce();
    const state = randomString(16);
    const url = new URL(this.authEndpoint);
    const params = { client_id: this.clientId, response_type: 'code', redirect_uri: this.redirectUri, code_challenge: challenge, code_challenge_method: 'S256', state, ...this.authParams() };
    Object.entries(params).forEach(([k, v]) => url.searchParams.set(k, v));
    const code = await this.authorizeFn(url.href, state);
    const tokens = await requestToken(
      this.fetchFn,
      this.tokenEndpoint,
      { client_id: this.clientId, grant_type: 'authorization_code', code, redirect_uri: this.redirectUri, code_verifier: verifier, ...this.tokenParams() },
      this.session,
    );
    this.session.set(tokens);
    const account = await this.fetchAccount().catch(() => null);
    if (account) this.session.set({ ...this.session.get()!, account });
  }

  async signOut() {
    this.session.set(null);
  }

  protected refresh = (t: TokenSet) =>
    requestToken(this.fetchFn, this.tokenEndpoint, { client_id: this.clientId, grant_type: 'refresh_token', refresh_token: t.refreshToken!, ...this.tokenParams() }, this.session, t);

  protected api(url: string, init?: RequestInit) {
    return authedFetch(this.session, this.refresh, this.fetchFn, url, init);
  }

  abstract list(): Promise<CloudFile[]>;
  abstract load(fileId: string): Promise<string>;
  abstract save(name: string, content: string, existingId?: string): Promise<CloudFile>;
}

export const isXDraw = (name: string) => /\.xdraw$/i.test(name);
export const byNewest = (a: CloudFile, b: CloudFile) => (b.modifiedAt ?? 0) - (a.modifiedAt ?? 0);
export const parseTime = (s?: string) => (s ? Date.parse(s) || undefined : undefined);
