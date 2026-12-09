import { useOptionalPermissions } from './PermissionProvider';
import type { Permission } from './types';

/**
 * Checks whether the current user has the given permission(s).
 * `mode: 'any'` (default) passes if at least one permission is held;
 * `mode: 'all'` requires every permission to be held.
 * A `permission` of `undefined` (or an empty array) is always visible —
 * omitting a permission on a nav/action item means "everyone can see this."
 */
export function useCan(permission?: Permission | Permission[], mode: 'any' | 'all' = 'any'): boolean {
    const permissions = useOptionalPermissions();
    if (!permission || (Array.isArray(permission) && permission.length === 0)) return true;

    // No provider means this app declared no permission model, so there is
    // nothing to check against. See useOptionalPermissions.
    if (!permissions) return true;

    const required = Array.isArray(permission) ? permission : [permission];
    return mode === 'all'
        ? required.every((p) => permissions.has(p))
        : required.some((p) => permissions.has(p));
}
