import { DropboxProvider } from './dropbox';
import { GoogleDriveProvider } from './gdrive';
import { OneDriveProvider } from './onedrive';
import type { CloudProvider, CloudProviderId } from './types';
import { allowsLocation } from '../platform/clientConfig';
import { organisationAllows } from '../platform/sharing';

/**
 * Client IDs are public identifiers baked in at build time (see README → Cloud storage).
 * A provider without one is shown as "not configured" instead of failing at sign-in.
 */
const env = import.meta.env;

export const cloudProviders: CloudProvider[] = [
  new GoogleDriveProvider({ clientId: env.VITE_GOOGLE_CLIENT_ID }),
  new OneDriveProvider({ clientId: env.VITE_ONEDRIVE_CLIENT_ID }),
  new DropboxProvider({ clientId: env.VITE_DROPBOX_APP_KEY }),
];

export function getProvider(id: CloudProviderId): CloudProvider {
  return cloudProviders.find((p) => p.id === id)!;
}

/** The providers this deployment allows boards to be kept in (all of them in the Local edition). */
// and where the person's organisation lets boards be kept
export const availableCloudProviders = () => cloudProviders.filter((p) => allowsLocation(p.id) && organisationAllows(p.id));

export const anyCloudConfigured = () => cloudProviders.some((p) => p.configured);
