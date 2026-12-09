import * as React from 'react';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { useReturnFocus } from './return-focus';
import { X } from 'lucide-react';
import { cn } from '../lib/cn';
import { useUiT } from '../i18n/useUiT';

/** The close button's accessible name, in the reader's language. */
function CloseLabel() {
    const { t } = useUiT();
    return <span className="sr-only">{t('common.close')}</span>;
}

const Dialog = DialogPrimitive.Root;
const DialogTrigger = DialogPrimitive.Trigger;
const DialogPortal = DialogPrimitive.Portal;
const DialogClose = DialogPrimitive.Close;

const DialogOverlay = React.forwardRef<
    React.ElementRef<typeof DialogPrimitive.Overlay>,
    React.ComponentPropsWithoutRef<typeof DialogPrimitive.Overlay>
>(({ className, ...props }, ref) => (
    <DialogPrimitive.Overlay
        ref={ref}
        className={cn(
            'fixed inset-0 z-50 bg-scrim duration-[var(--anim-duration-fast)] data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0',
            className,
        )}
        {...props}
    />
));
DialogOverlay.displayName = DialogPrimitive.Overlay.displayName;

const DialogContent = React.forwardRef<
    React.ElementRef<typeof DialogPrimitive.Content>,
    React.ComponentPropsWithoutRef<typeof DialogPrimitive.Content>
>(({ className, children, onCloseAutoFocus, ...props }, ref) => {
    // Focus back to whatever opened it, trigger or not. See useReturnFocus.
    const focus = useReturnFocus(onCloseAutoFocus);

    return (
        <DialogPortal>
            <DialogOverlay />
            <DialogPrimitive.Content
                ref={ref}
                onCloseAutoFocus={focus.onCloseAutoFocus}
                className={cn(
                    // A column with a ceiling, so `DialogBody` has something to
                    // scroll against. It was a `grid` with no height limit: a
                    // dialog taller than the window simply ran off the bottom of
                    // it, and the ones that noticed papered over it by putting
                    // `max-h-… overflow-y-auto` on this element — which scrolls the
                    // title and the buttons along with the fields, and, because a
                    // box that scrolls on one axis scrolls on both, hands you a
                    // horizontal scrollbar you never asked for.
                    'fixed left-[50%] top-[50%] z-50 flex max-h-[calc(100dvh-2rem)] w-full max-w-[480px] translate-x-[-50%] translate-y-[-50%] flex-col gap-3.5 overflow-hidden border border-border bg-popover p-5 text-popover-foreground shadow-elev-lg sm:rounded-2xl slate-modal-glow slate-modal-pop',
                    className,
                )}
                {...props}
            >
                <focus.Capture />
                {children}
                {/* A real control rather than an opacity change. It is the quietest
                button in the product and it still has to answer: a surface
                under the cursor, a deeper one while held. See buttonVariants. */}
                <DialogPrimitive.Close className="absolute right-3 top-3 inline-flex size-8 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground active:bg-accent-pressed">
                    <X className="size-4" />
                    <CloseLabel />
                </DialogPrimitive.Close>
            </DialogPrimitive.Content>
        </DialogPortal>
    );
});
DialogContent.displayName = DialogPrimitive.Content.displayName;

const DialogHeader = ({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) => (
    // `shrink-0`, and the footer too: when the body is taller than the dialog
    // it is the body that gives way. Without it flexbox squeezes all three.
    <div
        className={cn('flex shrink-0 flex-col space-y-1.5 pr-8 text-center sm:text-left', className)}
        {...props}
    />
);
DialogHeader.displayName = 'DialogHeader';

/**
 * The only part of a dialog that scrolls.
 *
 * Put the fields, the list, the long explanation in here and the title and the
 * buttons stay where they are — which is the whole point of a dialog having a
 * title and buttons. Vertical only: horizontal scroll inside a modal is never
 * the answer, so anything too wide wraps or truncates instead of hiding
 * sideways.
 *
 * The negative margin is load-bearing rather than tidy. A scroll container
 * clips at its own edge, so a full-width `Input` sitting flush against it loses
 * its left border and its focus ring to the clip — which is what made the New
 * Application form look like its controls were cut off at the sides and at the
 * bottom. Pulling the container out to the card's padding and putting the
 * padding back on the inside leaves that ring somewhere to be drawn, and puts
 * the scrollbar at the card's edge where it belongs.
 */
const DialogBody = ({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) => (
    <div
        className={cn(
            'min-h-0 flex-auto overflow-y-auto overflow-x-hidden',
            '-mx-5 px-5 -my-1 py-1',
            className,
        )}
        {...props}
    />
);
DialogBody.displayName = 'DialogBody';

/**
 * A form that is the whole dialog.
 *
 * <b>The spacing between a dialog's header, body and footer is a `gap` on
 * `DialogContent`, and a gap only reaches its own children.</b> Wrap them in a
 * `<form>` so the footer's button can submit, and every one of those gaps
 * silently becomes zero — the buttons end up against the last field, which is
 * exactly how Money's change-password dialog looked. Nothing warns: the markup
 * is valid, the dialog opens, and the only symptom is that it is tighter than
 * every other dialog in the product.
 *
 * So the form carries the layout instead of interrupting it. `min-h-0` and
 * `flex-1` are what let `DialogBody` keep scrolling inside it rather than the
 * form growing past the panel.
 */
const DialogForm = ({ className, ...props }: React.FormHTMLAttributes<HTMLFormElement>) => (
    <form className={cn('flex min-h-0 flex-1 flex-col gap-4', className)} {...props} />
);
DialogForm.displayName = 'DialogForm';

const DialogFooter = ({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) => (
    <div
        className={cn('flex shrink-0 flex-col-reverse gap-2 sm:flex-row sm:justify-end', className)}
        {...props}
    />
);
DialogFooter.displayName = 'DialogFooter';

const DialogTitle = React.forwardRef<
    React.ElementRef<typeof DialogPrimitive.Title>,
    React.ComponentPropsWithoutRef<typeof DialogPrimitive.Title>
>(({ className, ...props }, ref) => (
    <DialogPrimitive.Title
        ref={ref}
        className={cn('text-subheading font-[620] leading-snug tracking-[-0.01em] text-foreground', className)}
        {...props}
    />
));
DialogTitle.displayName = DialogPrimitive.Title.displayName;

const DialogDescription = React.forwardRef<
    React.ElementRef<typeof DialogPrimitive.Description>,
    React.ComponentPropsWithoutRef<typeof DialogPrimitive.Description>
>(({ className, ...props }, ref) => (
    <DialogPrimitive.Description
        ref={ref}
        className={cn('text-body-sm text-muted-foreground', className)}
        {...props}
    />
));
DialogDescription.displayName = DialogPrimitive.Description.displayName;

export {
    Dialog,
    DialogPortal,
    DialogOverlay,
    DialogClose,
    DialogTrigger,
    DialogContent,
    DialogHeader,
    DialogBody,
    DialogFooter,
    DialogForm,
    DialogTitle,
    DialogDescription,
};
