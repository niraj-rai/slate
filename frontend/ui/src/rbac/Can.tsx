import type { ReactNode } from 'react';
import { useCan } from './usePermission';
import type { Permission } from './types';

export interface CanProps {
    permission?: Permission | Permission[];
    mode?: 'any' | 'all';
    children: ReactNode;
    /** Rendered instead of `children` when the permission check fails. Defaults to nothing. */
    fallback?: ReactNode;
}

/** Declarative permission guard — the one place UI decides to show/hide based on RBAC. */
export function Can({ permission, mode = 'any', children, fallback = null }: CanProps) {
    const allowed = useCan(permission, mode);
    return <>{allowed ? children : fallback}</>;
}
