import { forwardRef, type ButtonHTMLAttributes, type ComponentType, type ReactNode } from 'react';
import { cn } from '../lib/cn';
import { sidebarRowClass } from './Sidebar';

export interface SidebarMenuButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'> {
    icon?: ComponentType<{ className?: string }>;
    label: string;
    /** Trailing content when expanded — a badge, a Kbd shortcut hint, etc. */
    trailing?: ReactNode;
    /** Small badge overlaid on the icon's corner when collapsed — trailing already hides when collapsed, this is its collapsed-state replacement (e.g. an unread count). */
    collapsedBadge?: ReactNode;
    collapsed?: boolean;
    /** Shows the same selected-state indicator as a nav item (e.g. while its panel/dialog is open). */
    active?: boolean;
}

/**
 * Nav-item-styled action button (icon + label, full width, same rounded/hover
 * treatment as a real SidebarNavLink) for app-supplied sidebar actions like
 * Search or Notifications. A plain forwardRef <button> with no internal
 * Tooltip wrapping — collapsed-state tooltips are the caller's job, exactly
 * like SidebarNavLink already does — so this is always safe to nest inside a
 * Radix asChild trigger (DropdownMenuTrigger, etc.).
 */
export const SidebarMenuButton = forwardRef<HTMLButtonElement, SidebarMenuButtonProps>(
    function SidebarMenuButton(
        { icon: Icon, label, trailing, collapsedBadge, collapsed, active, className, ...props },
        ref,
    ) {
        return (
            <button
                type="button"
                ref={ref}
                data-sidebar-active={active ? 'true' : undefined}
                // The same row as a nav link (`.nav-i`), full width even when
                // wrapped — the inbox is wrapped in a span so a tour can point
                // at it, and a row that shrank to its content was a third of
                // the width of every other and dead to hover after its badge.
                className={cn(sidebarRowClass(!!active, !!collapsed), 'text-left', className)}
                {...props}
            >
                {Icon && (
                    <span className="relative shrink-0">
                        <Icon className="size-4" />
                        {collapsed && collapsedBadge && (
                            <span className="absolute -top-1.5 -right-1.5">{collapsedBadge}</span>
                        )}
                    </span>
                )}
                {!collapsed && <span className="min-w-0 flex-1 truncate text-left">{label}</span>}
                {!collapsed && trailing}
            </button>
        );
    },
);
