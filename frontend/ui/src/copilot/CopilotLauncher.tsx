import { Sparkles } from 'lucide-react';
import { cn } from '../lib/cn';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '../primitives/tooltip';
import { useUiT } from '../i18n/useUiT';
import { useOptionalCopilot } from './CopilotProvider';
import { useScrollAway } from './useScrollAway';

export interface CopilotLauncherProps {
    className?: string;
    /**
     * Whether the button withdraws while somebody scrolls down through content.
     *
     * On by default. Off for a shell that has nothing scrolling under it, or one
     * that has found somewhere better to put the button.
     */
    hideOnScroll?: boolean;
    /** Anchor and test attributes, forwarded so a tour can point at it. */
    anchorProps?: Record<string, unknown>;
}

/**
 * The floating button that opens the assistant.
 *
 * A circle with an icon, and the name in a tooltip. It carried its name inline
 * to begin with, which made it a pill wide enough to cover a table's last
 * column — and the name is the one thing about it nobody needs telling twice,
 * since the panel it opens is titled.
 *
 * It sits bottom-right, above the mobile bar, and withdraws while somebody is
 * scrolling down — present when you are looking for it, gone when you are
 * reading. Renders nothing when this deployment keeps the control in the
 * sidebar instead, or has no assistant at all.
 */
export function CopilotLauncher({ className, hideOnScroll = true, anchorProps }: CopilotLauncherProps) {
    const copilot = useOptionalCopilot();
    const { t } = useUiT();

    // Called before any early return, because hooks are not optional. Disabled
    // rather than skipped when the panel is open, so no listener runs for a
    // button nobody can see.
    const away = useScrollAway({ enabled: hideOnScroll && copilot?.panelState === 'closed' });

    if (!copilot || copilot.placement !== 'floating' || copilot.panelState !== 'closed') return null;

    return (
        // Its own provider. This button is mounted outside the app shell — it is
        // fixed to the viewport, and a fixed child inside a scrolling page body
        // scrolls with it — so it cannot rely on one the shell happens to have.
        // Radix nests providers happily, so a host that already has one is
        // unaffected.
        <TooltipProvider delayDuration={300}>
            <Tooltip>
                <TooltipTrigger asChild>
                    <button
                        {...anchorProps}
                        type="button"
                        onClick={copilot.open}
                        aria-label={copilot.assistantName}
                        className={cn(
                            'group fixed z-50 flex size-12 items-center justify-center overflow-hidden rounded-full',
                            'text-primary-foreground shadow-lg transition-all duration-300 ease-out',
                            'hover:shadow-xl active:scale-95',
                            'bottom-20 right-4 lg:bottom-6 lg:right-6',

                            // Withdrawn rather than unmounted: it slides out and back,
                            // and an element that is removed cannot animate.
                            // `pointer-events-none` so the empty corner is not a hit
                            // target while it is off screen.
                            //
                            // And back the moment it takes keyboard focus. Withdrawn,
                            // it stayed in the tab order, so tabbing down a page long
                            // enough to scroll put focus on an invisible button
                            // (WCAG 2.4.7). Present when you are looking for it is
                            // the rule above, and Tab is looking for it.
                            away
                                ? 'pointer-events-none translate-y-24 opacity-0 focus-visible:pointer-events-auto focus-visible:translate-y-0 focus-visible:opacity-100'
                                : 'translate-y-0 opacity-100 hover:scale-105',

                            className,
                        )}
                    >
                        {/* The ambient wash, matching the panel it opens. Two blurred
                        orbs behind a solid primary fill rather than a CSS
                        gradient, so it reads the same under any brand's palette —
                        every colour here is a token. */}
                        <span aria-hidden className="absolute inset-0 -z-10 bg-primary" />
                        <span
                            aria-hidden
                            className="pointer-events-none absolute -left-3 -top-3 -z-10 size-10 rounded-full bg-primary-foreground/25 blur-xl"
                        />
                        <span
                            aria-hidden
                            className="pointer-events-none absolute -bottom-3 -right-2 -z-10 size-10 rounded-full bg-scrim opacity-50 blur-xl"
                        />

                        <Sparkles className="size-5" />
                    </button>
                </TooltipTrigger>
                <TooltipContent side="left">
                    {copilot.assistantName}
                    <span className="ml-1.5 text-muted-foreground">{t('copilot.shortcut')}</span>
                </TooltipContent>
            </Tooltip>
        </TooltipProvider>
    );
}
