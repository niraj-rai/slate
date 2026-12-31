import { Sparkles } from 'lucide-react';
import { cn } from '../lib/cn';
import { Tooltip, TooltipContent, TooltipTrigger } from '../primitives/tooltip';
import { useShellLayout } from '../layout/ShellLayout';
import { useOptionalCopilot } from './CopilotProvider';

export interface CopilotTopBarButtonProps {
    className?: string;
    /** Anchor and test attributes, forwarded so a tour can point at it. */
    anchorProps?: Record<string, unknown>;
}

/**
 * The assistant as a button in the shell's top bar, beside notifications —
 * the default `topbar` placement. PageShell renders it in its top bar itself;
 * export it for an app that builds its own bar.
 *
 * Sparkles and the assistant's name, pressed while the panel is open; icon
 * only on a phone, where the name would crowd the bar. The shortcut is in the
 * tooltip rather than on the button. Opens docked: beside the page from
 * 1024 px of shell, over it below that.
 *
 * Renders nothing unless the placement is `topbar`, so the three controls can
 * all be mounted and the choice decides which one appears.
 */
export function CopilotTopBarButton({ className, anchorProps }: CopilotTopBarButtonProps) {
    const copilot = useOptionalCopilot();
    const { inShell, phone: shellPhone } = useShellLayout();
    const phone = inShell ? !!shellPhone : false;

    if (!copilot || copilot.placement !== 'topbar') return null;

    const open = copilot.panelState !== 'closed';
    const hint = `${copilot.assistantName} · ⌘J`;

    return (
        <Tooltip>
            <TooltipTrigger asChild>
                <button
                    {...anchorProps}
                    type="button"
                    aria-pressed={open}
                    aria-label={copilot.assistantName}
                    aria-keyshortcuts="Meta+J"
                    onClick={copilot.toggle}
                    className={cn(
                        // The design system's `.copilot-btn`: a 30 px card-surface
                        // button with the sparkles in the brand colour; on a
                        // phone the icon alone, borderless, like the tools
                        // beside it.
                        'ml-1 inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg text-label font-[540] text-foreground transition-colors',
                        phone
                            ? 'size-8 hover:bg-accent'
                            : 'h-[30px] border border-border bg-card px-2.5 hover:border-border-strong',
                        open &&
                            !phone &&
                            'border-[color-mix(in_srgb,var(--primary)_40%,var(--border))] bg-[color-mix(in_srgb,var(--primary)_10%,var(--card))]',
                        open && phone && 'bg-accent',
                        className,
                    )}
                >
                    <Sparkles className="size-4 text-primary" />
                    {!phone && <span>{copilot.assistantShortName}</span>}
                </button>
            </TooltipTrigger>
            <TooltipContent side="bottom">{hint}</TooltipContent>
        </Tooltip>
    );
}
