import * as React from 'react';
import { cn } from '../lib/cn';

const Label = React.forwardRef<HTMLLabelElement, React.LabelHTMLAttributes<HTMLLabelElement>>(
    ({ className, ...props }, ref) => (
        <label
            ref={ref}
            className={cn(
                'text-label font-[560] leading-none text-foreground peer-disabled:cursor-not-allowed peer-disabled:opacity-70',
                className,
            )}
            {...props}
        />
    ),
);
Label.displayName = 'Label';

export { Label };
