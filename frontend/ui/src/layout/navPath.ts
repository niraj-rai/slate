import type { NavItemConfig } from './types';

/** Strips a trailing slash so route paths like '/loans/' compare equal to a router's resolved '/loans'. */
export function normalizePath(path: string): string {
    return path.length > 1 ? path.replace(/\/+$/, '') : path;
}

export type RouteParams = Record<string, string>;

/**
 * Matches a pathname against a route pattern, which may contain `:param`
 * segments (`/applications/:id`). Returns the extracted params on a match —
 * an empty object for a static pattern — or `null` when it doesn't match.
 *
 * Segment-count-exact and no wildcards: a module route addresses one page, and
 * a greedier matcher would let `/applications/:id` swallow `/applications/list`.
 */
export function matchRoutePath(pathname: string, pattern: string): RouteParams | null {
    const pathSegments = normalizePath(pathname).split('/');
    const patternSegments = normalizePath(pattern).split('/');
    if (pathSegments.length !== patternSegments.length) return null;

    const params: RouteParams = {};
    for (let i = 0; i < patternSegments.length; i++) {
        const expected = patternSegments[i];
        const actual = pathSegments[i];
        if (expected.startsWith(':')) {
            if (actual === '') return null;
            params[expected.slice(1)] = decodeURIComponent(actual);
        } else if (expected !== actual) {
            return null;
        }
    }
    return params;
}

/**
 * A pattern with the params it names written in: `/workspaces/:workspace/runs`
 * and `{ workspace: 'lending' }` give `/workspaces/lending/runs`.
 *
 * A param with no value is left as it is, so a caller can still tell a path
 * that could not be completed from one that was.
 */
export function fillRouteParams(pattern: string, params: RouteParams): string {
    return pattern
        .split('/')
        .map((segment) => {
            if (!segment.startsWith(':')) return segment;
            const value = params[segment.slice(1)];
            return value === undefined ? segment : encodeURIComponent(value);
        })
        .join('/');
}

/**
 * How specific each segment of a pattern is, in order: 1 for a literal, 0 for a
 * `:param`.
 *
 * Positional, because specificity is. Any whole-pattern measure puts
 * `/agents/:agentKey` and `/agents/evaluations` in the same bucket — both are
 * "parameterised", both have one dynamic segment — and then something other
 * than specificity decides which page renders. Comparing position by position
 * is what React Router and TanStack Router do, and the page that renders is the
 * one they pick.
 */
export function routeSpecificity(pattern: string): number[] {
    return normalizePath(pattern)
        .split('/')
        .map((segment) => (segment.startsWith(':') ? 0 : 1));
}

/**
 * Sort comparator putting the more specific of two patterns first: a literal
 * segment beats a `:param` at the same position, so the pattern that stays
 * literal further left wins — the longest static prefix, which is what "more
 * specific" means to the routers apps are actually built on.
 *
 * 0 when neither is more specific, so the caller falls back to an order it owns
 * — declaration order, module order — instead of this function inventing one.
 * Only patterns with the same number of segments can both match one pathname
 * (matchRoutePath is segment-count-exact), so comparing the shared positions
 * settles every case that can arise between two real candidates.
 */
export function compareRouteSpecificity(a: string, b: string): number {
    const left = routeSpecificity(a);
    const right = routeSpecificity(b);
    for (let i = 0; i < Math.min(left.length, right.length); i++) {
        if (left[i] !== right[i]) return right[i] - left[i];
    }
    return 0;
}

/**
 * How many `:param` segments a pattern has.
 *
 * @deprecated Not a measure of specificity — it cannot tell `/a/:x/b` from
 * `/a/b/:y`. Use `compareRouteSpecificity`. Kept because it was exported from
 * `@slate/ui` and both products consume this package from source.
 */
export function dynamicSegmentCount(pattern: string): number {
    return routeSpecificity(pattern).filter((s) => s === 0).length;
}

/**
 * The most specific pattern that matches, or undefined when none do.
 *
 * Ties keep their original order, so a caller declaring two equally specific
 * patterns still gets the first — there is no better answer, and reordering one
 * silently would be worse than picking one.
 */
export function bestRouteMatch<T extends { path: string }>(
    pathname: string,
    routes: readonly T[],
): T | undefined {
    let best: T | undefined;

    for (const route of routes) {
        if (!matchRoutePath(pathname, route.path)) continue;
        if (!best || compareRouteSpecificity(route.path, best.path) < 0) best = route;
    }

    return best;
}

export function isPathActive(pathname: string, path: string): boolean {
    return matchRoutePath(pathname, path) !== null;
}

/**
 * True if `pathname` matches this item's own path, any of its descendants', or
 * anything nested below it — so a detail route the nav never lists
 * (`/applications/app_001`) still keeps its section highlighted. Root (`/`) is
 * excluded from the prefix rule, or it would match every page in the app.
 *
 * <b>Pass `siblings` wherever the whole nav is to hand.</b> The prefix rule is
 * about detail routes the nav does not list, and it misfires when one nav item's
 * path is the prefix of another's: a workspace dashboard at
 * `/workspaces/:workspace` stayed lit on `/workspaces/:workspace/models`, so two
 * items were highlighted and neither one was the page. Given the list, an item
 * only claims a page by prefix when no nearer item claims it too.
 *
 * <b>Nearest, not merely exact.</b> Backing off only for an item the page
 * matches exactly fixed the list pages and left every detail page below one
 * broken: on `/workspaces/lending/agents/kyc-reviewer` nothing matches exactly,
 * so the dashboard at `/workspaces/lending` and Agents at
 * `/workspaces/lending/agents` both claimed it — two lit items, one of them a
 * page the reader is nowhere near. The longer prefix is the nearer claim and the
 * one the reader followed to get here.
 *
 * Sections declaring `children` are unaffected — they light through the branch
 * above this one, which is what a section is for.
 */
export function isNavItemActive(
    pathname: string,
    item: NavItemConfig,
    siblings?: readonly NavItemConfig[],
): boolean {
    if (isPathActive(pathname, item.path)) return true;
    if (item.children?.some((child) => isNavItemActive(pathname, child))) return true;

    const base = normalizePath(item.path);
    const here = normalizePath(pathname);

    if (base === '/' || !here.startsWith(`${base}/`)) return false;

    return !(siblings ? flattenNavItems(siblings) : []).some((other) => {
        if (other === item) return false;

        // Exactly the page. Nothing claimed by prefix should outrank the item
        // whose own path this is.
        if (isPathActive(pathname, other.path)) return true;

        // Or a nearer claim on the same branch: `/a/b` beats `/a` for `/a/b/c`,
        // and neither has anything to say about `/a/bb`, which is why this
        // compares path segments rather than strings.
        const theirs = normalizePath(other.path);

        return theirs.length > base.length && here.startsWith(`${theirs}/`);
    });
}

export function flattenNavItems(items: readonly NavItemConfig[]): NavItemConfig[] {
    return items.flatMap((item) => [item, ...(item.children ? flattenNavItems(item.children) : [])]);
}
