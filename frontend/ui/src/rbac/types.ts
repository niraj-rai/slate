/** A single, flat permission string, e.g. "loans.view", "loans.disburse". */
export type Permission = string;

/** A named bundle of permissions — the unit a user is actually assigned. */
export interface Role {
    id: string;
    label: string;
    permissions: Permission[];
}

/**
 * Whether a held permission set satisfies a requirement. The non-hook form of
 * `useCan`, for filtering a list in one pass where calling a hook per entry
 * isn't possible.
 *
 * `held` of `null` means the app declared no permission model at all, and
 * nothing is filtered — see `useOptionalPermissions` for why that is the
 * default rather than "holds nothing".
 */
export function checkPermission(
    held: Set<Permission> | null,
    permission?: Permission | Permission[],
    mode: 'any' | 'all' = 'any',
): boolean {
    if (!permission || (Array.isArray(permission) && permission.length === 0)) return true;
    if (!held) return true;
    const required = Array.isArray(permission) ? permission : [permission];
    return mode === 'all' ? required.every((p) => held.has(p)) : required.some((p) => held.has(p));
}

/** Resolves a set of role ids into the flattened, de-duplicated permission list. */
export function resolvePermissions(roleIds: string[], roles: Role[]): Permission[] {
    const byId = new Map(roles.map((r) => [r.id, r]));
    const resolved = new Set<Permission>();
    for (const roleId of roleIds) {
        const role = byId.get(roleId);
        if (!role) continue;
        for (const permission of role.permissions) resolved.add(permission);
    }
    return [...resolved];
}
