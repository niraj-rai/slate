import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '../lib/cn';

/* The design system's rectangular badge (ds.css `.badge`): 20 px, caption
   weight 600, tinted rather than filled for the statuses. */
const badgeVariants = cva(
    'inline-flex h-5 items-center gap-1 rounded-md border border-transparent px-[7px] text-caption font-semibold tracking-[0.01em] whitespace-nowrap transition-colors [&_svg]:size-3',
    {
        variants: {
            variant: {
                default: 'bg-primary text-primary-foreground',
                secondary: 'bg-secondary text-secondary-foreground',
                destructive:
                    'bg-[color-mix(in_oklch,var(--destructive)_14%,transparent)] text-[color-mix(in_oklch,var(--destructive)_78%,var(--foreground))]',
                outline: 'border-border-strong text-foreground',
                success:
                    'bg-[color-mix(in_oklch,var(--success)_15%,transparent)] text-[color-mix(in_oklch,var(--success)_75%,var(--foreground))]',
                warning:
                    'bg-[color-mix(in_oklch,var(--warning)_18%,transparent)] text-[color-mix(in_oklch,var(--warning)_60%,var(--foreground))]',
                brand: 'bg-[color-mix(in_oklch,var(--primary)_13%,transparent)] text-[color-mix(in_oklch,var(--primary)_80%,var(--foreground))]',
            },
        },
        defaultVariants: {
            variant: 'default',
        },
    },
);

export interface BadgeProps
    extends React.HTMLAttributes<HTMLDivElement>, VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
    return <div className={cn(badgeVariants({ variant }), className)} {...props} />;
}

export { Badge, badgeVariants };
