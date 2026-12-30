import { useEffect, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
    History,
    Maximize2,
    Minimize2,
    MoreHorizontal,
    PanelLeft,
    PanelTop,
    PanelRight,
    PictureInPicture2,
    Plus,
    Sparkles,
    Sticker,
    Trash2,
    X,
} from 'lucide-react';
import { cn } from '../lib/cn';
import { getIcon } from '../icons/registry';
import { Button } from '../primitives/button';
import { TooltipProvider } from '../primitives/tooltip';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuLabel,
    DropdownMenuRadioGroup,
    DropdownMenuRadioItem,
    DropdownMenuTrigger,
} from '../primitives/dropdown-menu';
import { useUiT } from '../i18n/useUiT';
import { useCopilot } from './CopilotProvider';
import { CopilotComposer } from './CopilotComposer';
import { CopilotMessageView } from './CopilotMessageView';
import { nextPrompts } from './followUps';

/**
 * The assistant, on screen.
 *
 * Three shapes, one component. Docked it is a solid, full-height column at the
 * right edge that a person works beside. Floating it is a glass window over the
 * corner, for a quick question that should not cost the page its width. Expanded
 * it fills the viewport with the history open, so a long piece of work has
 * somewhere to happen. Pop out / Dock moves between the first two; expanding
 * always comes back to whichever of them it left. There is no free resizing —
 * every extra size is another layout for every block in the conversation to be
 * wrong in.
 *
 * History is one button in every shape. Expanded it opens beside the
 * conversation; docked and floating there is no room beside it, so the list
 * takes the conversation's place until one is picked.
 */
/**
 * What anything opened from inside the panel has to clear.
 *
 * The framework's dropdowns, popovers and tooltips sit at `z-50`, and the panel
 * is above them at `z-[61]` because it floats over the whole shell. So a menu
 * opened from the panel's own header renders *behind* it and looks like a
 * button that does nothing — which is exactly what the placement menu did.
 *
 * Anything the panel opens carries this. A constant rather than a literal at
 * each site, because the next popover in here will have the same problem and
 * nothing about the symptom points at the cause.
 */
const ABOVE_PANEL = 'z-[70]';

export function CopilotPanel() {
    const {
        panelState,
        close,
        expand,
        dock,
        float,
        restore,
        historyOpen,
        toggleHistory,
        messages,
        thinking,
        lookingUp,
        suggestions,
        followUps,
        send,
        conversations,
        olderConversations,
        showOlderConversations,
        activeConversationId,
        openConversation,
        deleteConversation,
        startNew,
        assistantName,
        assistantShortName,
        assistantTagline,
        hasHistory,
        placement,
        setPlacement,
        dockTarget,
    } = useCopilot();

    const { t, label } = useUiT();
    const scroll = useRef<HTMLDivElement>(null);
    const expanded = panelState === 'expanded';
    const floating = panelState === 'floating';
    const docked = panelState === 'docked';
    // Docked with a column to sit in: a PageShell at least 1024 px wide has
    // reserved one beside the page, so the panel renders into it and the page
    // narrows instead of being covered. Without one it is an overlay.
    const inColumn = docked && dockTarget !== null;
    // Docked and floating have no room beside the conversation, so an open
    // history list stands in for it.
    const historyInstead = !expanded && historyOpen && hasHistory;

    // A header too narrow for the full name shows the short one, not one cut
    // off: the page's column is 360 px, and the history button takes a share.
    const narrow = hasHistory
        ? { hidden: '@max-[22rem]/header:hidden', shown: '@min-[22rem]/header:hidden' }
        : { hidden: '@max-[20rem]/header:hidden', shown: '@min-[20rem]/header:hidden' };

    // What to offer next — see `nextPrompts`, which the phone's panel shares.
    const prompts = useMemo(
        () => nextPrompts({ messages, suggestions, followUps, thinking, label }),
        [messages, suggestions, followUps, thinking, label],
    );

    // Follows the conversation down as it grows, including while the reply is
    // still being waited for — the "thinking" row is the thing somebody is
    // watching, so it has to be the thing in view.
    useEffect(() => {
        const el = scroll.current;
        if (el) el.scrollTop = el.scrollHeight;
    }, [messages, thinking]);

    // Escape closes, from anywhere in the panel. Registered here rather than
    // through the shortcut registry because the panel is a transient surface and
    // its shortcut should not appear in the application's shortcut list. An
    // Escape something inside already used — the settings dialog, a menu — closes
    // that alone: Radix marks the ones it handles.
    useEffect(() => {
        if (panelState === 'closed') return;
        const onKey = (e: KeyboardEvent) => {
            if (e.key === 'Escape' && !e.defaultPrevented) close();
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [panelState, close]);

    if (panelState === 'closed') return null;

    const historyList = (
        <>
            <div className="border-b border-border px-3 py-2.5">
                <span className="text-caption font-semibold uppercase tracking-wider text-muted-foreground">
                    {t('copilot.history')}
                </span>
            </div>
            <div className="flex-1 overflow-y-auto p-2">
                {conversations.length === 0 ? (
                    <p className="px-2 py-4 text-center text-label text-muted-foreground">
                        {t('copilot.noHistory')}
                    </p>
                ) : (
                    <ul className="space-y-0.5">
                        {conversations.map((conversation) => (
                            <li
                                key={conversation.id}
                                className={cn(
                                    'group flex items-center gap-1 rounded-lg px-2 py-1.5 text-body-sm transition-colors',
                                    conversation.id === activeConversationId
                                        ? 'bg-accent text-accent-foreground'
                                        : 'text-muted-foreground hover:bg-secondary',
                                )}
                            >
                                <button
                                    type="button"
                                    className="min-w-0 flex-1 truncate text-left text-label"
                                    onClick={() => void openConversation(conversation.id)}
                                >
                                    {conversation.title}
                                </button>
                                <button
                                    type="button"
                                    className="opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100"
                                    aria-label={t('copilot.delete')}
                                    onClick={() => void deleteConversation(conversation.id)}
                                >
                                    <Trash2 className="size-3.5 hover:text-destructive" />
                                </button>
                            </li>
                        ))}
                    </ul>
                )}
                {olderConversations > 0 && (
                    <Button
                        variant="ghost"
                        size="sm"
                        className="mt-1 w-full"
                        onClick={() => void showOlderConversations()}
                    >
                        {t('copilot.showOlder')}
                    </Button>
                )}
            </div>
        </>
    );

    const tree = (
        // Its own tooltip provider, for the same reason the launcher has one:
        // the panel is fixed to the viewport and mounted outside the shell.
        <TooltipProvider delayDuration={300}>
            {/* Expanded covers the page, so dim it. Docked covers it too when
                there is no column for it (a shell under 1024 px), where a
                380 px panel is most of the screen. In its column it sits
                beside the content and the page stays live. */}
            {(expanded || (docked && !inColumn)) && (
                <div className="fixed inset-0 z-[60] bg-scrim backdrop-blur-sm" onClick={close} aria-hidden />
            )}

            <div
                role={docked ? 'complementary' : 'dialog'}
                aria-label={assistantName}
                data-mode={panelState}
                className={cn(
                    // `overflow-clip`, not `overflow-hidden`. A hidden box can
                    // still be scrolled — by the browser keeping a caret in
                    // view as somebody types, or by focus returning to a button
                    // after a dialog — and it was: the whole panel slid up
                    // inside itself, the header gone off the top and a band of
                    // nothing under the composer. A clipped box cannot be
                    // scrolled at all; the transcript is the only thing in
                    // here that should move.
                    'flex flex-col overflow-clip border-border',
                    inColumn ? 'relative h-full w-full' : 'fixed z-[61] shadow-2xl',
                    // Animates in from where the launcher was, rather than
                    // appearing. The two are the same object as far as somebody
                    // watching is concerned.
                    'duration-200 animate-in fade-in zoom-in-95',
                    expanded && 'inset-0 rounded-none border bg-secondary md:inset-6 md:rounded-2xl',
                    docked && 'border-l bg-popover slide-in-from-right-4',
                    docked && !inColumn && 'inset-y-0 right-0 w-full sm:w-[23.75rem]',
                    // Glass: it sits over live content, so a frosted surface
                    // keeps the page legible behind it. Solid again for anyone
                    // who has asked for less transparency.
                    floating &&
                        'bottom-20 right-4 h-[min(38.75rem,calc(100vh-10rem))] w-[25rem] max-w-[calc(100vw-2rem)] rounded-2xl border border-foreground/12 bg-popover/75 backdrop-blur-xl backdrop-saturate-150 lg:bottom-6 lg:right-6 [@media(prefers-reduced-transparency:reduce)]:bg-popover [@media(prefers-reduced-transparency:reduce)]:backdrop-blur-none',
                )}
            >
                {/* The ambient wash — two blurred orbs bled off opposite
                    corners, the same treatment the sign-in screen uses and the
                    same one Money's assistant has. Every colour is a token, so
                    it takes whatever palette the deployment is branded with
                    rather than a gradient picked against one of them.

                    Behind everything and non-interactive: the header and the
                    transcript sit on their own translucent surfaces above it,
                    which is what stops the wash from washing out the text. */}
                <div
                    aria-hidden
                    className="pointer-events-none absolute -left-16 -top-16 size-48 rounded-full bg-primary/20 blur-3xl"
                />
                <div
                    aria-hidden
                    className="pointer-events-none absolute -bottom-12 right-0 size-56 rounded-full bg-primary/10 blur-3xl"
                />

                {/* Header. `shrink-0` is load-bearing: this is a flex column of
                    fixed height, and a flex item shrinks by default — so as the
                    transcript grew, the header was squeezed out of existence
                    mid-conversation. The composer below it has the same guard
                    for the same reason. */}
                <div className="@container/header relative z-10 flex shrink-0 items-center justify-between gap-2 border-b border-border bg-card/80 px-4 py-3 backdrop-blur-sm">
                    <div className="flex min-w-0 items-center gap-2.5">
                        <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary/10">
                            <Sparkles className="size-4 text-primary" />
                        </div>
                        <div className="min-w-0">
                            <p className="truncate text-body-sm font-semibold">
                                {assistantShortName === assistantName ? (
                                    assistantName
                                ) : (
                                    <>
                                        <span className={narrow.hidden}>{assistantName}</span>
                                        <span className={narrow.shown}>{assistantShortName}</span>
                                    </>
                                )}
                            </p>
                            {assistantTagline && (
                                <p className="truncate text-caption text-muted-foreground">
                                    {assistantTagline}
                                </p>
                            )}
                        </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-0.5">
                        <Button
                            variant="ghost"
                            size="icon"
                            className="size-8"
                            onClick={startNew}
                            aria-label={t('copilot.new')}
                            title={t('copilot.new')}
                        >
                            <Plus className="size-4" />
                        </Button>
                        {hasHistory && (
                            <Button
                                variant="ghost"
                                size="icon"
                                className="size-8"
                                onClick={toggleHistory}
                                aria-label={t('copilot.history')}
                                aria-pressed={historyOpen}
                                title={t('copilot.history')}
                            >
                                <History className="size-4" />
                            </Button>
                        )}
                        {!expanded && (
                            <Button
                                variant="ghost"
                                size="icon"
                                className="size-8"
                                onClick={floating ? dock : float}
                                aria-label={floating ? t('copilot.dock') : t('copilot.popOut')}
                                title={floating ? t('copilot.dock') : t('copilot.popOut')}
                            >
                                {floating ? (
                                    <PanelRight className="size-4" />
                                ) : (
                                    <PictureInPicture2 className="size-4" />
                                )}
                            </Button>
                        )}
                        <Button
                            variant="ghost"
                            size="icon"
                            className="size-8"
                            onClick={expanded ? restore : expand}
                            aria-label={expanded ? t('copilot.minimise') : t('copilot.maximise')}
                        >
                            {expanded ? <Minimize2 className="size-4" /> : <Maximize2 className="size-4" />}
                        </Button>
                        {/* Where the control that opens this lives. It belongs
                            here rather than in a settings page: this is the
                            thing being placed, and somebody who wants it
                            somewhere else is looking at it when they decide. */}
                        <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                                <Button
                                    variant="ghost"
                                    size="icon"
                                    className="size-8"
                                    aria-label={t('copilot.options')}
                                >
                                    <MoreHorizontal className="size-4" />
                                </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className={cn(ABOVE_PANEL, 'w-56')}>
                                <DropdownMenuLabel className="text-label font-normal text-muted-foreground">
                                    {t('copilot.showAs')}
                                </DropdownMenuLabel>
                                <DropdownMenuRadioGroup
                                    value={placement}
                                    onValueChange={(v) => setPlacement(v as typeof placement)}
                                >
                                    <DropdownMenuRadioItem value="topbar" className="gap-2">
                                        <PanelTop className="size-4" />
                                        {t('copilot.placement.topbar')}
                                    </DropdownMenuRadioItem>
                                    <DropdownMenuRadioItem value="floating" className="gap-2">
                                        <Sticker className="size-4" />
                                        {t('copilot.placement.floating')}
                                    </DropdownMenuRadioItem>
                                    <DropdownMenuRadioItem value="sidebar" className="gap-2">
                                        <PanelLeft className="size-4" />
                                        {t('copilot.placement.sidebar')}
                                    </DropdownMenuRadioItem>
                                </DropdownMenuRadioGroup>
                            </DropdownMenuContent>
                        </DropdownMenu>

                        <Button
                            variant="ghost"
                            size="icon"
                            className="size-8"
                            onClick={close}
                            aria-label={t('copilot.close')}
                        >
                            <X className="size-4" />
                        </Button>
                    </div>
                </div>

                <div className="relative z-10 flex min-h-0 flex-1 overflow-clip">
                    {expanded && historyOpen && hasHistory && (
                        <aside className="flex w-64 shrink-0 flex-col border-r border-border bg-card/60 backdrop-blur-sm">
                            {historyList}
                        </aside>
                    )}

                    {historyInstead && (
                        <nav aria-label={t('copilot.history')} className="flex min-w-0 flex-1 flex-col">
                            {historyList}
                        </nav>
                    )}

                    <div className={cn('flex min-w-0 flex-1 flex-col', historyInstead && 'hidden')}>
                        <div
                            ref={scroll}
                            className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4"
                        >
                            <div className={cn('mx-auto flex flex-col gap-4', expanded && 'max-w-3xl')}>
                                {messages.length === 0 && (
                                    <div className="py-6 text-center">
                                        <div className="mx-auto flex size-10 items-center justify-center rounded-full bg-primary/10">
                                            <Sparkles className="size-5 text-primary" />
                                        </div>
                                        <p className="mt-3 text-body-sm font-medium">
                                            {t('copilot.greeting', { name: assistantName })}
                                        </p>
                                        <p className="mt-1 text-label text-muted-foreground">
                                            {t('copilot.greetingHint')}
                                        </p>
                                        {/* The caution goes here rather than in
                                            the footer: it is read once, at the
                                            start of a conversation, which is
                                            when it means something. A line
                                            permanently under the composer is a
                                            line nobody sees after the first
                                            day. */}
                                        <p className="mx-auto mt-3 max-w-xs text-caption leading-relaxed text-muted-foreground/70">
                                            {t('copilot.caution', { name: assistantName })}
                                        </p>
                                    </div>
                                )}

                                {messages.map((message, i) => (
                                    <CopilotMessageView
                                        key={message.id}
                                        message={message}
                                        latest={i === messages.length - 1}
                                    />
                                ))}

                                {/* Until the reply starts arriving: once its
                                    words are in the transcript, they are the
                                    thing being watched. */}
                                {thinking && !messages.at(-1)?.streaming && (
                                    <div
                                        role="status"
                                        aria-label={t(lookingUp ? 'copilot.lookingUp' : 'copilot.thinking')}
                                        className="flex items-center gap-2 self-start rounded-2xl bg-card/80 px-3 py-2.5"
                                    >
                                        <span className="size-1.5 animate-bounce rounded-full bg-muted-foreground [animation-delay:-0.3s]" />
                                        <span className="size-1.5 animate-bounce rounded-full bg-muted-foreground [animation-delay:-0.15s]" />
                                        <span className="size-1.5 animate-bounce rounded-full bg-muted-foreground" />
                                        {lookingUp && (
                                            <span className="text-caption text-muted-foreground">
                                                {t('copilot.lookingUp')}
                                            </span>
                                        )}
                                    </div>
                                )}
                            </div>
                        </div>

                        {/* The screen's own prompts: all of them on a new
                            conversation, and after a reply that offered no
                            follow-ups of its own, the few not yet asked — so
                            there is always somewhere to go next without typing.
                            Not while a reply is coming, and not under one that
                            brought its own, which are about what it said. */}
                        {prompts.length > 0 && (
                            <div
                                className="flex flex-wrap gap-1.5 px-4 pb-2"
                                aria-label={messages.length === 0 ? undefined : t('copilot.suggestions')}
                            >
                                {prompts.map((suggestion) => {
                                    const Icon = getIcon(suggestion.icon);
                                    const text = label(suggestion.label, suggestion.labelKey);
                                    const prompt = suggestion.prompt
                                        ? label(suggestion.prompt, suggestion.promptKey)
                                        : text;
                                    return (
                                        <button
                                            key={suggestion.id}
                                            type="button"
                                            onClick={() => void send(prompt)}
                                            className="flex items-center gap-1.5 rounded-full border border-border bg-card/80 px-3 py-1.5 text-label text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground"
                                        >
                                            {Icon && <Icon className="size-3.5" />}
                                            {text}
                                        </button>
                                    );
                                })}
                            </div>
                        )}

                        <CopilotComposer placeholder={t('copilot.placeholder')} />
                    </div>
                </div>
            </div>
        </TooltipProvider>
    );

    return inColumn ? createPortal(tree, dockTarget) : tree;
}
