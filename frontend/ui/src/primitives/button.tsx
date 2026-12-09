import * as React from 'react';
import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '../lib/cn';

/**
 * Every variant answers in three states, not two.
 *
 * A control that only changes under the cursor tells you it is a control and
 * then says nothing when you press it — which on a quiet variant (ghost,
 * outline, a dialog's close) is indistinguishable from a click that missed.
 * `--accent` is the surface under the cursor and `--accent-pressed` is the
 * surface while held; the second is mixed from the first towards the
 * foreground, so it darkens in a light theme and lightens in a dark one
 * without either being written down. See tokens/theme.css.
 *
 * The filled variants press by deepening their own colour rather than by
 * borrowing the neutral, because a primary button that turned grey under the
 * finger would read as becoming disabled.
 */
/*
   The design system's button (ds.css `.btn`): 6 px corners, 530 weight, a
   1 px press, and four heights — 26 (xs), 32 (sm), 36 (default), 40 (lg).
   Primary carries a hairline shadow and a top highlight; outline sits on the
   card with the strong border; hover darkens by mixing in the foreground
   rather than by fading, so a hovered primary never looks disabled.
*/
const buttonVariants = cva(
    'inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-transparent text-body-sm font-[530] transition-[background-color,border-color,color,transform] duration-100 select-none active:not-disabled:translate-y-px disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0',
    {
        variants: {
            variant: {
                default:
                    'bg-primary text-primary-foreground shadow-[0_1px_1px_color-mix(in_oklch,var(--foreground)_8%,transparent),inset_0_1px_0_color-mix(in_oklch,var(--primary-foreground)_10%,transparent)] hover:bg-[color-mix(in_oklch,var(--primary)_88%,var(--foreground))]',
                destructive:
                    'bg-destructive text-destructive-foreground hover:bg-[color-mix(in_oklch,var(--destructive)_88%,var(--foreground))]',
                'destructive-outline':
                    'border-[color-mix(in_oklch,var(--destructive)_50%,transparent)] bg-card text-[color-mix(in_oklch,var(--destructive)_85%,var(--foreground))] hover:bg-[color-mix(in_oklch,var(--destructive)_8%,var(--card))]',
                outline: 'border-border-strong bg-card text-foreground hover:bg-accent active:bg-accent-pressed',
                secondary: 'bg-secondary text-secondary-foreground hover:bg-accent active:bg-accent-pressed',
                ghost: 'text-foreground hover:bg-accent active:bg-accent-pressed',
                link: 'text-primary underline-offset-4 hover:underline',
            },
            size: {
                default: 'h-9 px-3.5',
                xs: 'h-[26px] px-2 text-label',
                sm: 'h-8 px-2.5 text-label',
                lg: 'h-10 px-[18px] text-body',
                icon: 'size-9 p-0',
                'icon-sm': 'size-8 p-0',
            },
        },
        compoundVariants: [{ variant: 'link', className: 'h-auto px-0.5' }],
        defaultVariants: {
            variant: 'default',
            size: 'default',
        },
    },
);

export interface ButtonProps
    extends React.ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof buttonVariants> {
    asChild?: boolean;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
    ({ className, variant, size, asChild = false, ...props }, ref) => {
        const Comp = asChild ? Slot : 'button';
        // `data-slot` is what the shell's touch rule finds (tokens/theme.css): a
        // Button reaches 40 px under 640 px of shell, as ds.css `.btn` does.
        return (
            <Comp data-slot="button" className={cn(buttonVariants({ variant, size, className }))} ref={ref} {...props} />
        );
    },
);
Button.displayName = 'Button';

export { Button, buttonVariants };
