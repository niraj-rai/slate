import * as React from 'react';
import * as AlertDialogPrimitive from '@radix-ui/react-alert-dialog';
import { cn } from '../lib/cn';
import { buttonVariants, type ButtonProps } from './button';
import { useReturnFocus } from './return-focus';

const AlertDialog = AlertDialogPrimitive.Root;
const AlertDialogTrigger = AlertDialogPrimitive.Trigger;
const AlertDialogPortal = AlertDialogPrimitive.Portal;

const AlertDialogOverlay = React.forwardRef<
    React.ElementRef<typeof AlertDialogPrimitive.Overlay>,
    React.ComponentPropsWithoutRef<typeof AlertDialogPrimitive.Overlay>
>(({ className, ...props }, ref) => (
    <AlertDialogPrimitive.Overlay
        className={cn(
            'fixed inset-0 z-50 bg-scrim duration-[var(--anim-duration-fast)] data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0',
            className,
        )}
        {...props}
        ref={ref}
    />
));
AlertDialogOverlay.displayName = AlertDialogPrimitive.Overlay.displayName;

const AlertDialogContent = React.forwardRef<
    React.ElementRef<typeof AlertDialogPrimitive.Content>,
    React.ComponentPropsWithoutRef<typeof AlertDialogPrimitive.Content> & {
        /**
         * For a dialog opened over something that already floats above the
         * page — the assistant's panel — whose overlay must clear it too.
         */
        overlayClassName?: string;
    }
>(({ className, overlayClassName, children, onCloseAutoFocus, ...props }, ref) => {
    // Focus back to whatever opened it, trigger or not. See useReturnFocus.
    const focus = useReturnFocus(onCloseAutoFocus);

    return (
        <AlertDialogPortal>
            <AlertDialogOverlay className={overlayClassName} />
            <AlertDialogPrimitive.Content
                ref={ref}
                onCloseAutoFocus={focus.onCloseAutoFocus}
                className={cn(
                    'fixed left-[50%] top-[50%] z-50 grid w-full max-w-[400px] translate-x-[-50%] translate-y-[-50%] max-h-[calc(100dvh-2rem)] gap-3.5 overflow-y-auto overflow-x-hidden border border-border bg-popover p-5 text-popover-foreground shadow-elev-lg sm:rounded-2xl slate-modal-glow slate-modal-pop',
                    className,
                )}
                {...props}
            >
                <focus.Capture />
                {children}
            </AlertDialogPrimitive.Content>
        </AlertDialogPortal>
    );
});
AlertDialogContent.displayName = AlertDialogPrimitive.Content.displayName;

const TONE_ICON = {
    bad: 'bg-[color-mix(in_oklch,var(--destructive)_13%,transparent)] text-[color-mix(in_oklch,var(--destructive)_85%,var(--foreground))]',
    info: 'bg-[color-mix(in_oklch,var(--primary)_12%,transparent)] text-primary',
} as const;

/**
 * The title and the sentence under it. With `icon`, the design system's
 * confirmation layout (`.dialog-h` with `.tone-ico`): a 36 px round icon in the
 * tone's tint beside the text — `bad` for something that cannot be taken back,
 * `info` for the rest. Without it, as before.
 */
const AlertDialogHeader = ({
    className,
    icon,
    tone = 'info',
    children,
    ...props
}: React.HTMLAttributes<HTMLDivElement> & { icon?: React.ReactNode; tone?: keyof typeof TONE_ICON }) =>
    icon ? (
        <div className={cn('flex items-start gap-3 text-left', className)} {...props}>
            <span
                aria-hidden
                className={cn('grid size-9 shrink-0 place-items-center rounded-full [&_svg]:size-4', TONE_ICON[tone])}
            >
                {icon}
            </span>
            <div className="grid min-w-0 flex-1 gap-1">{children}</div>
        </div>
    ) : (
        <div className={cn('flex flex-col space-y-2 text-center sm:text-left', className)} {...props}>
            {children}
        </div>
    );
AlertDialogHeader.displayName = 'AlertDialogHeader';

const AlertDialogFooter = ({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) => (
    <div className={cn('flex flex-col-reverse gap-2 sm:flex-row sm:justify-end', className)} {...props} />
);
AlertDialogFooter.displayName = 'AlertDialogFooter';

const AlertDialogTitle = React.forwardRef<
    React.ElementRef<typeof AlertDialogPrimitive.Title>,
    React.ComponentPropsWithoutRef<typeof AlertDialogPrimitive.Title>
>(({ className, ...props }, ref) => (
    <AlertDialogPrimitive.Title
        ref={ref}
        className={cn('text-subheading font-[620] tracking-[-0.01em]', className)}
        {...props}
    />
));
AlertDialogTitle.displayName = AlertDialogPrimitive.Title.displayName;

const AlertDialogDescription = React.forwardRef<
    React.ElementRef<typeof AlertDialogPrimitive.Description>,
    React.ComponentPropsWithoutRef<typeof AlertDialogPrimitive.Description>
>(({ className, ...props }, ref) => (
    <AlertDialogPrimitive.Description
        ref={ref}
        className={cn('text-body-sm text-muted-foreground', className)}
        {...props}
    />
));
AlertDialogDescription.displayName = AlertDialogPrimitive.Description.displayName;

const AlertDialogAction = React.forwardRef<
    React.ElementRef<typeof AlertDialogPrimitive.Action>,
    React.ComponentPropsWithoutRef<typeof AlertDialogPrimitive.Action> & { variant?: ButtonProps['variant'] }
>(({ className, variant, ...props }, ref) => (
    <AlertDialogPrimitive.Action ref={ref} className={cn(buttonVariants({ variant }), className)} {...props} />
));
AlertDialogAction.displayName = AlertDialogPrimitive.Action.displayName;

const AlertDialogCancel = React.forwardRef<
    React.ElementRef<typeof AlertDialogPrimitive.Cancel>,
    React.ComponentPropsWithoutRef<typeof AlertDialogPrimitive.Cancel>
>(({ className, ...props }, ref) => (
    <AlertDialogPrimitive.Cancel
        ref={ref}
        className={cn(buttonVariants({ variant: 'outline' }), 'mt-2 sm:mt-0', className)}
        {...props}
    />
));
AlertDialogCancel.displayName = AlertDialogPrimitive.Cancel.displayName;

export {
    AlertDialog,
    AlertDialogPortal,
    AlertDialogOverlay,
    AlertDialogTrigger,
    AlertDialogContent,
    AlertDialogHeader,
    AlertDialogFooter,
    AlertDialogTitle,
    AlertDialogDescription,
    AlertDialogAction,
    AlertDialogCancel,
};
