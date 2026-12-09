import type { HTMLAttributes, ReactNode } from 'react';
import type { VariantProps } from 'class-variance-authority';
import { badgeVariants } from './badge';
import { StatusPill, type StatusTone } from './section';

type BadgeVariant = NonNullable<VariantProps<typeof badgeVariants>['variant']>;

export type StatusMap = Record<string, BadgeVariant>;

/**
 * Default status -> variant mapping. These are workflow states common to any
 * back-office app (a record is drafted, submitted, approved/rejected, ...) —
 * not domain-specific ones. An app with its own vocabulary passes `statusMap`
 * rather than editing this.
 */
export const DEFAULT_STATUS_MAP: StatusMap = {
    draft: 'secondary',
    submitted: 'outline',
    approved: 'success',
    rejected: 'destructive',
    pending: 'warning',
    active: 'success',
    closed: 'secondary',
    failed: 'destructive',
    completed: 'success',
};

export interface StatusBadgeProps extends HTMLAttributes<HTMLDivElement> {
    /** Status string, matched case-insensitively against the status map. */
    status: string;
    /**
     * Replaces DEFAULT_STATUS_MAP entirely for a domain with its own
     * vocabulary (collections buckets, AML verdicts, ...). Replacing rather
     * than merging keeps the rendered tone a function of exactly what the
     * call site passes; spread `DEFAULT_STATUS_MAP` in to extend it instead.
     */
    statusMap?: StatusMap;
    /** Variant used when the status isn't in the map. */
    fallbackVariant?: BadgeVariant;
    children?: ReactNode;
}

/**
 * A `Badge` whose tone is derived from a status string instead of picked by
 * hand at the call site — so the same status always reads the same colour
 * across every table, card, and detail panel in an app.
 */
/** A badge variant read as the design system's status tone. */
const TONE: Record<BadgeVariant, StatusTone> = {
    success: 'ok',
    warning: 'warn',
    destructive: 'bad',
    default: 'info',
    brand: 'info',
    secondary: 'neutral',
    outline: 'neutral',
};

/**
 * A status in words with a dot — the design system's StatusBadge is a pill
 * (`.pill`), not a rectangle. The map still speaks badge variants, so every
 * existing status map keeps working.
 */
export function StatusBadge({ status, statusMap, fallbackVariant, children, className }: StatusBadgeProps) {
    const map = statusMap ?? DEFAULT_STATUS_MAP;
    const variant = map[status?.toLowerCase()] ?? fallbackVariant ?? 'secondary';
    return (
        <StatusPill tone={TONE[variant]} className={className}>
            {children ?? status}
        </StatusPill>
    );
}
