import * as React from 'react';
import * as TooltipPrimitive from '@radix-ui/react-tooltip';
import { cn } from '../lib/cn';

const TooltipProvider = TooltipPrimitive.Provider;
const Tooltip = TooltipPrimitive.Root;

/**
 * Opens on hover and on keyboard focus — not on focus a script moved.
 *
 * Radix opens a tooltip on any focus event. A dialog or sheet moves focus to
 * its first control as it opens, so a sheet whose first control is its Close
 * button popped "Close" over itself the moment it appeared, under a finger that
 * had only tapped More. The design system's rule is that a tooltip labels a
 * control the person is pointing at or has tabbed to; `:focus-visible` is the
 * browser's own answer to "did the keyboard put focus here", so focus that
 * does not match it is not allowed to open one. Where the selector is not
 * supported (older test DOMs) the old behaviour stands.
 */
const TooltipTrigger = React.forwardRef<
    React.ElementRef<typeof TooltipPrimitive.Trigger>,
    React.ComponentPropsWithoutRef<typeof TooltipPrimitive.Trigger>
>(({ onFocus, ...props }, ref) => (
    <TooltipPrimitive.Trigger
        ref={ref}
        onFocus={(event) => {
            onFocus?.(event);
            if (event.defaultPrevented) return;
            let keyboard = true;
            try {
                keyboard = event.currentTarget.matches(':focus-visible');
            } catch {
                keyboard = true;
            }
            // Radix skips its own focus handler when the event was prevented.
            if (!keyboard) event.preventDefault();
        }}
        {...props}
    />
));
TooltipTrigger.displayName = TooltipPrimitive.Trigger.displayName;

/**
 * A label, not a surface you can act on.
 *
 * Inverted — the page's foreground colour as its background — rather than
 * `bg-primary`, which is the exact fill of a primary button and made every
 * tooltip read as one more control to click. It is also not `bg-popover`: a
 * card-coloured box with a border is what menus and popovers are, and those
 * *are* interactive. Inverting is the one treatment that looks like neither,
 * and it is the convention a tooltip has had for thirty years.
 *
 * Tighter padding and a cap on width for the same reason — a tooltip is a few
 * words at the size of a caption, not a paragraph in a box.
 */
const TooltipContent = React.forwardRef<
    React.ElementRef<typeof TooltipPrimitive.Content>,
    React.ComponentPropsWithoutRef<typeof TooltipPrimitive.Content>
>(({ className, sideOffset = 4, ...props }, ref) => (
    <TooltipPrimitive.Portal>
        <TooltipPrimitive.Content
            ref={ref}
            sideOffset={sideOffset}
            className={cn(
                'z-50 max-w-xs overflow-hidden rounded-md bg-foreground px-2 py-[5px] text-label font-medium text-background shadow-elev-md duration-[var(--anim-duration-fast)] animate-in fade-in-0 zoom-in-95 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=closed]:zoom-out-95 data-[side=bottom]:slide-in-from-top-2 data-[side=left]:slide-in-from-right-2 data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2',
                className,
            )}
            {...props}
        />
    </TooltipPrimitive.Portal>
));
TooltipContent.displayName = TooltipPrimitive.Content.displayName;

export { Tooltip, TooltipTrigger, TooltipContent, TooltipProvider };
