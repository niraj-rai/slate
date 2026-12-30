import * as React from 'react';
import { cn } from '../lib/cn';

/*
   The design system's page anatomy, as components: a card with a titled
   header (`.card-h` / `.card-b` / `.card-f`), a row of KPI tiles (`.kpis` /
   `.metric`), a list row (`.list-i`), a status pill with a dot (`.pill`) and a
   tinted icon tile. Measurements are the design system's (ds.css), so a screen
   built from these is the screen in the reference.

   Breakpoints are the shell's container, not the viewport: a page inside a
   shell with a docked Copilot is narrower than the window, and the layout
   follows the room it actually has. Outside a shell they fall back to the
   phone layout, which is never wrong, only roomy.
*/

export interface SectionCardProps extends Omit<React.HTMLAttributes<HTMLElement>, 'title'> {
    /** The card's heading — 14 px, semibold. */
    title?: React.ReactNode;
    /** An info icon after the title (`TermHelp`). Beside the heading, so it isn't read as part of it. */
    help?: React.ReactNode;
    /** One line under the title, muted — what the card is about, or a total. */
    description?: React.ReactNode;
    /** Right of the title: a ghost button, a segmented control, a status pill. */
    action?: React.ReactNode;
    /** Below the body, right-aligned, over a rule. */
    footer?: React.ReactNode;
    /** Drop the body's padding, for a list or a table that runs edge to edge. */
    flush?: boolean;
    /** No rule under the header — for a chart that reads as part of the title. */
    seamless?: boolean;
    /**
     * Heading level for the title. `h2` by default: a section card sits
     * directly under the page's `h1`, and an `h3` there skipped a level on
     * every screen. Pass `h3` for a card nested under its own `h2`.
     */
    as?: 'h2' | 'h3' | 'h4';
    bodyClassName?: string;
}

/** A card with a titled header and a body, as the design system draws every section. */
export const SectionCard = React.forwardRef<HTMLElement, SectionCardProps>(function SectionCard(
    {
        title,
        help,
        description,
        action,
        footer,
        flush = false,
        seamless = false,
        as: Heading = 'h2',
        className,
        bodyClassName,
        children,
        ...props
    },
    ref,
) {
    const hasHeader = title != null || description != null || action != null;

    return (
        <section
            ref={ref}
            // A column, so a card stretched to the height of its row (a split, a
            // grid row) keeps its footer at the bottom and its body takes the
            // rest; at its own height this changes nothing.
            className={cn(
                'flex min-w-0 flex-col rounded-xl border border-border bg-card text-card-foreground',
                className,
            )}
            {...props}
        >
            {hasHeader && (
                <header
                    className={cn(
                        'flex min-w-0 items-center justify-between gap-3 px-4 py-3.5',
                        seamless ? 'pb-1' : 'border-b border-border',
                    )}
                >
                    <div className="grid min-w-0 gap-px">
                        {title != null && (
                            <div className="flex min-w-0 items-center gap-1">
                                <Heading className="m-0 text-body-sm font-[620] tracking-[-0.003em] text-foreground">
                                    {title}
                                </Heading>
                                {help}
                            </div>
                        )}
                        {description != null && (
                            <p className="m-0 text-label text-muted-foreground">{description}</p>
                        )}
                    </div>
                    {action != null && <div className="flex shrink-0 items-center gap-2">{action}</div>}
                </header>
            )}
            <div className={cn('min-w-0 flex-1', !flush && 'p-4', bodyClassName)}>{children}</div>
            {footer != null && (
                <footer className="flex items-center justify-end gap-2 border-t border-border px-4 py-3">
                    {footer}
                </footer>
            )}
        </section>
    );
});

export interface MetricProps extends Omit<React.HTMLAttributes<HTMLDivElement>, 'children'> {
    /** What the figure is — "Net worth". */
    label: React.ReactNode;
    /** The figure, formatted. */
    value: React.ReactNode;
    /** The line under it: a change, a count, a comparison. */
    detail?: React.ReactNode;
    /** Colours `value`: positive and negative amounts, as the design system tints them. */
    tone?: 'default' | 'positive' | 'negative';
    /** Anything under the detail — a sparkline, a bar. */
    children?: React.ReactNode;
}

/** One KPI tile (`.metric`): label, figure, a line of detail. */
export function Metric({
    label,
    value,
    detail,
    tone = 'default',
    className,
    children,
    ...props
}: MetricProps) {
    return (
        <div
            className={cn(
                'grid min-w-0 content-start gap-0.5 rounded-xl border border-border bg-card p-3 @min-[40rem]:px-4 @min-[40rem]:pt-3.5 @min-[40rem]:pb-3',
                className,
            )}
            {...props}
        >
            <div className="flex items-center gap-1.5 text-label text-muted-foreground">{label}</div>
            <div
                className={cn(
                    'mt-0.5 text-[1.2rem] leading-tight font-[640] tracking-[-0.022em] tabular-nums @min-[40rem]:text-[1.5rem]',
                    tone === 'positive' && 'text-success',
                    tone === 'negative' && 'text-destructive',
                )}
            >
                {value}
            </div>
            {detail != null && (
                <div className="flex flex-wrap items-center gap-1 text-label text-muted-foreground tabular-nums">
                    {detail}
                </div>
            )}
            {children}
        </div>
    );
}

/** An up or down movement inside a metric's detail line: an arrow and the figure, tinted. */
export function MetricChange({
    direction,
    children,
}: {
    direction: 'up' | 'down';
    children: React.ReactNode;
}) {
    return (
        <b
            className={cn(
                'inline-flex items-center gap-1 font-[560]',
                direction === 'up' ? 'text-success' : 'text-destructive',
            )}
        >
            <span aria-hidden className="text-[0.7em]">
                {direction === 'up' ? '▲' : '▼'}
            </span>
            {children}
        </b>
    );
}

/** A row of KPI tiles (`.kpis`): `columns` across from 1024 px of shell, two below. */
export function MetricGrid({
    columns = 4,
    className,
    children,
}: {
    columns?: 2 | 3 | 4;
    className?: string;
    children: React.ReactNode;
}) {
    return (
        <div
            className={cn(
                'grid grid-cols-2 gap-2 @min-[40rem]:gap-3',
                columns === 3 && '@min-[64rem]:grid-cols-3',
                columns === 4 && '@min-[64rem]:grid-cols-4',
                className,
            )}
        >
            {children}
        </div>
    );
}

export interface ListRowProps extends Omit<React.HTMLAttributes<HTMLElement>, 'title'> {
    /** Left of the text: an icon tile, an avatar. */
    leading?: React.ReactNode;
    title: React.ReactNode;
    /** One muted line under the title. */
    description?: React.ReactNode;
    /** Right-aligned: an amount, a pill, a time. */
    trailing?: React.ReactNode;
    /** Under the row's text, full width — a progress bar. */
    below?: React.ReactNode;
    /** Rendered as this element — pass a router link via `asChild` instead to keep its own props. */
    as?: 'div' | 'li' | 'button';
    /** Hover and pointer, for a row that opens something. */
    interactive?: boolean;
}

/**
 * The words of a node that is only words — a string, a number, or a list of
 * them — for a `title` on text that may be cut short. Anything richer gives
 * nothing, and the caller names it some other way.
 */
function plainText(node: React.ReactNode): string | undefined {
    if (typeof node === 'string') return node || undefined;
    if (typeof node === 'number') return String(node);
    if (Array.isArray(node) && node.every((n) => typeof n === 'string' || typeof n === 'number')) {
        return node.join('') || undefined;
    }
    return undefined;
}

/** One row of a list inside a card (`.list-i`): leading tile, title and line, trailing value. */
export const ListRow = React.forwardRef<HTMLElement, ListRowProps>(function ListRow(
    { leading, title, description, trailing, below, as: Tag = 'div', interactive, className, ...props },
    ref,
) {
    const Comp = Tag as React.ElementType;
    return (
        <Comp
            ref={ref}
            className={cn(
                'block w-full min-w-0 border-b border-border px-4 py-3 text-left last:border-b-0',
                interactive && 'cursor-pointer transition-colors hover:bg-accent/55',
                className,
            )}
            {...props}
        >
            <div className="flex min-w-0 items-center gap-3">
                {leading}
                <div className="grid min-w-0 flex-1 gap-px">
                    <b title={plainText(title)} className="truncate font-[560] text-foreground">
                        {title}
                    </b>
                    {description != null && (
                        <span
                            title={plainText(description)}
                            className="truncate text-label text-muted-foreground"
                        >
                            {description}
                        </span>
                    )}
                </div>
                {trailing != null && (
                    <div className="grid shrink-0 justify-items-end gap-0.5 text-right">{trailing}</div>
                )}
            </div>
            {below != null && <div className="mt-2">{below}</div>}
        </Comp>
    );
});

export type StatusTone = 'ok' | 'warn' | 'bad' | 'info' | 'neutral';

const PILL_TONES: Record<StatusTone, string> = {
    ok: 'bg-[color-mix(in_oklch,var(--success)_14%,transparent)] text-[color-mix(in_oklch,var(--success)_74%,var(--foreground))]',
    warn: 'bg-[color-mix(in_oklch,var(--warning)_17%,transparent)] text-[color-mix(in_oklch,var(--warning)_58%,var(--foreground))]',
    bad: 'bg-[color-mix(in_oklch,var(--destructive)_13%,transparent)] text-[color-mix(in_oklch,var(--destructive)_78%,var(--foreground))]',
    info: 'bg-[color-mix(in_oklch,var(--info,var(--primary))_12%,transparent)] text-[color-mix(in_oklch,var(--info,var(--primary))_80%,var(--foreground))]',
    neutral: 'bg-muted text-muted-foreground',
};

/** A status in words, with a dot (`.pill`): "On track", "Over by $112". */
export function StatusPill({
    tone = 'neutral',
    className,
    children,
}: {
    tone?: StatusTone;
    className?: string;
    children: React.ReactNode;
}) {
    return (
        <span
            className={cn(
                'inline-flex h-[22px] items-center gap-1.5 rounded-full pr-[9px] pl-2 text-label font-[530] whitespace-nowrap',
                'before:size-1.5 before:shrink-0 before:rounded-full before:bg-current before:content-[""]',
                PILL_TONES[tone],
                className,
            )}
        >
            {children}
        </span>
    );
}

/** A thin bar (`.progress`), 8 px or 4 px, tinted by tone. */
export function ProgressBar({
    value,
    tone = 'primary',
    size = 'md',
    label,
    className,
}: {
    /** 0–100; clamped. */
    value: number;
    tone?: 'primary' | 'ok' | 'warn' | 'bad';
    size?: 'sm' | 'md';
    /** Accessible name. */
    label?: string;
    className?: string;
}) {
    const v = Number.isFinite(value) ? Math.max(0, Math.min(100, value)) : 0;
    return (
        <div
            role="progressbar"
            aria-valuenow={Math.round(v)}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label={label}
            className={cn('overflow-hidden rounded-full bg-muted', size === 'sm' ? 'h-1' : 'h-2', className)}
        >
            <i
                className={cn(
                    'block h-full rounded-full transition-[width]',
                    tone === 'primary' && 'bg-primary',
                    tone === 'ok' && 'bg-success',
                    tone === 'warn' && 'bg-warning',
                    tone === 'bad' && 'bg-destructive',
                )}
                style={{ width: `${v}%` }}
            />
        </div>
    );
}

export const CALLOUT_TONES: Record<StatusTone, { box: string; icon: string }> = {
    info: {
        box: 'border-[color-mix(in_oklch,var(--primary)_35%,transparent)] bg-[color-mix(in_srgb,var(--primary)_6%,var(--card))]',
        icon: 'text-primary',
    },
    ok: {
        box: 'border-[color-mix(in_oklch,var(--success)_40%,transparent)] bg-[color-mix(in_srgb,var(--success)_7%,var(--card))]',
        icon: 'text-[color-mix(in_oklch,var(--success)_80%,var(--foreground))]',
    },
    warn: {
        box: 'border-[color-mix(in_oklch,var(--warning)_45%,transparent)] bg-[color-mix(in_srgb,var(--warning)_9%,var(--card))]',
        icon: 'text-[color-mix(in_oklch,var(--warning)_65%,var(--foreground))]',
    },
    bad: {
        box: 'border-[color-mix(in_oklch,var(--destructive)_40%,transparent)] bg-[color-mix(in_srgb,var(--destructive)_7%,var(--card))]',
        icon: 'text-[color-mix(in_oklch,var(--destructive)_80%,var(--foreground))]',
    },
    neutral: { box: 'border-border bg-card', icon: 'text-muted-foreground' },
};

/**
 * A sentence the page wants read before anything else (`.alert`): an icon, a
 * bold line, a muted line under it, and one thing to do on the right.
 */
export function Callout({
    tone = 'info',
    icon,
    title,
    children,
    action,
    className,
}: {
    tone?: StatusTone;
    /** A 20 px icon; the tone's colour is applied. */
    icon?: React.ReactNode;
    title: React.ReactNode;
    children?: React.ReactNode;
    action?: React.ReactNode;
    className?: string;
}) {
    const t = CALLOUT_TONES[tone];
    return (
        <div
            role={tone === 'bad' ? 'alert' : 'status'}
            className={cn(
                'flex min-w-0 flex-wrap items-start gap-3 rounded-lg border px-3.5 py-3 text-body-sm @min-[40rem]:flex-nowrap',
                t.box,
                className,
            )}
        >
            {icon && <span className={cn('mt-0.5 shrink-0 [&_svg]:size-5', t.icon)}>{icon}</span>}
            <div className="grid min-w-0 flex-1 gap-0.5">
                <b className="font-semibold text-foreground">{title}</b>
                {children != null && <span className="text-muted-foreground">{children}</span>}
            </div>
            {action != null && <div className="shrink-0">{action}</div>}
        </div>
    );
}

export interface SegmentedOption<T extends string> {
    value: T;
    label: React.ReactNode;
}

/**
 * A small choice between a few views of the same thing (`.seg`): October or
 * September, All or Spent or Received. A radio group under the hood, so arrow
 * keys move it and a screen reader says how many there are.
 */
export function Segmented<T extends string>({
    options,
    value,
    onChange,
    label,
    block = false,
    className,
}: {
    options: readonly SegmentedOption<T>[];
    value: T;
    onChange: (value: T) => void;
    /** Accessible name for the group. */
    label: string;
    /** Stretch to the container, each option an equal share. */
    block?: boolean;
    className?: string;
}) {
    const refs = React.useRef<(HTMLButtonElement | null)[]>([]);
    const index = options.findIndex((o) => o.value === value);
    const move = (to: number) => {
        const next = (to + options.length) % options.length;
        onChange(options[next]!.value);
        refs.current[next]?.focus();
    };

    return (
        <div
            role="radiogroup"
            aria-label={label}
            className={cn(
                'inline-flex max-w-full gap-0.5 overflow-x-auto rounded-lg border border-border bg-muted p-[3px] [scrollbar-width:none]',
                block && 'flex',
                className,
            )}
        >
            {options.map((option, i) => {
                const on = option.value === value;
                return (
                    <button
                        key={option.value}
                        ref={(el) => {
                            refs.current[i] = el;
                        }}
                        type="button"
                        role="radio"
                        aria-checked={on}
                        tabIndex={on || (index < 0 && i === 0) ? 0 : -1}
                        onClick={() => onChange(option.value)}
                        onKeyDown={(e) => {
                            if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
                                e.preventDefault();
                                move(i + 1);
                            } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
                                e.preventDefault();
                                move(i - 1);
                            }
                        }}
                        className={cn(
                            'inline-flex h-[26px] items-center justify-center gap-1.5 rounded-md px-2.5 text-label font-[540] whitespace-nowrap transition-colors',
                            block && 'flex-1',
                            on
                                ? 'bg-card text-foreground shadow-[0_1px_2px_rgb(0_0_0/0.06),0_4px_12px_-8px_rgb(0_0_0/0.18)]'
                                : 'text-muted-foreground hover:text-foreground',
                        )}
                    >
                        {option.label}
                    </button>
                );
            })}
        </div>
    );
}

/**
 * A share as a ring with the figure in the middle (`.ring`) — "91%" of the
 * month's budget used. The colour is the caller's: warning past 80, as the
 * budgets read it, the brand otherwise.
 */
export function ProgressRing({
    value,
    size = 64,
    color = 'var(--primary)',
    label,
    children,
    className,
}: {
    /** 0–100; clamped. */
    value: number;
    size?: number;
    color?: string;
    /** Accessible name. */
    label: string;
    /** The middle — defaults to the rounded percentage. */
    children?: React.ReactNode;
    className?: string;
}) {
    const v = Number.isFinite(value) ? Math.max(0, Math.min(100, value)) : 0;
    return (
        <div
            role="img"
            aria-label={label}
            className={cn('grid shrink-0 place-items-center rounded-full', className)}
            style={{
                width: size,
                height: size,
                background: `conic-gradient(${color} ${v}%, var(--muted) 0)`,
            }}
        >
            <span
                aria-hidden
                className="grid place-items-center rounded-full bg-card font-[640] tabular-nums"
                style={{ width: size - 12, height: size - 12, fontSize: size * 0.22 }}
            >
                {children ?? `${Math.round(v)}%`}
            </span>
        </div>
    );
}
