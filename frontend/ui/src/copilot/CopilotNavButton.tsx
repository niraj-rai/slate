import { Sparkles } from 'lucide-react';
import { Kbd } from '../primitives/kbd';
import { Tooltip, TooltipContent, TooltipTrigger } from '../primitives/tooltip';
import { SidebarMenuButton } from '../layout/SidebarMenuButton';
import { useOptionalCopilot } from './CopilotProvider';

export interface CopilotNavButtonProps {
    collapsed?: boolean;
    /** Anchor and test attributes, forwarded so a tour can point at it. */
    anchorProps?: Record<string, unknown>;
}

/**
 * The assistant as a row in the sidebar, for deployments that would rather it
 * did not float.
 *
 * The other half of {@link CopilotLauncher}: exactly one of the two renders,
 * decided by `placement`. Styled as a `SidebarMenuButton` so it sits in the nav
 * as a peer of Search rather than as a guest — same height, same hover, same
 * selected treatment while the panel is open.
 *
 * Renders nothing when this deployment floats the control instead, or has no
 * assistant at all, so a shell can mount both and let the choice decide.
 */
export function CopilotNavButton({ collapsed = false, anchorProps }: CopilotNavButtonProps) {
    const copilot = useOptionalCopilot();

    if (!copilot || copilot.placement !== 'sidebar') return null;

    const button = (
        <SidebarMenuButton
            {...anchorProps}
            icon={Sparkles}
            label={copilot.assistantShortName}
            aria-label={copilot.assistantName}
            collapsed={collapsed}
            active={copilot.panelState !== 'closed'}
            onClick={copilot.toggle}
            trailing={<Kbd className="ml-auto">⌘J</Kbd>}
        />
    );

    // Collapsed, the label is gone and the tooltip is the only thing naming it.
    // Expanded, the label is right there and a tooltip repeating it is noise.
    if (!collapsed) return button;

    return (
        <Tooltip>
            <TooltipTrigger asChild>{button}</TooltipTrigger>
            <TooltipContent side="right">{copilot.assistantName}</TooltipContent>
        </Tooltip>
    );
}
