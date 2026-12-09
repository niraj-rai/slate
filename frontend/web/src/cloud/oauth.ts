import { CloudError } from './types';
import { t } from '../i18n';

/** Base64url without padding (RFC 7636). */
export function base64Url(bytes: Uint8Array): string {
  let bin = '';
  bytes.forEach((b) => (bin += String.fromCharCode(b)));
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function randomString(bytes = 32): string {
  return base64Url(crypto.getRandomValues(new Uint8Array(bytes)));
}

/** S256 code challenge for a PKCE verifier. */
export async function codeChallenge(verifier: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
  return base64Url(new Uint8Array(digest));
}

export async function createPkce() {
  const verifier = randomString(48);
  return { verifier, challenge: await codeChallenge(verifier) };
}

/** Where providers send the user back after sign-in. Must be registered with each provider. */
export function redirectUri(): string {
  return new URL(`${import.meta.env.BASE_URL ?? '/'}oauth-callback.html`, location.origin).href;
}

export interface CallbackResult {
  code?: string;
  state?: string;
  error?: string;
  error_description?: string;
}

const MESSAGE_TYPE = 'slate-oauth';
export const CALLBACK_CHANNEL = 'slate-oauth';
/** Names used before the rename to Slate: a callback page cached by an older version still sends these. */
const LEGACY_MESSAGE_TYPE = 'slate-oauth';
const LEGACY_CHANNEL = 'slate-oauth';
const TIMEOUT_MS = 5 * 60_000;

/**
 * Opens the provider's consent page in a popup and resolves with the authorization code that
 * public/oauth-callback.html posts back. The callback arrives over BroadcastChannel (works even when
 * the provider's pages cut the popup's link to its opener) and postMessage, same origin only.
 */
export type Authorize = (authUrl: string, state: string) => Promise<string>;

export const popupAuthorize: Authorize = (authUrl, state) =>
  new Promise<string>((resolve, reject) => {
    const w = 520;
    const h = 680;
    const left = Math.max(0, window.screenX + (window.outerWidth - w) / 2);
    const top = Math.max(0, window.screenY + (window.outerHeight - h) / 2);
    const popup = window.open(authUrl, 'slate-signin', `popup,width=${w},height=${h},left=${left},top=${top}`);
    if (!popup) return reject(new CloudError(t('cloud.popupBlocked')));

    const channels = typeof BroadcastChannel !== 'undefined' ? [new BroadcastChannel(CALLBACK_CHANNEL), new BroadcastChannel(LEGACY_CHANNEL)] : [];
    const done = (fn: () => void) => {
      clearTimeout(timer);
      window.removeEventListener('message', onMessage);
      for (const c of channels) c.close();
      fn();
    };
    const handle = (data: unknown) => {
      const d = data as CallbackResult & { type?: string };
      if ((d?.type !== MESSAGE_TYPE && d?.type !== LEGACY_MESSAGE_TYPE) || d.state !== state) return;
      if (d.error) done(() => reject(new CloudError(d.error === 'access_denied' ? t('cloud.signInCancelled') : t('cloud.signInFailedDetail', { detail: d.error_description || d.error || '' }))));
      else if (d.code) done(() => resolve(d.code!));
    };
    const onMessage = (e: MessageEvent) => e.origin === location.origin && handle(e.data);
    window.addEventListener('message', onMessage);
    for (const c of channels) c.onmessage = (e) => handle(e.data);
    // popup.closed is unreliable once the provider's page isolates itself, so time out instead
    const timer = window.setTimeout(() => done(() => reject(new CloudError(t('cloud.signInTimedOut')))), TIMEOUT_MS);
  });
