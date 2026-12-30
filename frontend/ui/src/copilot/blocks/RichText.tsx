import { Fragment, type ReactNode } from 'react';
import { ArrowUpRight } from 'lucide-react';
import { cn } from '../../lib/cn';
import { INLINE, REFERENCE, isCode, parse, type ListItem, type RichBlock } from './richTextParse';

export { parse, type RichBlock };

/**
 * The markdown an assistant reply may use, rendered without any HTML.
 *
 * <b>What it covers.</b> Headings, paragraphs, bullet and numbered lists (nested
 * one level by indentation), quotes, fenced code, tables, rules, and inline
 * bold, italics, strikethrough, code and links — the shapes a model writes when
 * it is asked to explain something, and the ones that read badly as raw
 * asterisks and pipes. The first version did four of them, and a reply that
 * summarised an application as a table arrived as a paragraph of `| --- |`.
 *
 * <b>What it will not do.</b> Render HTML, images or anything not listed. A
 * reply is untrusted text — the model produced it, and part of what it read was
 * typed by somebody else — so everything is built as React nodes from parsed
 * text, and anything unrecognised is shown literally rather than interpreted.
 *
 * <b>Links.</b> A path inside the console (`/applications/app_1`) goes through
 * `onNavigate`, so it moves the console rather than opening a second copy of it
 * in a new tab. Anything else opens in a new tab with `noopener noreferrer`, and
 * only http, https and mailto survive — a `javascript:` URL renders as its label.
 */
export function RichText({ text, onNavigate }: { text: string; onNavigate?: (path: string) => void }) {
    const blocks = parse(text);

    return (
        <div className="space-y-2.5 text-body-sm leading-relaxed text-foreground">
            {blocks.map((block, i) => (
                <BlockNode key={i} block={block} onNavigate={onNavigate} />
            ))}
        </div>
    );
}

// ── Blocks ───────────────────────────────────────────────────────────────────

function BlockNode({ block, onNavigate }: { block: RichBlock; onNavigate?: (path: string) => void }) {
    const line = (text: string) => inline(text, onNavigate);

    switch (block.kind) {
        case 'heading':
            return (
                <p
                    role="heading"
                    aria-level={block.level + 2}
                    className={cn(
                        'font-semibold text-foreground',
                        block.level === 1 ? 'pt-1 text-body' : 'text-body-sm',
                        block.level === 3 && 'text-muted-foreground',
                    )}
                >
                    {line(block.text)}
                </p>
            );

        case 'list':
            return <List block={block} line={line} />;

        case 'quote':
            return (
                <blockquote className="whitespace-pre-wrap border-l-2 border-primary/40 pl-3 text-muted-foreground">
                    {line(block.text)}
                </blockquote>
            );

        case 'code':
            return (
                <pre
                    className="overflow-x-auto rounded-lg border border-border bg-muted/60 px-3 py-2 font-mono text-[0.8rem] leading-relaxed"
                    aria-label={block.language ? `${block.language} code` : undefined}
                >
                    <code>{block.text}</code>
                </pre>
            );

        case 'table':
            return (
                // Scrolls inside itself: the panel is narrow and stays narrow.
                <div className="overflow-x-auto rounded-lg border border-border">
                    <table className="w-full border-collapse text-label">
                        <thead className="bg-muted/50">
                            <tr>
                                {block.header.map((cell, i) => (
                                    <th
                                        key={i}
                                        className={cn(
                                            'whitespace-nowrap px-2.5 py-1.5 font-medium text-muted-foreground',
                                            alignClass(block.align[i]),
                                        )}
                                    >
                                        {line(cell)}
                                    </th>
                                ))}
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-border">
                            {block.rows.map((row, r) => (
                                <tr key={r}>
                                    {block.header.map((_, c) => (
                                        <td
                                            key={c}
                                            className={cn(
                                                'px-2.5 py-1.5 align-top',
                                                alignClass(block.align[c]),
                                                block.align[c] === 'right' && 'tabular-nums',
                                            )}
                                        >
                                            {line(row[c] ?? '')}
                                        </td>
                                    ))}
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            );

        case 'rule':
            return <hr className="border-border" />;

        case 'paragraph':
            return <p className="whitespace-pre-wrap">{line(block.text)}</p>;
    }
}

function List({
    block,
    line,
}: {
    block: Extract<RichBlock, { kind: 'list' }>;
    line: (text: string) => ReactNode[];
}) {
    const render = (entries: ListItem[], ordered: boolean, start: number, nested: boolean) => {
        const Tag = ordered ? 'ol' : 'ul';
        return (
            <Tag
                start={ordered && start !== 1 ? start : undefined}
                className={cn(
                    'space-y-1 pl-5 marker:text-muted-foreground',
                    ordered ? 'list-decimal' : nested ? 'list-[circle]' : 'list-disc',
                    nested && 'mt-1',
                )}
            >
                {entries.map((item, i) => (
                    <li key={i}>
                        {line(item.text)}
                        {item.children.length > 0 && render(item.children, false, 1, true)}
                    </li>
                ))}
            </Tag>
        );
    };

    return render(block.items, block.ordered, block.start, false);
}

function alignClass(align: 'left' | 'right' | 'center' | undefined) {
    return align === 'right' ? 'text-right' : align === 'center' ? 'text-center' : 'text-left';
}

// ── Inline ───────────────────────────────────────────────────────────────────

function inline(text: string, onNavigate?: (path: string) => void): ReactNode[] {
    const nodes: ReactNode[] = [];
    let cursor = 0;
    let key = 0;

    for (const match of text.matchAll(INLINE)) {
        const index = match.index ?? 0;
        if (index > cursor) nodes.push(<Fragment key={key++}>{text.slice(cursor, index)}</Fragment>);

        const token = match[0];

        if (token.startsWith('[')) {
            const [, label, href] = /^\[([^\]]+)\]\(([^)\s]+)\)$/.exec(token)!;
            nodes.push(<Link key={key++} label={label!} href={href!} onNavigate={onNavigate} />);
        } else if (token.startsWith('`')) {
            const body = token.slice(1, -1);
            nodes.push(
                isCode(body) ? (
                    <code key={key++} className="rounded bg-muted px-1 py-0.5 font-mono text-[0.85em]">
                        {body}
                    </code>
                ) : (
                    <EntityChip key={key++}>{body}</EntityChip>
                ),
            );
        } else if (REFERENCE.test(token)) {
            nodes.push(<EntityChip key={key++}>{token}</EntityChip>);
        } else if (token.startsWith('**')) {
            nodes.push(
                <strong key={key++} className="font-semibold">
                    {inline(token.slice(2, -2), onNavigate)}
                </strong>,
            );
        } else if (token.startsWith('~~')) {
            nodes.push(<s key={key++}>{token.slice(2, -2)}</s>);
        } else {
            nodes.push(<em key={key++}>{inline(token.slice(1, -1), onNavigate)}</em>);
        }

        cursor = index + token.length;
    }

    if (cursor < text.length) nodes.push(<Fragment key={key++}>{text.slice(cursor)}</Fragment>);
    return nodes;
}

function Link({
    label,
    href,
    onNavigate,
}: {
    label: string;
    href: string;
    onNavigate?: (path: string) => void;
}) {
    const className = 'font-medium text-primary underline underline-offset-2 hover:text-primary/80';

    // Inside the console: moved there, in this tab — unless somebody asked for
    // a new one, which a modifier key or a middle click still gives them.
    // Drawn as a chip that looks pressable, because it is: the quiet chip a
    // name or reference gets is reserved for what goes nowhere.
    if (inConsole(href) && onNavigate) {
        return (
            <a
                href={href}
                className="inline-flex items-center gap-0.5 rounded-md border border-primary/30 bg-primary/5 px-1.5 py-px align-baseline text-[0.9em] font-medium text-primary no-underline transition-colors hover:border-primary/50 hover:bg-primary/10"
                onClick={(event) => {
                    if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return;
                    event.preventDefault();
                    onNavigate(href);
                }}
            >
                {label}
                <ArrowUpRight aria-hidden className="size-3 shrink-0" />
            </a>
        );
    }

    // A scheme we do not allow renders as its own label rather than
    // disappearing — silently dropping content is how a reader ends up trusting
    // a sentence that is missing a word.
    if (!safeHref(href)) return <>{label}</>;

    return (
        <a href={href} target="_blank" rel="noopener noreferrer" className={className}>
            {label}
        </a>
    );
}

/**
 * A record's name or reference, as a label rather than as text or a control.
 *
 * Set apart so a name reads as a thing — Priya Shah, CLI-2026-000009 — and
 * deliberately inert: no hover, no pointer, no colour of its own. It was drawn
 * as inline code, on a grey ground that read as a selection or a button, and a
 * person pressed it expecting to go somewhere. Only a link looks pressable.
 */
function EntityChip({ children }: { children: ReactNode }) {
    return (
        <span className="inline-flex items-center rounded-md border border-border bg-muted/40 px-1.5 py-px align-baseline text-[0.9em] font-medium text-foreground tabular-nums">
            {children}
        </span>
    );
}

function inConsole(href: string): boolean {
    return href.startsWith('/') && !href.startsWith('//');
}

function safeHref(href: string): boolean {
    if (inConsole(href) || href.startsWith('#')) return true;
    try {
        const { protocol } = new URL(href, 'https://placeholder.invalid');
        return protocol === 'http:' || protocol === 'https:' || protocol === 'mailto:';
    } catch {
        return false;
    }
}
