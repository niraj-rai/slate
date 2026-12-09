import * as React from 'react';
import { Button, type ButtonProps } from './button';
import { Tooltip, TooltipContent, TooltipTrigger } from './tooltip';

export interface IconButtonProps extends ButtonProps {
    /** Used as both aria-label and the tooltip's content — every icon-only
     *  button in the framework must have one, so this is required rather
     *  than an optional aria-label. */
    label: string;
    tooltipSide?: 'top' | 'right' | 'bottom' | 'left';
}

/**
 * Button + Tooltip, pre-wired so icon-only triggers can never ship without an
 * accessible label and a hover/focus tooltip. Standalone use only — when
 * nesting under another Radix `asChild` trigger (DropdownMenuTrigger,
 * DialogClose), compose Tooltip/TooltipTrigger manually around that trigger
 * instead of using this component (see actions/ActionMenu.tsx).
 */
const IconButton = React.forwardRef<HTMLButtonElement, IconButtonProps>(
    ({ label, tooltipSide = 'bottom', size = 'icon', ...props }, ref) => (
        <Tooltip>
            <TooltipTrigger asChild>
                <Button ref={ref} size={size} aria-label={label} {...props} />
            </TooltipTrigger>
            <TooltipContent side={tooltipSide}>{label}</TooltipContent>
        </Tooltip>
    ),
);
IconButton.displayName = 'IconButton';

export { IconButton };
