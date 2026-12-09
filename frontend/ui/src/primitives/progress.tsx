import * as React from 'react';
import * as ProgressPrimitive from '@radix-ui/react-progress';
import { cn } from '../lib/cn';

export interface ProgressProps extends React.ComponentPropsWithoutRef<typeof ProgressPrimitive.Root> {
    /**
     * The filled part's colour, when the bar belongs to something that has one
     * of its own — a savings goal a person chose a colour for, a category in a
     * legend, a series matched to a chart.
     *
     * Any CSS colour, so a caller can pass a token (`var(--chart-2)`) and keep
     * following the theme. Omitted, the bar uses the primary colour, which is
     * the right answer whenever the bar is the only one on screen.
     */
    indicatorColor?: string;
}

const Progress = React.forwardRef<React.ElementRef<typeof ProgressPrimitive.Root>, ProgressProps>(
    ({ className, value, indicatorColor, ...props }, ref) => (
        <ProgressPrimitive.Root
            ref={ref}
            className={cn('relative h-2 w-full overflow-hidden rounded-full bg-muted', className)}
            {...props}
        >
            <ProgressPrimitive.Indicator
                // The class stays, so an indicator with no colour of its own still
                // gets the primary one rather than nothing.
                className="h-full w-full flex-1 rounded-full bg-primary transition-transform"
                style={{
                    transform: `translateX(-${100 - (value ?? 0)}%)`,
                    ...(indicatorColor ? { backgroundColor: indicatorColor } : {}),
                }}
            />
        </ProgressPrimitive.Root>
    ),
);
Progress.displayName = ProgressPrimitive.Root.displayName;

export { Progress };
