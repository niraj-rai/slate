/** Build-time client IDs for cloud storage (public identifiers, see README → Cloud storage). */
interface ImportMetaEnv {
  readonly VITE_GOOGLE_CLIENT_ID?: string;
  readonly VITE_ONEDRIVE_CLIENT_ID?: string;
  readonly VITE_DROPBOX_APP_KEY?: string;
  /** The Canvas API, or `/` for the app's own origin. Unset, the app is the Local edition (no server). */
  readonly VITE_API_URL?: string;
}
