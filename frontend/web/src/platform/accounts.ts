/**
 * Which account this device is using: the person's personal account, or an organisation's
 * (docs/platform-plan.md §5, decision 3: the same email in the personal tier and in an organisation is
 * two accounts, with a switcher).
 *
 * The organisation is named on every request (the `X-Tenant` header) until there's a
 * session, whose token names it from then on. The server keeps one session cookie per
 * organisation, so switching back doesn't mean signing in again. Nothing here is secret: it's
 * which account to ask for, and the names to show in the switcher.
 */

export const TENANT_HEADER = 'X-Tenant';
const CURRENT_KEY = 'slate:account';
const KNOWN_KEY = 'slate:accounts';

/** An account someone has signed in to on this device. `organisation` is null for their personal one. */
export interface KnownAccount {
  organisation: string | null;
  name: string;
  email: string;
}

function read<T>(key: string, fallback: T): T {
  try {
    const v = localStorage.getItem(key);
    return v === null ? fallback : (JSON.parse(v) as T);
  } catch {
    return fallback;
  }
}

function write(key: string, value: unknown) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* private mode: remembered for this visit only */
  }
}

/** The organisation this device is using (its address), or null for the personal account. */
export const currentOrganisation = (): string | null => read<string | null>(CURRENT_KEY, null);

export function chooseOrganisation(organisation: string | null) {
  write(CURRENT_KEY, organisation && organisation !== 'personal' ? organisation.trim().toLowerCase() : null);
}

/** The header that names the organisation, when it's one (the personal tier is the server's default). */
export function organisationHeader(): Record<string, string> {
  const organisation = currentOrganisation();
  return organisation ? { [TENANT_HEADER]: organisation } : {};
}

export const knownAccounts = (): KnownAccount[] => read<KnownAccount[]>(KNOWN_KEY, []);

/** Remembers an account once someone is signed in to it, for the switcher. */
export function rememberAccount(account: KnownAccount) {
  const others = knownAccounts().filter((a) => a.organisation !== account.organisation);
  write(KNOWN_KEY, [account, ...others]);
}

/** After signing out of an account: it leaves the switcher, and the device moves to another one. */
export function forgetAccount(organisation: string | null) {
  const rest = knownAccounts().filter((a) => a.organisation !== organisation);
  write(KNOWN_KEY, rest);
  if (currentOrganisation() === organisation) chooseOrganisation(rest[0]?.organisation ?? null);
}

/** Moves this device to another account and starts again there (its own session, boards and settings). */
export function switchAccount(organisation: string | null, reload: () => void = () => location.assign('/')) {
  chooseOrganisation(organisation);
  reload();
}
