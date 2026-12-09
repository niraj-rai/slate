import { t } from '../i18n';

export type CloudProviderId = 'gdrive' | 'onedrive' | 'dropbox';

/** A board file stored with a cloud provider. */
export interface CloudFile {
  id: string;
  name: string;
  /** Last modified time, ms since epoch. */
  modifiedAt?: number;
  size?: number;
}

/**
 * One cloud storage service. Implementations talk to the provider's HTTP API straight from the
 * browser; the access token is only ever sent to that provider.
 */
export interface CloudProvider {
  readonly id: CloudProviderId;
  readonly label: string;
  /** Where boards are kept, for display ("Apps › Slate"). */
  readonly location: string;
  /** False when this build has no client ID for the provider. */
  readonly configured: boolean;
  /** The env var that holds the client ID, for the "not configured" hint. */
  readonly envVar: string;
  isSignedIn(): boolean;
  /** Email or display name of the signed-in account, when known. */
  account(): string | null;
  /** Opens the provider's sign-in popup. Call from a click handler. */
  signIn(): Promise<void>;
  signOut(): Promise<void>;
  /** Lists `.xdraw` files this app can see, newest first. */
  list(): Promise<CloudFile[]>;
  /** Downloads a file's contents. */
  load(fileId: string): Promise<string>;
  /** Creates a new file, or overwrites `existingId` when given. */
  save(name: string, content: string, existingId?: string): Promise<CloudFile>;
}

/** The provider rejected the token and it could not be refreshed: the user has to sign in again. */
export class CloudAuthError extends Error {
  constructor(message = t('cloud.sessionExpired')) {
    super(message);
    this.name = 'CloudAuthError';
  }
}

/** Any other failed provider request. Messages are safe to show: they never include tokens. */
export class CloudError extends Error {
  readonly status?: number;
  constructor(message: string, status?: number) {
    super(message);
    this.name = 'CloudError';
    this.status = status;
  }
}
