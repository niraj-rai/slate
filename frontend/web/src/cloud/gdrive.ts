import { randomString } from './oauth';
import { byNewest, isXDraw, parseTime, type ProviderDeps } from './pkceProvider';
import { authedFetch, browserSessionStore, TokenSession, type FetchFn } from './session';
import { CloudError, type CloudFile, type CloudProvider } from './types';
import { t } from '../i18n';

const DRIVE = 'https://www.googleapis.com/drive/v3';
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3';
/** Only files this app creates or the user opens with it; Google rates it non-sensitive. */
export const GDRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.file';
const FIELDS = 'id,name,size,modifiedTime';
const GIS_SRC = 'https://accounts.google.com/gsi/client';

interface DriveFile {
  id: string;
  name: string;
  size?: string;
  modifiedTime?: string;
}
const toFile = (f: DriveFile): CloudFile => ({ id: f.id, name: f.name, size: f.size ? Number(f.size) : undefined, modifiedAt: parseTime(f.modifiedTime) });

export interface GoogleToken {
  access_token: string;
  expires_in?: number;
}
/** Asks Google Identity Services for an access token (opens its popup). */
export type GoogleTokenRequest = (clientId: string, scope: string) => Promise<GoogleToken>;

interface GisWindow {
  google?: {
    accounts: {
      oauth2: {
        initTokenClient(cfg: {
          client_id: string;
          scope: string;
          callback: (r: GoogleToken & { error?: string; error_description?: string }) => void;
          error_callback?: (e: { type: string; message?: string }) => void;
        }): { requestAccessToken(o?: { prompt?: string }): void };
      };
    };
  };
}

let gisLoading: Promise<void> | null = null;
function loadGis(): Promise<void> {
  if ((window as GisWindow).google?.accounts?.oauth2) return Promise.resolve();
  gisLoading ??= new Promise<void>((resolve, reject) => {
    const s = document.createElement('script');
    s.src = GIS_SRC;
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => {
      gisLoading = null;
      reject(new CloudError(t('cloud.googleLoadFailed')));
    };
    document.head.appendChild(s);
  });
  return gisLoading;
}

/** Default token request: Google Identity Services token model (no redirect URI needed). */
export const gisTokenRequest: GoogleTokenRequest = async (clientId, scope) => {
  await loadGis();
  return new Promise((resolve, reject) => {
    const client = (window as GisWindow).google!.accounts.oauth2.initTokenClient({
      client_id: clientId,
      scope,
      callback: (r) => (r.error ? reject(new CloudError(r.error === 'access_denied' ? t('cloud.signInCancelled') : t('cloud.signInFailedDetail', { detail: r.error_description || r.error }))) : resolve(r)),
      error_callback: (e) => reject(new CloudError(e.type === 'popup_closed' ? t('cloud.signInCancelled') : e.type === 'popup_failed_to_open' ? t('cloud.popupBlocked') : t('cloud.signInFailed'))),
    });
    client.requestAccessToken({ prompt: '' });
  });
};

/**
 * Google Drive with the `drive.file` scope: the app can list and change only files it created or
 * that the user opened with it. Google's token model gives no refresh token, so after about an hour
 * the user signs in again (usually one click, no consent screen).
 */
export class GoogleDriveProvider implements CloudProvider {
  readonly id = 'gdrive' as const;
  readonly label = 'Google Drive';
  get location() {
    return t('cloud.gdriveLocation');
  }
  readonly envVar = 'VITE_GOOGLE_CLIENT_ID';
  private readonly clientId: string;
  private readonly fetchFn: FetchFn;
  private readonly session: TokenSession;
  private readonly requestToken: GoogleTokenRequest;

  constructor(deps: ProviderDeps & { requestToken?: GoogleTokenRequest } = {}) {
    this.clientId = deps.clientId ?? '';
    this.fetchFn = deps.fetch ?? ((...a) => fetch(...a));
    this.session = new TokenSession('gdrive', deps.store === undefined ? browserSessionStore() : deps.store, deps.now);
    this.requestToken = deps.requestToken ?? gisTokenRequest;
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

  async signIn() {
    const t = await this.requestToken(this.clientId, GDRIVE_SCOPE);
    this.session.set({ accessToken: t.access_token, expiresAt: this.session.expiresAtFrom(t.expires_in) });
    try {
      const about = (await (await this.api(`${DRIVE}/about?fields=user(displayName,emailAddress)`)).json()) as { user?: { emailAddress?: string; displayName?: string } };
      const account = about.user?.emailAddress || about.user?.displayName;
      if (account) this.session.set({ ...this.session.get()!, account });
    } catch {
      /* the account name is cosmetic */
    }
  }

  async signOut() {
    const t = this.session.get();
    this.session.set(null);
    // token in the POST body, not the URL
    if (t) await this.fetchFn('https://oauth2.googleapis.com/revoke', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ token: t.accessToken }) }).catch(() => {});
  }

  private api(url: string, init?: RequestInit) {
    // no refresh token in the browser token model: a 401 means "sign in again"
    return authedFetch(this.session, null, this.fetchFn, url, init);
  }

  async list() {
    const files: CloudFile[] = [];
    let pageToken: string | undefined;
    do {
      const url = new URL(`${DRIVE}/files`);
      url.searchParams.set('q', 'trashed = false');
      url.searchParams.set('fields', `nextPageToken,files(${FIELDS})`);
      url.searchParams.set('orderBy', 'modifiedTime desc');
      url.searchParams.set('pageSize', '200');
      if (pageToken) url.searchParams.set('pageToken', pageToken);
      const page = (await (await this.api(url.href)).json()) as { files: DriveFile[]; nextPageToken?: string };
      files.push(...page.files.filter((f) => isXDraw(f.name)).map(toFile));
      pageToken = page.nextPageToken;
    } while (pageToken);
    return files.sort(byNewest);
  }

  async load(fileId: string) {
    return (await this.api(`${DRIVE}/files/${encodeURIComponent(fileId)}?alt=media`)).text();
  }

  async save(name: string, content: string, existingId?: string) {
    const boundary = `xdraw-${randomString(12)}`;
    // keep the existing file's name on update; new files get a name and type
    const meta = existingId ? {} : { name, mimeType: 'application/json' };
    const body = `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(meta)}\r\n--${boundary}\r\nContent-Type: application/json\r\n\r\n${content}\r\n--${boundary}--`;
    const url = existingId ? `${UPLOAD}/files/${encodeURIComponent(existingId)}?uploadType=multipart&fields=${FIELDS}` : `${UPLOAD}/files?uploadType=multipart&fields=${FIELDS}`;
    const res = await this.api(url, { method: existingId ? 'PATCH' : 'POST', headers: { 'Content-Type': `multipart/related; boundary=${boundary}` }, body });
    return toFile((await res.json()) as DriveFile);
  }
}
