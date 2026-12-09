import { createContext, useContext, useMemo, type ReactNode } from 'react';
import type { Permission } from './types';

interface PermissionContextValue {
    permissions: Set<Permission>;
}

const PermissionContext = createContext<PermissionContextValue | null>(null);

export interface PermissionProviderProps {
    children: ReactNode;
    /** The current user's flattened, resolved permission list (see resolvePermissions()). */
    permissions: Permission[];
}

export function PermissionProvider({ children, permissions }: PermissionProviderProps) {
    const value = useMemo<PermissionContextValue>(
        () => ({ permissions: new Set(permissions) }),
        [permissions],
    );
    return <PermissionContext.Provider value={value}>{children}</PermissionContext.Provider>;
}

export function usePermissionContext(): PermissionContextValue {
    const ctx = useContext(PermissionContext);
    if (!ctx) throw new Error('usePermissionContext must be used within a PermissionProvider');
    return ctx;
}

/**
 * The permissions this app declared, or `null` when it declared none.
 *
 * <p>
 * Access control is opt-in, like language, tours and the knowledge centre — and
 * for the same reason: a capability that is compulsory is a capability that
 * blocks adoption. An app that never mounts a `PermissionProvider` has no
 * permission model, and framework components that filter by permission filter
 * nothing rather than throwing.
 * </p>
 * <p>
 * <b>Not filtering, rather than hiding everything.</b> The alternative — treat a
 * missing provider as "holds nothing" — makes a gallery of components render as
 * a set of empty boxes, and makes a real app that forgot the provider look
 * broken in a way that points at the wrong thing.
 * </p>
 * <p>
 * The trade is that an app which forgets the provider shows controls it means to
 * hide. That is survivable and stated elsewhere in this codebase as a rule:
 * hiding a control is not access control. Every one of those controls calls an
 * endpoint carrying its own `RequirePermission`, which is the check that
 * actually refuses.
 * </p>
 */
export function useOptionalPermissions(): Set<Permission> | null {
    return useContext(PermissionContext)?.permissions ?? null;
}
