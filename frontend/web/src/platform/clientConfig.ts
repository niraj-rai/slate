/**
 * What this deployment offers (docs/platform-plan.md §3).
 *
 * One build serves every edition. With `VITE_API_URL` unset the app is the Local edition and
 * never contacts a server. With it set, the app asks `GET /v1/canvas/client-configuration`
 * once at start-up and turns features on or off from the answer. If the API can't be reached,
 * the app keeps working as the Local edition: a server being down never takes away what works
 * without one.
 */

export type Edition = 'local' | 'cloud' | 'selfHosted';
export type StorageLocation = 'browser' | 'cloud' | 'gdrive' | 'onedrive' | 'dropbox';

export interface ClientConfig {
  edition: Edition;
  /** False only when the configuration came from a server that answered. */
  offline: boolean;
  anonymous: { enabled: boolean };
  signIn: { enabled: boolean };
  storage: { locations: StorageLocation[] };
  liveSessions: { relayUrl: string | null };
  /** `enabled`: the deployment's own model answers. `connections`: an AI provider set in the app may (ask `/v1/canvas/ai`). */
  copilot: { enabled: boolean; connections: boolean };
  /** Organisations (Canvas cloud): whether people can register one, with an invite code, held for approval. */
  organisations: { enabled: boolean; signUp: boolean; inviteCodeRequired: boolean; needsApproval: boolean };
}

const LOCATIONS: readonly StorageLocation[] = ['browser', 'cloud', 'gdrive', 'onedrive', 'dropbox'];

/** The Local edition: everything that works without a server, nothing that needs one. */
export const LOCAL_CONFIG: ClientConfig = Object.freeze({
  edition: 'local',
  offline: true,
  anonymous: { enabled: true },
  signIn: { enabled: false },
  storage: { locations: ['browser', 'gdrive', 'onedrive', 'dropbox'] },
  liveSessions: { relayUrl: null },
  copilot: { enabled: false, connections: false },
  organisations: { enabled: false, signUp: false, inviteCodeRequired: false, needsApproval: false },
}) as ClientConfig;

/** The API's base URL from the build, or null for the Local edition. `/` means the app's own origin. */
export function apiBase(raw: string | undefined = import.meta.env.VITE_API_URL): string | null {
  const v = raw?.trim();
  if (!v) return null;
  return v === '/' ? '' : v.replace(/\/+$/, '');
}

const EDITIONS: Record<string, Edition> = { cloud: 'cloud', selfhosted: 'selfHosted' };

/** Turns the server's answer into a ClientConfig, ignoring anything unexpected. */
export function parseClientConfig(body: unknown): ClientConfig | null {
  if (!body || typeof body !== 'object') return null;
  const b = body as Record<string, unknown>;
  const edition = EDITIONS[String(b.edition ?? '').toLowerCase()];
  if (!edition) return null;
  const flag = (o: unknown, fallback: boolean) => (o && typeof o === 'object' && typeof (o as { enabled?: unknown }).enabled === 'boolean' ? (o as { enabled: boolean }).enabled : fallback);
  const locs = (b.storage as { locations?: unknown } | undefined)?.locations;
  const relay = (b.liveSessions as { relayUrl?: unknown } | undefined)?.relayUrl;
  return {
    edition,
    offline: false,
    anonymous: { enabled: flag(b.anonymous, true) },
    signIn: { enabled: flag(b.signIn, false) },
    storage: {
      locations: Array.isArray(locs) ? [...new Set(locs.filter((l): l is StorageLocation => LOCATIONS.includes(l as StorageLocation)))] : LOCAL_CONFIG.storage.locations,
    },
    liveSessions: { relayUrl: typeof relay === 'string' && /^wss?:\/\//.test(relay) ? relay : null },
    copilot: { enabled: flag(b.copilot, false), connections: (b.copilot as { connections?: unknown } | undefined)?.connections === true },
    organisations: (() => {
      const o = (b.organisations ?? {}) as Record<string, unknown>;
      const on = o.enabled === true;
      return { enabled: on, signUp: on && o.signUp === true, inviteCodeRequired: on && o.inviteCodeRequired === true, needsApproval: on && o.needsApproval === true };
    })(),
  };
}

/** Asks the API what this deployment offers; the Local edition when there is no API or it doesn't answer in time. */
export async function fetchClientConfig(base: string | null = apiBase(), fetchImpl: typeof fetch = fetch, timeoutMs = 4000): Promise<ClientConfig> {
  if (base === null) return LOCAL_CONFIG;
  try {
    const res = await fetchImpl(`${base}/v1/canvas/client-configuration`, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) return LOCAL_CONFIG;
    return parseClientConfig(await res.json()) ?? LOCAL_CONFIG;
  } catch {
    return LOCAL_CONFIG;
  }
}

let current: ClientConfig = LOCAL_CONFIG;
let loading: Promise<ClientConfig> | null = null;

/**
 * Starts loading the configuration once. Rendering doesn't wait for it: until it arrives the app
 * behaves as the Local edition, and the features that read it (menus, dialogs) are opened later.
 */
export function loadClientConfig(): Promise<ClientConfig> {
  loading ??= fetchClientConfig().then((c) => (current = c));
  return loading;
}

/** The configuration as known now (the Local edition until the server has answered). */
export const clientConfig = (): ClientConfig => current;

/** Whether this deployment lets boards be kept in a given place. */
export const allowsLocation = (loc: StorageLocation, config: ClientConfig = current) => config.storage.locations.includes(loc);
