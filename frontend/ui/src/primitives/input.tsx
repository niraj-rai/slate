import * as React from 'react';
import { cn } from '../lib/cn';

/**
 * Every type but the ones a browser draws its own calendar or clock for: use
 * `DatePicker` or `DateRangePicker`, which look like the rest of the page.
 */
export type InputType =
    | 'text'
    | 'email'
    | 'password'
    | 'tel'
    | 'url'
    | 'search'
    | 'number'
    | 'file'
    | 'hidden'
    | 'color'
    | 'range'
    | 'checkbox'
    | 'radio'
    | 'submit'
    | 'reset'
    | 'button';

export type InputProps = Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type'> & { type?: InputType };

const Input = React.forwardRef<HTMLInputElement, InputProps>(({ className, type, ...props }, ref) => {
    return (
        <input
            type={type}
            data-slot="input"
            className={cn(
                // The design system's `.input`: 36 px, 6 px corners, the `--input` border on the card, and a soft 3 px ring on focus.
                'flex h-9 w-full min-w-0 rounded-lg border border-input bg-card px-3 text-body-sm text-foreground transition-[border-color,box-shadow] hover:border-[color-mix(in_oklch,var(--input)_70%,var(--foreground))] file:border-0 file:bg-transparent file:text-body-sm file:font-medium file:text-foreground placeholder:text-muted-foreground read-only:bg-muted disabled:cursor-not-allowed disabled:bg-muted disabled:opacity-55 focus-visible:outline-none focus-visible:border-ring focus-visible:shadow-[0_0_0_3px_color-mix(in_oklch,var(--ring)_22%,transparent)] aria-invalid:border-destructive aria-invalid:[--ring:var(--destructive)]',
                className,
            )}
            ref={ref}
            {...props}
        />
    );
});
Input.displayName = 'Input';

export { Input };
