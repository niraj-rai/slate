/** The account pages, each at its own address under /account/. */
export type Route = 'sign-in' | 'sign-up' | 'verify' | 'forgot-password' | 'reset-password' | 'invitation' | 'team' | 'organisation' | 'organisations' | 'sso' | 'sso/complete' | 'settings' | 'ai';
const ROUTES: Route[] = ['sign-in', 'sign-up', 'verify', 'forgot-password', 'reset-password', 'invitation', 'team', 'organisation', 'organisations', 'sso', 'sso/complete', 'settings', 'ai'];

export function routeOf(pathname: string): Route {
  const r = pathname.replace(/^\/account\/?/, '').replace(/\/$/, '') as Route;
  return ROUTES.includes(r) ? r : 'sign-in';
}

/** Moves to another account page, keeping `?return=` so signing in still goes back where it started. */
export function go(route: Route, params: Record<string, string> = {}) {
  const q = new URLSearchParams(params);
  const back = new URLSearchParams(location.search).get('return');
  if (back && !q.has('return')) q.set('return', back);
  history.pushState(null, '', `/account/${route}${q.size ? `?${q}` : ''}`);
  dispatchEvent(new PopStateEvent('popstate'));
}
