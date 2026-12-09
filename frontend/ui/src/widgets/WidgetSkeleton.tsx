import { cn } from '../lib/cn';
import { Skeleton } from '../primitives/skeleton';
import { WidgetShell } from './WidgetShell';
import type { WidgetSize } from './types';

/**
 * What a widget's cell shows before the widget is in it.
 *
 * Deliberately the *only* placeholder in the system, used for both waits a
 * widget has: its chunk arriving, and then its data. They used to be two
 * different things — a bare grey rectangle for the chunk, a card-shaped
 * skeleton for the data — so every widget visibly changed shape halfway
 * through loading, and a board of fifteen did it fifteen times. One shape for
 * both means the cell is drawn once and only its contents ever change.
 *
 * Sized to the cell and never taller: a placeholder with a min-height larger
 * than the row it sits in overflows into the widget below, which is what made
 * a loading KPI band look like it was stacking on top of itself.
 */
export function WidgetSkeleton({ size = 'medium' }: { size?: WidgetSize }) {
    // A `small` cell is a KPI tile — one figure, its label and an icon.
    // Everything larger is a panel with a header and a plot.
    if (size === 'small') {
        return (
            <WidgetShell bare>
                <div className="flex h-full items-center justify-between gap-3">
                    <div className="min-w-0 flex-1 space-y-2">
                        <Skeleton className="h-3 w-24" />
                        <Skeleton className="h-6 w-20" />
                    </div>
                    <Skeleton className="size-10 shrink-0 rounded-xl" />
                </div>
            </WidgetShell>
        );
    }

    return (
        <WidgetShell title={<Skeleton className="h-3.5 w-28" />}>
            {/* Bars of uneven height, so it reads as a chart waiting rather
                than a progress bar that never finishes. */}
            <div className="flex h-full items-end gap-2 pt-2">
                {['h-1/3', 'h-2/3', 'h-1/2', 'h-5/6', 'h-2/5', 'h-3/4', 'h-1/2'].map((height, i) => (
                    <Skeleton key={i} className={cn('min-h-2 w-full', height)} />
                ))}
            </div>
        </WidgetShell>
    );
}
