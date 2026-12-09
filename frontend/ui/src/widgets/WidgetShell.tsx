import type { ReactNode } from 'react';
import { cn } from '../lib/cn';
import { Card, CardContent, CardHeader, CardTitle } from '../primitives/card';

/**
 * The frame every widget sits in.
 *
 * Widgets use it rather than each rolling a Card, so that a dashboard of
 * fifteen widgets from eight modules looks like one page instead of eight. The
 * widget supplies the content; the frame owns the padding, the header, and the
 * fact that it fills its grid cell.
 */
export function WidgetShell({
    title,
    subtitle,
    action,
    children,
    className,
    /** Turns off the header for widgets that are one large number and their own label. */
    bare = false,
}: {
    /**
     * ReactNode rather than string, so a loading placeholder can put a skeleton
     * bar where the title will be and the header keeps its height either way.
     */
    title?: ReactNode;
    /**
     * One short line saying what the widget is showing.
     *
     * Optional, and for widgets whose title cannot carry the whole idea —
     * "Worst cases" does not say worst by what. The caller decides whether there
     * is room; this only renders what it is given.
     */
    subtitle?: ReactNode;
    action?: ReactNode;
    children: ReactNode;
    className?: string;
    bare?: boolean;
}) {
    return (
        <Card className={cn('flex h-full flex-col overflow-hidden', className)}>
            {!bare && title && (
                <CardHeader className="flex-row items-start justify-between space-y-0 pb-2">
                    <div className="min-w-0">
                        <CardTitle className="text-body-sm">{title}</CardTitle>
                        {subtitle && (
                            <p className="mt-0.5 text-caption leading-snug text-muted-foreground">
                                {subtitle}
                            </p>
                        )}
                    </div>
                    {action}
                </CardHeader>
            )}

            {/* min-h-0 so a chart inside can shrink: without it a flex child
                refuses to go below its content height and the card grows past
                its grid cell.

                A bare widget has no header, so it supplies its own top padding —
                and less of it, because a KPI tile is a seventh of the height of
                a chart panel and CardContent's default would leave the number
                nowhere to sit. */}
            <CardContent className={cn('min-h-0 flex-1', bare ? 'p-4' : 'pb-4')}>{children}</CardContent>
        </Card>
    );
}
