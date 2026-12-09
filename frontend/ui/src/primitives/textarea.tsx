import * as React from 'react';
import { cn } from '../lib/cn';

const Textarea = React.forwardRef<HTMLTextAreaElement, React.TextareaHTMLAttributes<HTMLTextAreaElement>>(
    ({ className, ...props }, ref) => (
        <textarea
            className={cn(
                'flex min-h-[88px] w-full resize-y rounded-lg border border-input bg-card px-3 py-2.5 text-body-sm leading-normal text-foreground transition-[border-color,box-shadow] hover:border-[color-mix(in_oklch,var(--input)_70%,var(--foreground))] placeholder:text-muted-foreground disabled:cursor-not-allowed disabled:bg-muted disabled:opacity-55 focus-visible:outline-none focus-visible:border-ring focus-visible:shadow-[0_0_0_3px_color-mix(in_oklch,var(--ring)_22%,transparent)] aria-invalid:border-destructive aria-invalid:[--ring:var(--destructive)]',
                className,
            )}
            ref={ref}
            {...props}
        />
    ),
);
Textarea.displayName = 'Textarea';

export { Textarea };
