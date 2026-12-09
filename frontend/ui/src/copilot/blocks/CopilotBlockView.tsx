import { Suspense, lazy, useMemo, useState, type ReactNode } from 'react';
import { AlertTriangle, CheckCircle2, ChevronRight, Info, OctagonAlert } from 'lucide-react';
import { cn } from '../../lib/cn';
import { getIcon } from '../../icons/registry';
import { Button } from '../../primitives/button';
import { Progress } from '../../primitives/progress';
import { StatusBadge } from '../../primitives/status-badge';
import { checkPermission } from '../../rbac/types';
import { useOptionalPermissions } from '../../rbac/PermissionProvider';
import { WidgetSkeleton } from '../../widgets/WidgetSkeleton';
import { WIDGET_SPANS, ZONE_ROW_HEIGHT } from '../../widgets/types';
import { useUiT } from '../../i18n/useUiT';
import { useCopilot } from '../CopilotProvider';
import { RichText } from './RichText';
import { CopilotForm } from './CopilotForm';
import { CopilotCommandCard } from './CopilotCommandCard';
import type { CopilotAction, CopilotBlock, CopilotWidgetBlock, CopilotSurfaceBlock } from '../types';

/**
 * One block of a reply.
 *
 * The dispatcher is a switch rather than a lookup table because the union is
 * closed: everything a product invents arrives as `custom` and goes through the
 * registry. That keeps the set of things that can appear in a conversation
 * reviewable — you can read this file and know what the assistant can put on
 * screen.
 */
export function CopilotBlockView({
    block,
    messageId,
    spent,
    auto = false,
    latest = true,
    blockIndex = 0,
}: {
    block: CopilotBlock;
    messageId: string;
    /** This block's place in its reply, so a card inside it has a stable key. */
    blockIndex?: number;
    /** The reply has already been acted on — interactive blocks go read-only. */
    spent: boolean;
    /** The newest reply in the conversation. Follow-up chips show on that one only. */
    latest?: boolean;
    /** Arrived just now in auto mode and not yet acted on: a product renderer applies it itself. */
    auto?: boolean;
}) {
    const { runAction, navigateTo, send, resolveMessage, registry, canRunPageAction, thinking } =
        useCopilot();
    const { t } = useUiT();

    switch (block.kind) {
        case 'text':
            return <RichText text={block.text} onNavigate={navigateTo} />;

        case 'facts':
            return (
                <Section title={block.title}>
                    <dl className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card/60">
                        {block.facts.map((fact, i) => (
                            <div key={i} className="flex items-baseline justify-between gap-4 px-3 py-2">
                                <dt className="text-label text-muted-foreground">{fact.label}</dt>
                                <dd className="text-right text-label font-medium text-foreground">
                                    {fact.value}
                                    {fact.hint && (
                                        <span className="ml-1 font-normal text-muted-foreground">
                                            {fact.hint}
                                        </span>
                                    )}
                                </dd>
                            </div>
                        ))}
                    </dl>
                </Section>
            );

        case 'records':
            return (
                <Section title={block.title}>
                    <ul className="space-y-1.5">
                        {block.records.map((record) => {
                            const Icon = getIcon(record.icon);
                            const openable = !!record.url;

                            return (
                                <li key={record.id}>
                                    <button
                                        type="button"
                                        disabled={!openable}
                                        onClick={() =>
                                            record.url &&
                                            runAction(
                                                { type: 'navigate', label: record.title, to: record.url },
                                                messageId,
                                            )
                                        }
                                        className={cn(
                                            'flex w-full items-center gap-2.5 rounded-xl border border-border bg-card/60 px-3 py-2 text-left transition-colors',
                                            openable && 'hover:bg-accent hover:text-accent-foreground',
                                        )}
                                    >
                                        {Icon && <Icon className="size-4 shrink-0 text-muted-foreground" />}
                                        <span className="min-w-0 flex-1">
                                            <span className="block truncate text-label font-medium">
                                                {record.title}
                                            </span>
                                            {record.subtitle && (
                                                <span className="block truncate text-caption text-muted-foreground">
                                                    {record.subtitle}
                                                </span>
                                            )}
                                        </span>
                                        {record.status && (
                                            <StatusBadge
                                                status={record.status}
                                                fallbackVariant="secondary"
                                                className="shrink-0"
                                            >
                                                {record.status}
                                            </StatusBadge>
                                        )}
                                        {openable && (
                                            <ChevronRight className="size-3.5 shrink-0 text-muted-foreground" />
                                        )}
                                    </button>
                                </li>
                            );
                        })}
                    </ul>
                </Section>
            );

        case 'table':
            return (
                <Section title={block.title}>
                    {/* Scrolls inside itself. The docked panel is 400px and a
                        table that widened it would push the console sideways. */}
                    <div className="overflow-x-auto rounded-xl border border-border bg-card/60">
                        <table className="w-full text-label">
                            <thead>
                                <tr className="border-b border-border">
                                    {block.columns.map((c) => (
                                        <th
                                            key={c.key}
                                            className={cn(
                                                'whitespace-nowrap px-3 py-2 font-medium text-muted-foreground',
                                                c.align === 'right' ? 'text-right' : 'text-left',
                                            )}
                                        >
                                            {c.label}
                                        </th>
                                    ))}
                                </tr>
                            </thead>
                            <tbody>
                                {block.rows.map((row, i) => (
                                    <tr key={i} className="border-b border-border last:border-0">
                                        {block.columns.map((c) => (
                                            <td
                                                key={c.key}
                                                className={cn(
                                                    'whitespace-nowrap px-3 py-2',
                                                    c.align === 'right'
                                                        ? 'text-right tabular-nums'
                                                        : 'text-left',
                                                )}
                                            >
                                                {row[c.key] ?? '—'}
                                            </td>
                                        ))}
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                    {block.footnote && (
                        <p className="mt-1 text-caption text-muted-foreground">{block.footnote}</p>
                    )}
                </Section>
            );

        case 'metrics':
            return (
                <div className="grid grid-cols-2 gap-2">
                    {block.metrics.map((metric, i) => (
                        <div key={i} className="rounded-xl border border-border bg-card/60 px-3 py-2">
                            <p className="truncate text-caption text-muted-foreground">{metric.label}</p>
                            <p className="mt-0.5 text-body font-semibold tabular-nums">{metric.value}</p>
                            {metric.delta && (
                                <p
                                    className={cn(
                                        'text-caption',
                                        metric.tone === 'positive' && 'text-success',
                                        metric.tone === 'negative' && 'text-destructive',
                                        (!metric.tone || metric.tone === 'neutral') &&
                                            'text-muted-foreground',
                                    )}
                                >
                                    {metric.delta}
                                </p>
                            )}
                        </div>
                    ))}
                </div>
            );

        case 'progress':
            return (
                <div className="rounded-xl border border-border bg-card/60 px-3 py-2.5">
                    <div className="flex items-baseline justify-between gap-2">
                        <p className="text-label font-medium">{block.label}</p>
                        <p className="text-caption tabular-nums text-muted-foreground">
                            {block.value} / {block.max}
                        </p>
                    </div>
                    <Progress
                        className="mt-2 h-1.5"
                        value={block.max > 0 ? Math.min(100, (block.value / block.max) * 100) : 0}
                    />
                    {block.hint && <p className="mt-1 text-caption text-muted-foreground">{block.hint}</p>}
                </div>
            );

        case 'choices':
            return (
                <div className="space-y-1.5">
                    {block.prompt && <p className="text-label text-muted-foreground">{block.prompt}</p>}
                    <div className="flex flex-wrap gap-1.5">
                        {block.options.map((option) => (
                            <button
                                key={option.value}
                                type="button"
                                disabled={spent}
                                title={option.description}
                                onClick={() => {
                                    resolveMessage(messageId);
                                    // The label, not the value, so the transcript
                                    // afterwards reads as the conversation that
                                    // happened. The value rides along in the
                                    // payload for the server to match on.
                                    void send(option.label, { choice: option.value });
                                }}
                                className={cn(
                                    'rounded-full border border-primary/30 bg-primary/5 px-3 py-1.5 text-label font-medium text-primary transition-colors',
                                    spent ? 'opacity-50' : 'hover:bg-primary/10',
                                )}
                            >
                                {option.label}
                            </button>
                        ))}
                    </div>
                </div>
            );

        case 'form':
            return (
                <CopilotForm
                    block={block}
                    disabled={spent}
                    onSubmit={(values) => {
                        resolveMessage(messageId);
                        void send(block.submitLabel ?? t('copilot.form.submitted'), { form: values });
                    }}
                />
            );

        case 'actions': {
            // A command is a card — inputs, a result — and the rest are buttons
            // in a row beneath. Keyed by place in the reply, so each card keeps
            // its own state through the turns after it.
            const cards = block.actions
                .map((action, i) => ({ action, i }))
                .filter(
                    (a): a is { action: Extract<CopilotAction, { type: 'command' }>; i: number } =>
                        a.action.type === 'command',
                );
            const buttons = block.actions.filter((action) => action.type !== 'command');

            return (
                <div className="space-y-2">
                    {cards.map(({ action, i }) => (
                        <CopilotCommandCard
                            key={i}
                            action={action}
                            cardKey={`${messageId}:${blockIndex}:${i}`}
                            messageId={messageId}
                            spent={spent}
                        />
                    ))}
                    {buttons.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                            {buttons.map((action, i) => {
                                const Icon = getIcon(action.icon);

                                // A page action belongs to the screen that offered it.
                                // Once that screen is gone there is nothing to run, and
                                // a button that would only say so is better drawn
                                // greyed, with the reason on it.
                                const elsewhere = action.type === 'page' && !canRunPageAction(action.action);

                                return (
                                    <Button
                                        key={i}
                                        size="sm"
                                        variant={
                                            action.variant ?? (action.type === 'page' ? 'default' : 'outline')
                                        }
                                        disabled={
                                            elsewhere ||
                                            (spent && action.type !== 'navigate' && action.type !== 'copy')
                                        }
                                        title={elsewhere ? t('copilot.action.notHere') : undefined}
                                        onClick={() => runAction(action, messageId)}
                                    >
                                        {Icon && <Icon className="size-3.5" />}
                                        {action.label}
                                    </Button>
                                );
                            })}
                        </div>
                    )}
                </div>
            );
        }

        case 'suggestions':
            // Only under the newest reply, and only until one is used. Older
            // ones are questions about a conversation that has moved on, and
            // leaving them live invites asking yesterday's question.
            if (!latest || spent) return null;

            return (
                <div className="flex flex-wrap gap-1.5 pt-0.5" aria-label={t('copilot.suggestions')}>
                    {block.suggestions.map((suggestion, i) => (
                        <button
                            key={i}
                            type="button"
                            disabled={thinking}
                            onClick={() => {
                                resolveMessage(messageId);
                                void send(suggestion.prompt ?? suggestion.label);
                            }}
                            className="rounded-full border border-border bg-card px-3 py-1.5 text-left text-label text-foreground transition-colors hover:border-primary/40 hover:bg-primary/5 disabled:opacity-50"
                        >
                            {suggestion.label}
                        </button>
                    ))}
                </div>
            );

        case 'citations':
            return (
                <div className="space-y-1">
                    <p className="text-caption font-medium uppercase tracking-wider text-muted-foreground">
                        {t('copilot.sources')}
                    </p>
                    <ul className="space-y-1">
                        {block.citations.map((citation) => (
                            <li key={citation.id} className="text-caption">
                                {citation.url ? (
                                    <button
                                        type="button"
                                        className="text-primary underline underline-offset-2"
                                        onClick={() =>
                                            runAction(
                                                {
                                                    type: 'navigate',
                                                    label: citation.label,
                                                    to: citation.url!,
                                                },
                                                messageId,
                                            )
                                        }
                                    >
                                        {citation.label}
                                    </button>
                                ) : (
                                    <span className="text-muted-foreground">{citation.label}</span>
                                )}
                                {citation.detail && (
                                    <span className="ml-1 text-muted-foreground">— {citation.detail}</span>
                                )}
                            </li>
                        ))}
                    </ul>
                </div>
            );

        case 'notice': {
            const tone = {
                // The icon carries the tone, as it does on the phone; the text stays ink.
                info: {
                    icon: Info,
                    className: 'border-border bg-muted/50 text-foreground',
                    iconClassName: 'text-muted-foreground',
                },
                success: {
                    icon: CheckCircle2,
                    className: 'border-success/30 bg-success/10 text-foreground',
                    iconClassName: 'text-success',
                },
                warning: {
                    icon: AlertTriangle,
                    className: 'border-warning/30 bg-warning/10 text-foreground',
                    iconClassName: 'text-warning-ink',
                },
                danger: {
                    icon: OctagonAlert,
                    className: 'border-destructive/30 bg-destructive/10 text-foreground',
                    iconClassName: 'text-destructive',
                },
            }[block.tone];
            const Icon = tone.icon;

            return (
                <div role="status" className={cn('flex gap-2 rounded-xl border px-3 py-2', tone.className)}>
                    <Icon className={cn('mt-0.5 size-3.5 shrink-0', tone.iconClassName)} aria-hidden />
                    <div className="min-w-0">
                        {block.title && <p className="text-label font-semibold">{block.title}</p>}
                        <p className="text-caption leading-relaxed">{block.text}</p>
                    </div>
                </div>
            );
        }

        case 'widget':
            return <EmbeddedWidget block={block} />;

        case 'surface':
            return <EmbeddedSurface block={block} />;

        case 'custom': {
            const Renderer = registry.getBlock(block.renderer);
            if (!Renderer) {
                // Named rather than blank. A deployment running an older console
                // against a newer server will hit this, and "this build cannot
                // show X" is a bug report; a missing paragraph is not.
                return (
                    <p className="rounded-xl border border-dashed border-border px-3 py-2 text-caption text-muted-foreground">
                        {t('copilot.unsupportedBlock', { renderer: block.renderer })}
                    </p>
                );
            }
            return (
                <Section title={block.title}>
                    <Renderer
                        data={block.data}
                        title={block.title}
                        messageId={messageId}
                        spent={spent}
                        resolve={() => resolveMessage(messageId)}
                        auto={auto && !spent}
                    />
                </Section>
            );
        }
    }
}

function Section({ title, children }: { title?: string; children: ReactNode }) {
    if (!title) return <>{children}</>;
    return (
        <div className="space-y-1.5">
            <p className="text-caption font-medium uppercase tracking-wider text-muted-foreground">{title}</p>
            {children}
        </div>
    );
}

/**
 * A dashboard widget, inside the conversation.
 *
 * The widget's own permission is checked here as well as in the picker — a
 * server that names a widget somebody may not see must not be able to show it
 * to them by putting it in a chat reply.
 */
function EmbeddedWidget({ block }: { block: CopilotWidgetBlock }) {
    const { widgets } = useCopilot();
    const permissions = useOptionalPermissions();

    const definition = widgets?.get(block.widgetId);
    const size = block.size ?? definition?.sizes[0] ?? 'medium';

    const Component = useMemo(() => (definition ? lazy(definition.component) : null), [definition]);

    if (!definition || !Component) return null;
    if (!checkPermission(permissions, definition.permission)) return null;

    const rows = WIDGET_SPANS[size].rows;
    const height = `calc(${rows} * ${ZONE_ROW_HEIGHT[definition.zone ?? 'board']})`;

    return (
        <div style={{ height }} className="overflow-hidden">
            <Suspense fallback={<WidgetSkeleton />}>
                <Component size={size} />
            </Suspense>
        </div>
    );
}

/**
 * A page of the application, embedded in the conversation.
 *
 * Collapsed by default at `tall`, because an embedded page is a large thing to
 * drop into a scrolling transcript unannounced, and the reply above it usually
 * says everything the person needed.
 */
function EmbeddedSurface({ block }: { block: CopilotSurfaceBlock }) {
    const { registry } = useCopilot();
    const { t } = useUiT();
    const permissions = useOptionalPermissions();
    const [open, setOpen] = useState(block.height !== 'tall');

    const surface = registry.getSurface(block.surfaceId);
    if (!surface) return null;
    if (!checkPermission(permissions, surface.permission)) return null;

    const Component = surface.component;
    const title = block.title ?? surface.title ?? t('copilot.details');

    return (
        <div className="overflow-hidden rounded-xl border border-border bg-card/60">
            <button
                type="button"
                onClick={() => setOpen((v) => !v)}
                aria-expanded={open}
                className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left"
            >
                <span className="text-label font-semibold">{title}</span>
                <ChevronRight className={cn('size-3.5 transition-transform', open && 'rotate-90')} />
            </button>
            {open && (
                <div
                    className={cn(
                        'overflow-y-auto border-t border-border p-3',
                        block.height === 'tall' && 'max-h-[28rem]',
                        block.height === 'medium' && 'max-h-[18rem]',
                    )}
                >
                    <Component params={block.params ?? {}} />
                </div>
            )}
        </div>
    );
}
