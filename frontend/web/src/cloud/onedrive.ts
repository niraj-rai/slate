import { byNewest, isXDraw, parseTime, PkceProvider, type ProviderDeps } from './pkceProvider';
import type { CloudFile } from './types';

const GRAPH = 'https://graph.microsoft.com/v1.0';
const LOGIN = 'https://login.microsoftonline.com/common/oauth2/v2.0';
/** App folder only (OneDrive › Apps › <app name>), plus a refresh token and the user's name. */
export const ONEDRIVE_SCOPES = 'Files.ReadWrite.AppFolder User.Read offline_access';

interface DriveItem {
  id: string;
  name: string;
  size?: number;
  lastModifiedDateTime?: string;
  file?: object;
}

const toFile = (i: DriveItem): CloudFile => ({ id: i.id, name: i.name, size: i.size, modifiedAt: parseTime(i.lastModifiedDateTime) });

/**
 * Microsoft OneDrive (personal, work and school) through Microsoft Graph. Uses the auth-code + PKCE
 * flow that Entra ID allows for "Single-page application" redirect URIs, so no MSAL dependency.
 */
export class OneDriveProvider extends PkceProvider {
  readonly id = 'onedrive' as const;
  readonly label = 'OneDrive';
  // the folder is named after the app registered in the Azure app registration, which still says "Slate";
  // change this text only together with that registration
  readonly location = 'OneDrive › Apps › Slate';
  readonly envVar = 'VITE_ONEDRIVE_CLIENT_ID';
  protected readonly authEndpoint = `${LOGIN}/authorize`;
  protected readonly tokenEndpoint = `${LOGIN}/token`;

  constructor(deps: ProviderDeps = {}) {
    super(deps, 'onedrive');
  }

  protected authParams() {
    return { scope: ONEDRIVE_SCOPES, prompt: 'select_account', response_mode: 'query' };
  }
  protected tokenParams() {
    return { scope: ONEDRIVE_SCOPES };
  }

  protected async fetchAccount() {
    const me = (await (await this.api(`${GRAPH}/me?$select=displayName,userPrincipalName,mail`)).json()) as { displayName?: string; mail?: string; userPrincipalName?: string };
    return me.mail || me.userPrincipalName || me.displayName || null;
  }

  async list() {
    const files: CloudFile[] = [];
    let url: string | undefined = `${GRAPH}/me/drive/special/approot/children?$select=id,name,size,lastModifiedDateTime,file&$top=200`;
    while (url) {
      const page = (await (await this.api(url)).json()) as { value: DriveItem[]; '@odata.nextLink'?: string };
      files.push(...page.value.filter((i) => i.file && isXDraw(i.name)).map(toFile));
      url = page['@odata.nextLink'];
    }
    return files.sort(byNewest);
  }

  async load(fileId: string) {
    return (await this.api(`${GRAPH}/me/drive/items/${encodeURIComponent(fileId)}/content`)).text();
  }

  async save(name: string, content: string, existingId?: string) {
    const url = existingId
      ? `${GRAPH}/me/drive/items/${encodeURIComponent(existingId)}/content`
      : `${GRAPH}/me/drive/special/approot:/${encodeURIComponent(name)}:/content?@microsoft.graph.conflictBehavior=rename`;
    const res = await this.api(url, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: content });
    return toFile((await res.json()) as DriveItem);
  }
}
