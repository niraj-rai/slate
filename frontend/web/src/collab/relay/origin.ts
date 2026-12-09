/**
 * Which web pages may open live sessions on the relay. The Worker reads ALLOWED_ORIGINS (set at
 * deploy time from the COLLAB_ALLOWED_ORIGINS repository variable); with nothing configured it only
 * serves pages on localhost, so a deployment that forgot the setting can't be used by other sites.
 */
const LOCAL = /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/;

export function originAllowed(origin: string | null, setting: string | undefined): boolean {
  if (!origin) return false;
  const allowed = (setting ?? '')
    .split(',')
    .map((s) => s.trim().replace(/\/+$/, ''))
    .filter(Boolean);
  return allowed.length ? allowed.includes(origin) : LOCAL.test(origin);
}
